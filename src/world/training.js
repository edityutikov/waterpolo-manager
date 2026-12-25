import { ATTRS } from '../data/positions.js'
import { withAttrs } from './players.js'
import { clamp, createRng, hashSeed } from './rng.js'

// משקל כל מיקוד על התכונות. שוערים מתאמנים על הצלות גם באימון קליעות.
const FIELD_FOCUS = {
  fitness: { swim: 1, str: 0.6 },
  shooting: { shoot: 1, pass: 0.3 },
  defense: { def: 1, str: 0.4 },
  powerplay: { pass: 0.6, shoot: 0.6 },
  tactics: { pass: 0.8, def: 0.4 },
}
const KEEPER_FOCUS = {
  fitness: { swim: 0.8, str: 0.8 },
  shooting: { def: 0.6 },
  defense: { def: 1 },
  powerplay: { def: 0.5, pass: 0.3 },
  tactics: { pass: 1, def: 0.2 },
}
export const FOCUS_IDS = Object.keys(FIELD_FOCUS)

// נקודות בשבוע לתכונה במשקל 1
export const ageRate = (age) => (age <= 19 ? 0.42 : age <= 22 ? 0.32 : age <= 25 ? 0.2 : age <= 28 ? 0.09 : age <= 31 ? 0.04 : 0.015)

export function trainPlayer(p, focus, rng) {
  const weights = (p.position === 'GK' ? KEEPER_FOCUS : FIELD_FOCUS)[focus]
  // ככל שמתקרבים לפוטנציאל ההתקדמות נחלשת
  const room = clamp((p.potential - p.overall) / 8, 0.08, 1)
  const attrs = { ...p.attrs }
  for (const key of ATTRS) if (weights[key]) attrs[key] += weights[key] * ageRate(p.age) * room * rng.range(0.6, 1.4)
  return withAttrs(p, attrs)
}

const drill = (level, on) => (on ? Math.min(100, level + 6) : Math.max(50, level - 1.5))

// שבוע אימונים: המשתמש לפי הבחירה שלו, שאר הקבוצות עם מיקוד מתחלף
export function trainWeek(career) {
  const { focus, powerplay, cohesion } = career.training
  const focusOf = {}
  for (const id of Object.keys(career.clubs)) {
    focusOf[id] = id === career.clubId ? focus : createRng(hashSeed(career.seed, career.year, career.day, 'focus', id)).pick(FOCUS_IDS)
  }
  const rng = createRng(hashSeed(career.seed, career.year, career.day, 'training'))
  const players = {}
  for (const [id, p] of Object.entries(career.players)) players[id] = trainPlayer(p, focusOf[p.clubId], rng)
  return {
    ...career,
    players,
    training: { focus, powerplay: drill(powerplay, focus === 'powerplay'), cohesion: drill(cohesion, focus === 'tactics') },
  }
}
