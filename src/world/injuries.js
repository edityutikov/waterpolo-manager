import { notify } from './inbox.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { futureSquads, hasEnoughFit, isFit } from './squads.js'

// פציעות אופייניות בכדורמים. weeks: משך מינימלי ומרבי.
export const INJURIES = {
  shoulder: { name: 'פציעת כתף', weeks: [2, 3], odds: 4 },
  finger: { name: 'פציעת אצבע', weeks: [1, 2], odds: 3 },
  strain: { name: 'מתיחת שריר', weeks: [1, 3], odds: 4 },
}
export const MAX_WEEKS = 3
export const MATCH_RISK = 0.005 // סיכון לשחקן בכל משחק שבו שותף

export const weeksText = (weeks) => (weeks === 1 ? 'שבוע' : weeks === 2 ? 'שבועיים' : `${weeks} שבועות`)
export const injuryText = ({ type, weeks }) => `${INJURIES[type].name}, חזרה בעוד ${weeksText(weeks)}`

// מי שמותש או ותיק נפצע יותר
const fragility = (p) => (p.stamina < 40 ? 1.5 : 1) * (p.age >= 30 ? 1.25 : 1)

// מגריל פציעות. riskOf מחזיר את הסיכון הבסיסי של כל שחקן.
// פציעה מתבטלת אם היא תשאיר פחות מ-13 כשירים או בלי שוער כשיר, גם אחרי ההעברות הממתינות.
export function rollInjuries(career, key, riskOf) {
  const rng = createRng(hashSeed(career.seed, career.year, career.day, 'injury', key))
  const hurt = Object.values(career.players).filter((p) => {
    const risk = isFit(p) ? riskOf(p) : 0
    return risk > 0 && rng.chance(clamp(risk * fragility(p), 0, 0.5))
  })
  if (!hurt.length) return career

  const types = Object.keys(INJURIES)
  const players = { ...career.players }
  const current = Object.fromEntries(Object.keys(career.clubs).map((id) => [id, []]))
  for (const p of Object.values(players)) current[p.clubId].push(p)
  const future = futureSquads(career)
  let next = career
  for (const p of hurt) {
    const type = rng.weighted(types, (t) => INJURIES[t].odds)
    const injury = { type, weeks: rng.int(...INJURIES[type].weeks) }
    const squads = [current[p.clubId], ...Object.values(future).filter((s) => s.includes(p))]
    if (!squads.every((s) => hasEnoughFit(s.filter((x) => x !== p && isFit(players[x.id]))))) continue
    players[p.id] = { ...p, injury }
    if (p.clubId === career.clubId) next = notify(next, 'injury', `${p.name} נפצע: ${INJURIES[type].name}. ייעדר ${weeksText(injury.weeks)}.`)
  }
  return { ...next, players }
}

// סוף שבוע עבר: שבוע אחד פחות לכל פצוע
export function healWeek(career) {
  const players = { ...career.players }
  let next = career
  for (const p of Object.values(career.players)) {
    if (!p.injury) continue
    const weeks = p.injury.weeks - 1
    players[p.id] = { ...p, injury: weeks > 0 ? { ...p.injury, weeks } : null }
    if (weeks === 0 && p.clubId === career.clubId) next = notify(next, 'injury', `${p.name} החלים וכשיר למשחק.`)
  }
  return { ...next, players }
}
