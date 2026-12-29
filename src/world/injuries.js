import { effect } from './staff.js'
import { daysBetween, nextDate, restDays } from './calendar.js'
import { injuryFactor } from './condition.js'
import { notify } from './inbox.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { DOUBT_DAYS, futureSquadOf, futureSquads, hasEnoughFit, isFit, squadOf, userFixture } from './squads.js'

// חומרה: סיכוי יחסי ומשך בימים, לפני השפעת הרופא והפיזיותרפיסט
export const GRADES = {
  light: { name: 'קלה', odds: 50, days: [3, 7] },
  medium: { name: 'בינונית', odds: 40, days: [8, 21] },
  severe: { name: 'קשה', odds: 10, days: [28, 42] },
}

// פציעות אופייניות בכדורמים. contact: יכולה לקרות גם ממגע במשחק חי.
export const INJURIES = {
  finger: { name: 'נקע קל באצבע', grade: 'light', contact: true },
  eye: { name: 'שריטה בעין', grade: 'light', contact: true },
  face: { name: 'מכה בפנים', grade: 'light', contact: true },
  ribs: { name: 'מכה בצלעות', grade: 'light', contact: true },
  ear: { name: 'דלקת אוזן ("אוזן שחיינים")', grade: 'light' },
  load: { name: 'עומס קל בכתף', grade: 'light' },
  shoulder: { name: 'דלקת גיד בכתף ("כתף זורק")', grade: 'medium' },
  sprain: { name: 'נקע משמעותי באצבע', grade: 'medium', contact: true },
  wrist: { name: 'נקע בשורש כף היד', grade: 'medium', contact: true },
  eardrum: { name: 'חבלה בעור התוף', grade: 'medium', contact: true },
  groin: { name: 'מתיחת מפשעה', grade: 'medium' },
  thigh: { name: 'מתיחת ירך', grade: 'medium' },
  knee: { name: 'גירוי בברך', grade: 'medium' },
  back: { name: 'מתיחת גב תחתון', grade: 'medium' },
  dislocation: { name: 'פריקה באצבע', grade: 'severe', contact: true },
  fracture: { name: 'שבר קטן באצבע', grade: 'severe', contact: true },
  rib: { name: 'סדק בצלע', grade: 'severe', contact: true },
  shoulderTear: { name: 'קרע חלקי בכתף', grade: 'severe' },
  groinTear: { name: 'קרע חלקי במפשעה', grade: 'severe' },
}
const TYPES = Object.keys(INJURIES)
export const MAX_DAYS = 90
export const MATCH_RISK = 0.006 // סיכון לשחקן בכל משחק מדומה שבו שותף. במשחק חי הפציעות הן ממגע, מתוך המנוע.
const SETBACK = [3, 7] // ימי עיכוב ביום החזרה
const AGGRAVATED = [5, 12] // ימים שנוספים למי ששיחק בספק והחמיר
const LOW_FIT = 14 // מכאן ומטה מגיעה הצעה להקפיץ צעיר

const roundWeeks = (days) => Math.max(1, Math.round(days / 7))
export const weeksText = (weeks) => (weeks === 1 ? 'שבוע' : weeks === 2 ? 'שבועיים' : `${weeks} שבועות`)
export const daysText = (days) => (days > 10 ? weeksText(roundWeeks(days)) : days === 1 ? 'יום' : days === 2 ? 'יומיים' : `${days} ימים`)

// טווח החזרה שהצוות הרפואי יודע לתת. הטווח תמיד כולל את האמת, ועם רופא ברמה 5 הוא מדויק.
export function returnRange(career, player) {
  const { days, type } = player.injury
  const error = effect(career, 'doctor', 'error', player.clubId)
  const lean = createRng(hashSeed('return', player.id, type)).range(-1, 1)
  const center = days * (1 + lean * error)
  return [Math.max(1, Math.round(center - days * error)), Math.max(1, Math.round(center + days * error))]
}

export function returnText(career, player) {
  const [low, high] = returnRange(career, player)
  if (daysText(low) === daysText(high)) return daysText(high)
  return high <= 10 ? `${low}-${high} ימים` : roundWeeks(low) === roundWeeks(high) ? weeksText(roundWeeks(high)) : `${roundWeeks(low)}-${roundWeeks(high)} שבועות`
}

// מי שמותש או ותיק נפצע יותר
const fragility = (p) => injuryFactor(p.stamina) * (p.age >= 30 ? 1.25 : 1)

function createInjury(career, player, rng, contact) {
  const grade = rng.weighted(Object.keys(GRADES), (g) => GRADES[g].odds)
  const type = rng.pick(TYPES.filter((t) => INJURIES[t].grade === grade && (!contact || INJURIES[t].contact)))
  const factor = effect(career, 'doctor', 'healing', player.clubId) * effect(career, 'physio', 'healing', player.clubId)
  return { type, days: Math.max(2, Math.round(rng.int(...GRADES[grade].days) * factor)) }
}

// ימים עד המשחק הבא שכבר קבוע לי. כשאין כזה: עד המועד הבא בלוח.
function daysToMatch(career) {
  const { date } = career
  const dates = career.fixtures.filter((f) => f.date > date && (f.home === career.clubId || f.away === career.clubId)).map((f) => f.date)
  return daysBetween(date, dates.sort()[0] ?? nextDate(career, date))
}

// פוצע את השחקנים שברשימה, חוץ ממי שיציאתו תשאיר סגל עם פחות מ-13 כשירים או בלי שוער כשיר,
// עכשיו או אחרי ההעברות הממתינות. gap = ימים עד המועד הבא. spread = הפציעה קורית ביום כלשהו עד אז.
function inflict(career, hurt, rng, { contact = false, spread = false } = {}) {
  if (!hurt.length) return career
  const gap = restDays(career)
  const wait = daysToMatch(career)
  const players = { ...career.players }
  const current = Object.fromEntries(Object.keys(career.clubs).map((id) => [id, []]))
  for (const p of Object.values(players)) current[p.clubId].push(p)
  const future = futureSquads(career)
  let next = career
  for (const p of hurt) {
    const injury = createInjury(career, p, rng, contact)
    const delay = spread ? rng.int(0, gap - 1) : 0
    const squads = [current[p.clubId], ...Object.values(future).filter((s) => s.includes(p))]
    if (!squads.every((s) => hasEnoughFit(s.filter((x) => x !== p && isFit(players[x.id]))))) continue
    players[p.id] = { ...p, injury: { ...injury, days: injury.days + delay } }
    if (p.clubId !== career.clubId) continue
    const left = injury.days + delay - wait
    const outlook = left <= 0 ? 'צפוי לחזור עד המשחק הבא' : left <= DOUBT_DAYS ? 'בספק למשחק הבא' : `צפי חזרה: ${returnText(career, { ...p, injury })}`
    next = notify(next, 'injury', `${p.name} נפצע: ${INJURIES[injury.type].name}. ${outlook}.`)
  }
  return { ...next, players }
}

// מגריל פציעות. riskOf מחזיר את הסיכון הבסיסי של כל שחקן.
export function rollInjuries(career, key, riskOf, options) {
  const rng = createRng(hashSeed(career.seed, career.year, career.date, 'injury', key))
  const prevention = Object.fromEntries(Object.keys(career.clubs).map((id) => [id, effect(career, 'physio', 'risk', id)]))
  const hurt = Object.values(career.players).filter((p) => {
    const risk = isFit(p) ? riskOf(p) : 0
    return risk > 0 && rng.chance(clamp(risk * fragility(p) * prevention[p.clubId], 0, 0.5))
  })
  return inflict(career, hurt, rng, options)
}

// מי יכול להיפצע במשחק החי של המועדון בלי לרדת מהמינימום
export function hurtableIds(career, clubId) {
  const squads = [squadOf(career, clubId), futureSquadOf(career, clubId)]
  return new Set(squads[0].filter((p) => isFit(p) && squads.every((s) => hasEnoughFit(s.filter((x) => x.id !== p.id && isFit(x))))).map((p) => p.id))
}

// פציעות המגע מהמשחק החי. ids = מי שיצא פצוע.
export const contactInjuries = (career, ids, key = 'contact') =>
  inflict(
    career,
    ids.map((id) => career.players[id]).filter((p) => p && isFit(p)),
    createRng(hashSeed(career.seed, career.year, career.date, key)),
    { contact: true },
  )

// מי ששיחק בספק עלול להחמיר את הפציעה
export function aggravate(career, played, key = 'aggravate') {
  const rng = createRng(hashSeed(career.seed, career.year, career.date, key))
  let next = career
  for (const p of Object.values(career.players)) {
    if (!p.injury || !played.has(p.id) || !rng.chance(effect(career, 'doctor', 'aggravate', p.clubId))) continue
    const injury = { ...p.injury, days: Math.min(MAX_DAYS, p.injury.days + rng.int(...AGGRAVATED)) }
    next = { ...next, players: { ...next.players, [p.id]: { ...p, injury } } }
    if (p.clubId === career.clubId) next = notify(next, 'injury', `${p.name} שיחק בספק והפציעה החמירה. צפי חזרה: ${returnText(career, { ...p, injury })}.`)
  }
  return next
}

// הימים עד המועד הבא עוברים. before = הקריירה בתחילת המועד: מי שנפצע במהלכו כבר קיבל הודעה מלאה.
export function healDays(career, before) {
  const gap = restDays(before)
  const plays = Boolean(userFixture({ ...career, date: nextDate(before) }))
  const rng = createRng(hashSeed(career.seed, career.year, before.date, 'heal'))
  const players = { ...career.players }
  let next = career
  for (const p of Object.values(career.players)) {
    if (!p.injury) continue
    const known = Boolean(before.players[p.id]?.injury)
    const tell = (text) => {
      if (known && p.clubId === career.clubId) next = notify(next, 'injury', text)
    }
    let days = p.injury.days - gap
    if (days <= 0 && known && rng.chance(effect(career, 'doctor', 'setback', p.clubId))) {
      days = rng.int(...SETBACK)
      tell(`עיכוב בהחלמה של ${p.name}: עוד ${daysText(days)}.`)
    } else if (days <= 0) tell(`${p.name} החלים וכשיר למשחק.`)
    else if (plays && days <= DOUBT_DAYS && p.injury.days > DOUBT_DAYS) tell(`${p.name} בספק: אפשר לשבץ אותו למשחק הבא בסיכון להחמרה, או לתת לו להחלים.`)
    players[p.id] = { ...p, injury: days > 0 ? { ...p.injury, days } : null }
  }
  next = { ...next, players }
  const fitNow = (c) => squadOf(c, c.clubId).filter(isFit).length
  const left = fitNow(next)
  if (left <= LOW_FIT && left < fitNow(before)) next = notify(next, 'injury', `נשארו רק ${left} שחקנים כשירים. אפשר להקפיץ צעיר ממחלקת הנוער.`)
  return next
}
