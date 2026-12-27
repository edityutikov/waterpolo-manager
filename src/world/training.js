import { DEFAULT_SESSIONS, loadOf } from '../data/training.js'
import { withAttrs } from './players.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { effect } from './staff.js'
import { isFit } from './squads.js'

// משקל כל מיקוד על התכונות
const FIELD_FOCUS = {
  shooting: { power: 1, technique: 0.8, composure: 0.2 },
  swimming: { speed: 1, endurance: 0.8 },
  strength: { strength: 1, endurance: 0.8 },
  attack: { technique: 0.8, passing: 1 },
  defense: { marking: 1, blocking: 0.8 },
  powerplay: { passing: 0.6, technique: 0.6, power: 0.4 },
  mandown: { blocking: 0.9, marking: 0.5, composure: 0.3 },
  tactics: { composure: 0.8, passing: 0.5, blocking: 0.4 },
}
const KEEPER_FOCUS = {
  shooting: { reflexes: 0.8, oneOnOne: 0.5 },
  swimming: { reach: 0.9, outlet: 0.4 },
  strength: { reach: 1, reflexes: 0.3 },
  attack: { outlet: 1, composure: 0.4 },
  defense: { angles: 0.9, oneOnOne: 0.5 },
  powerplay: { outlet: 0.6, reflexes: 0.5 },
  mandown: { reflexes: 0.6, angles: 0.6 },
  tactics: { composure: 0.8, angles: 0.5, outlet: 0.3 },
}
export const FOCUS_IDS = Object.keys(FIELD_FOCUS)
const PACE = 1.25 // כל תכונה שוקלת פחות בדירוג מאשר כשהיו חמש

// נקודות בשבוע לתכונה במשקל 1
export const ageRate = (age) => (age <= 19 ? 0.42 : age <= 22 ? 0.32 : age <= 25 ? 0.2 : age <= 28 ? 0.09 : age <= 31 ? 0.04 : 0.015)

const FITNESS = new Set(['speed', 'endurance', 'strength'])

// השפעת הצוות על קצב ההתקדמות: שוער לפי מאמן השוערים, ושחקן שדה לפי עוזר המאמן ומאמן הכושר
export function staffBoost(career, clubId) {
  const keepers = effect(career, 'keepers', 'progress', clubId)
  const field = effect(career, 'assistant', 'progress', clubId)
  const fitness = effect(career, 'fitness', 'progress', clubId)
  return (p, key) => (p.position === 'GK' ? keepers : field * (FITNESS.has(key) ? fitness : 1))
}

export function trainPlayer(p, focus, rng, progress = 1, boost = () => 1) {
  const weights = (p.position === 'GK' ? KEEPER_FOCUS : FIELD_FOCUS)[focus]
  // ככל שמתקרבים לפוטנציאל ההתקדמות נחלשת
  const room = clamp((p.potential - p.overall) / 8, 0.08, 1)
  const attrs = { ...p.attrs }
  for (const key of Object.keys(weights)) attrs[key] += weights[key] * PACE * progress * boost(p, key) * ageRate(p.age) * room * rng.range(0.6, 1.4)
  return withAttrs(p, attrs)
}

const drill = (level, on, progress) => (on ? Math.min(100, level + 6 * progress) : Math.max(50, level - 1.5))

// מיקוד שמעלה גם מד תרגול קבוצתי
export const DRILLS = { powerplay: 'powerplay', mandown: 'mandown', cohesion: 'tactics' }

// שבוע אימונים: המשתמש לפי הבחירה שלו, שאר הקבוצות בעומס רגיל עם מיקוד מתחלף. פצועים לא מתאמנים.
export function trainWeek(career) {
  const { focus, sessions } = career.training
  const load = loadOf(sessions)
  const focusOf = {}
  const boostOf = {}
  for (const id of Object.keys(career.clubs)) {
    focusOf[id] = id === career.clubId ? focus : createRng(hashSeed(career.seed, career.year, career.day, 'focus', id)).pick(FOCUS_IDS)
    boostOf[id] = staffBoost(career, id)
  }
  const rng = createRng(hashSeed(career.seed, career.year, career.day, 'training'))
  const players = {}
  for (const [id, p] of Object.entries(career.players)) {
    const mine = p.clubId === career.clubId
    const trained = isFit(p) ? trainPlayer(p, focusOf[p.clubId], rng, mine ? load.progress : 1, boostOf[p.clubId]) : p
    players[id] = mine && load.morale ? { ...trained, morale: clamp(trained.morale + load.morale, 20, 100) } : trained
  }
  const progress = load.progress * effect(career, 'assistant', 'progress')
  const drills = Object.fromEntries(Object.entries(DRILLS).map(([key, id]) => [key, drill(career.training[key], focus === id, progress)]))
  return { ...career, players, training: { ...career.training, ...drills } }
}

export const trainingRisk = (career) => (p) => loadOf(p.clubId === career.clubId ? career.training.sessions : DEFAULT_SESSIONS).risk
