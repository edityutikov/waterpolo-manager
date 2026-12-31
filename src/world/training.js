import { DEFAULT_SESSIONS, FOCUS_IDS, loadOf, noUnits, physicalShare, returns, unitsFor, wearOf } from '../data/training.js'
import { WEEK_SHARE, weekOf } from './calendar.js'
import { trainingFloor } from './condition.js'
import { loanShare } from './loans.js'
import { facilityEffect } from './facilities.js'
import { withAttrs } from './players.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { effect, levelIn } from './staff.js'
import { isFit } from './squads.js'

// משקל כל נושא על התכונות
const FIELD_FOCUS = {
  shooting: { power: 1, technique: 0.8, composure: 0.2 },
  swimming: { speed: 1, endurance: 0.8 },
  strength: { strength: 1, endurance: 0.8 },
  center: { passing: 1, technique: 0.6 },
  attack: { technique: 0.8, passing: 1 },
  defense: { marking: 1, blocking: 0.8 },
  powerplay: { passing: 0.6, technique: 0.6, power: 0.4 },
  mandown: { blocking: 0.9, marking: 0.5, composure: 0.3 },
  zonal: { blocking: 0.8, passing: 0.4, power: 0.4 },
  tactics: { composure: 0.8, passing: 0.5, blocking: 0.4 },
}
// משחק 2 מטר: לסנטר ולמגן הסנטר זה אימון אחר משל שאר שחקני השדה
const CENTER_FOCUS = {
  CF: { strength: 0.8, technique: 0.7, blocking: 0.2 },
  CB: { strength: 0.7, marking: 0.6, blocking: 0.4 },
}
const KEEPER_FOCUS = {
  shooting: { reflexes: 0.8, oneOnOne: 0.5 },
  swimming: { reach: 0.9, outlet: 0.4 },
  strength: { reach: 1, reflexes: 0.3 },
  center: { reflexes: 0.7, oneOnOne: 0.6 },
  attack: { outlet: 1, composure: 0.4 },
  defense: { angles: 0.9, oneOnOne: 0.5 },
  powerplay: { outlet: 0.6, reflexes: 0.5 },
  mandown: { reflexes: 0.6, angles: 0.6 },
  zonal: { angles: 0.9, reach: 0.4 },
  tactics: { composure: 0.8, angles: 0.5, outlet: 0.3 },
}
const weightsOf = (position, focus) => (position === 'GK' ? KEEPER_FOCUS[focus] : ((focus === 'center' && CENTER_FOCUS[position]) || FIELD_FOCUS[focus]))
const PACE = 0.65 // קצב לעונה של 38 שבועות, כולל טרום-עונה ופגרה

// נקודות בשבוע לתכונה במשקל 1
export const ageRate = (age) => (age <= 19 ? 0.72 : age <= 21 ? 0.58 : age <= 25 ? 0.21 : 0.1)
export const VETERAN = 29 // מכאן אין פוטנציאל להגיע אליו: האימון רק מאט את הדעיכה שבין העונות

const FITNESS = new Set(['speed', 'endurance', 'strength'])

// השפעת הצוות והמתקנים על קצב ההתקדמות: שוער לפי מאמן השוערים, ושחקן שדה לפי עוזר המאמן ומאמן הכושר
export function staffBoost(career, clubId) {
  const facility = facilityEffect(career, 'training', 'progress', clubId)
  const keepers = effect(career, 'keepers', 'progress', clubId) * facility
  const field = effect(career, 'assistant', 'progress', clubId) * facility
  const fitness = effect(career, 'fitness', 'progress', clubId)
  return (p, key) => (p.position === 'GK' ? keepers : field * (FITNESS.has(key) ? fitness : 1))
}

// תכונה שכבר בולטת מעל רמת השחקן משתפרת לאט, ולכן מיקוד אחד כל העונה לא מנפח אותה: מלא עד 2 מעל הדירוג, ו-10% מ-10 מעליו
const headroom = (value, overall) => clamp(1 - ((value - overall - 2) / 8) * 0.9, 0.1, 1)

// שבוע שמוקדש לנושא אחד מנוצל פחות: נושא שמקבל שליש מהשבוע נותן 85% מהתועלת, ושבוע שלם 55%
const focusYield = (share) => share * (1 - 0.45 * share)

// shares = איזה חלק מהשבוע הוקדש לכל נושא. סכום החלקים הוא לכל היותר 1, ולכן נושאים רבים מחלקים את השיפור ולא מכפילים אותו.
export function trainPlayer(p, shares, rng, progress = 1, boost = () => 1) {
  // ככל שמתקרבים לפוטנציאל ההתקדמות נחלשת
  const room = p.age >= VETERAN ? 1 : clamp((p.potential - p.overall) / 8, 0.08, 1)
  const attrs = { ...p.attrs }
  for (const [focus, share] of Object.entries(shares)) {
    const weights = weightsOf(p.position, focus)
    for (const key of Object.keys(weights)) attrs[key] += focusYield(share) * weights[key] * PACE * progress * boost(p, key) * ageRate(p.age) * room * returns(p.attrs[key]) * headroom(p.attrs[key], p.overall) * rng.range(0.6, 1.4)
  }
  return withAttrs(p, attrs)
}

// מד תרגול: יחידה אחת בשבוע מתייצבת ב-60, שתיים ב-80, שלוש ב-87 וארבע ב-90. בלי אימון יורדים כ-0.6 בשבוע, עד 50.
const DRILL_FADE = 1.2 * WEEK_SHARE
const drill = (level, units, progress) => clamp(level + Math.min(6, (1.5 * units * (100 - level)) / 50) * WEEK_SHARE * progress - DRILL_FADE, 50, 100)

// קפיצה חד-פעמית במדי תרגול (משחקי הכנה ומחנה). ב-50 היא מלאה, וככל שהמד גבוה היא קטנה.
export function raiseDrills(training, gains) {
  const next = { ...training }
  for (const [key, gain] of Object.entries(gains)) next[key] = clamp(next[key] + (gain * (100 - next[key])) / 50, 0, 100)
  return next
}

// נושא שמעלה גם מד תרגול קבוצתי
export const DRILLS = { powerplay: 'powerplay', mandown: 'mandown', zonal: 'zonal', cohesion: 'tactics', attack: 'attack', defense: 'defense', center: 'center' }

const sharesOf = (units, total) => Object.fromEntries(FOCUS_IDS.filter((id) => units[id] > 0).map((id) => [id, units[id] / total]))

// השבוע של קבוצת מחשב: שלושה נושאים מתחלפים בעומס רגיל
function clubWeek(career, clubId) {
  const rng = createRng(hashSeed(career.seed, career.year, career.date, 'focus', clubId))
  const units = noUnits()
  for (let i = 0; i < 3; i++) units[rng.pick(FOCUS_IDS)] += unitsFor(DEFAULT_SESSIONS) / 3
  return units
}
const planOf = (career, clubId) =>
  clubId === career.clubId ? career.training : { sessions: DEFAULT_SESSIONS, units: clubWeek(career, clubId) }

// מה שבוע האימונים עושה לגוף: כמה רעננות חוזרת בשבוע מלא, ולאיזה כושר משחק מגיעים בלי לשחק
export function conditionOf(career, clubId = career.clubId) {
  const { sessions, units } = planOf(career, clubId)
  return {
    recovery: loadOf(sessions).recovery * facilityEffect(career, 'training', 'recovery', clubId) - wearOf(units, sessions),
    floor: trainingFloor(sessions, physicalShare(units, sessions), levelIn(career, 'fitness', clubId)),
  }
}

// מושאל שמשחק מקבל מהמשחקים תוספת של עד 0.75 שבוע אימון, אם הוא משחק בכל משחקי הקולטת. את האימון הרגיל שלו מנהל הצוות הטוב מבין שני המועדונים.
// התוספת מתחלקת שווה בין כל הנושאים, כדי שתכונה אחת לא תזנק.
export const LOAN_BOOST = 0.75
const ALL_ROUND = Object.fromEntries(FOCUS_IDS.map((id) => [id, 1 / FOCUS_IDS.length]))
const better = (a, b) => (p, key) => Math.max(a(p, key), b(p, key))

// שבוע אימונים: המשתמש לפי הבחירה שלו, ושאר הקבוצות לפי התוכנית שלהן. פצועים לא מתאמנים.
export function trainWeek(career) {
  const { units, sessions } = career.training
  const load = loadOf(sessions)
  const mood = weekOf(career) % 2 ? 0 : load.morale // כל שבוע שני, כדי שהסך העונתי יישמר
  const shares = {}
  const boostOf = {}
  for (const id of Object.keys(career.clubs)) {
    const plan = planOf(career, id)
    shares[id] = sharesOf(plan.units, unitsFor(plan.sessions))
    boostOf[id] = staffBoost(career, id)
  }
  const rng = createRng(hashSeed(career.seed, career.year, career.date, 'training'))
  const players = {}
  for (const [id, p] of Object.entries(career.players)) {
    const mine = p.clubId === career.clubId
    const pace = mine ? load.progress : 1
    const boost = p.loan ? better(boostOf[p.clubId], boostOf[p.loan.from]) : boostOf[p.clubId]
    let trained = isFit(p) ? trainPlayer(p, shares[p.clubId], rng, pace, boost) : p
    if (p.loan && isFit(p)) trained = trainPlayer(trained, ALL_ROUND, rng, LOAN_BOOST * loanShare(career, p))
    players[id] = mine && mood ? { ...trained, morale: clamp(trained.morale + mood, 20, 100) } : trained
  }
  const progress = effect(career, 'assistant', 'progress')
  const drills = Object.fromEntries(Object.entries(DRILLS).map(([key, id]) => [key, drill(career.training[key], units[id], progress)]))
  return { ...career, players, training: { ...career.training, ...drills } }
}

export const trainingRisk = (career) => (p) => loadOf(p.clubId === career.clubId ? career.training.sessions : DEFAULT_SESSIONS).risk
