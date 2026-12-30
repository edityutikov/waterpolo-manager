import { HAND, handShot, isLeftyRight } from '../data/hands.js'
import { BODY_EFFECT, massOf, tallOf } from '../data/physique.js'
import { eff } from './stamina.js'

// תרגום תכונות וגוף ליכולת בכל מצב משחק. הכול בסולם 0-100 של התכונות.
const mix = (agent, weights) => {
  let sum = 0
  for (const key in weights) sum += eff(agent, key) * weights[key]
  return sum
}

const FAR_SHOT = { power: 0.55, technique: 0.45 }
const CLOSE_SHOT = { technique: 0.6, power: 0.25, strength: 0.15 }
const CENTER_SHOT = { technique: 0.5, power: 0.15, strength: 0.35 }
const PENALTY_SHOT = { technique: 0.55, power: 0.15, composure: 0.3 }
const FAR_SAVE = { angles: 0.4, reach: 0.3, reflexes: 0.3 }
const CLOSE_SAVE = { reflexes: 0.45, angles: 0.25, oneOnOne: 0.3 }
const FREE_SAVE = { reflexes: 0.3, angles: 0.15, oneOnOne: 0.55 } // תוקף לבד מול השוער
const PENALTY_SAVE = { oneOnOne: 0.75, composure: 0.25 }
const GUARD = { marking: 0.5, blocking: 0.5 }
const DUEL_GUARD = { marking: 0.6, strength: 0.4 }

export const shotSkill = (a, far) => mix(a, far ? FAR_SHOT : a.slot === 'CF' ? CENTER_SHOT : CLOSE_SHOT)
export const saveSkill = (k, far, free) =>
  mix(k, far ? FAR_SAVE : free ? FREE_SAVE : CLOSE_SAVE) + (far ? tallOf(k.p) * BODY_EFFECT.keeper : 0)

// ניסיון: 50 הוא האמצע, ומי שמעליו רגוע יותר. steady = כמה פחות עבירות ואיבודים, עד 10% לכל כיוון.
const seasoned = (p) => p.experience - 50
export const steady = (p) => 1 - seasoned(p) * 0.002
// קור רוח ברגעי הכרעה: התכונה, הניסיון, והקפטן כשהוא במים
export const nerve = (m, a) => eff(a, 'composure') + seasoned(a.p) * 0.15 + m.teams[a.team].lead * 4

export const penaltyShot = (a) => mix(a, PENALTY_SHOT) + seasoned(a.p) * 0.12 + a.p.mental * 0.4 + (a.p.stamina - 70) * 0.06
export const penaltySave = (k) => mix(k, PENALTY_SAVE) + seasoned(k.p) * 0.12 + k.p.mental * 0.4

// לוב: דיוק הזורק מול גובה השוער והעלייה שלו במים
export const lobEdge = (a, k) => eff(a, 'technique') - eff(k, 'reach') - tallOf(k.p) * BODY_EFFECT.keeperLob

// מאבק גוף: כוח ומסה
export const duel = (a) => eff(a, 'strength') + massOf(a.p) * BODY_EFFECT.duel
export const duelGuard = (a) => mix(a, DUEL_GUARD) + massOf(a.p) * BODY_EFFECT.duel

// יתרון התוקף על השומר הקרוב בזמן הזריקה
export const shotOverGuard = (a, guard) =>
  duel(a) * 0.5 + eff(a, 'speed') * 0.5 - mix(guard, GUARD) + (tallOf(a.p) - tallOf(guard.p)) * BODY_EFFECT.shotOver

// יתרון החוסם על הזורק
export const blockEdge = (guard, a) =>
  eff(guard, 'blocking') - eff(a, 'technique') + (tallOf(guard.p) - tallOf(a.p)) * BODY_EFFECT.block

export const handFactor = (a, powerplay) =>
  handShot(a.p.hand, a.slot) * (powerplay && isLeftyRight(a.p.hand, a.slot) ? HAND.powerplay : 1)
export const quickRelease = (a) => isLeftyRight(a.p.hand, a.slot)

export const passing = (a) => eff(a, a.slot === 'GK' ? 'outlet' : 'passing')

// רגעי הכרעה: סוף שעון ההתקפה, או סוף משחק צמוד
export function isClutch(m) {
  if (Math.min(m.shotClock, m.clock) < 4) return true
  return m.quarter === 4 && m.clock < 180 && Math.abs(m.teams[0].score - m.teams[1].score) <= 2
}
