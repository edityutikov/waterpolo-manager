import { handFit } from './hands.js'

// שבע העמדות בבריכה
export const SLOTS = ['GK', 'CF', 'CB', 'LW', 'RW', 'LD', 'RD']
export const FIELD_SLOTS = SLOTS.slice(1)

// 9 תכונות לשחקן שדה, ו-6 אחרות לשוער. קור רוח משותף לשניהם.
export const FIELD_ATTRS = ['speed', 'endurance', 'strength', 'power', 'technique', 'passing', 'marking', 'blocking', 'composure']
export const KEEPER_ATTRS = ['reflexes', 'angles', 'reach', 'oneOnOne', 'outlet', 'composure']
export const attrsOf = (position) => (position === 'GK' ? KEEPER_ATTRS : FIELD_ATTRS)

const WING = { speed: 0.2, endurance: 0.1, strength: 0.07, power: 0.12, technique: 0.19, passing: 0.14, marking: 0.08, blocking: 0.05, composure: 0.05 }
const DRIVER = { speed: 0.13, endurance: 0.09, strength: 0.07, power: 0.19, technique: 0.15, passing: 0.17, marking: 0.09, blocking: 0.06, composure: 0.05 }

// משקל כל תכונה בציון הכללי. גובה, משקל ויד חזקה משפיעים רק במשחק עצמו.
export const WEIGHTS = {
  GK: { reflexes: 0.28, angles: 0.24, reach: 0.16, oneOnOne: 0.14, outlet: 0.08, composure: 0.1 },
  CF: { speed: 0.05, endurance: 0.07, strength: 0.3, power: 0.1, technique: 0.19, passing: 0.11, marking: 0.05, blocking: 0.05, composure: 0.08 },
  CB: { speed: 0.08, endurance: 0.09, strength: 0.2, power: 0.08, technique: 0.06, passing: 0.1, marking: 0.2, blocking: 0.13, composure: 0.06 },
  LW: WING,
  RW: WING,
  LD: DRIVER,
  RD: DRIVER,
}

export function overallOf(attrs, position) {
  const w = WEIGHTS[position]
  let sum = 0
  for (const key of attrsOf(position)) sum += attrs[key] * w[key]
  return Math.max(1, Math.min(99, Math.round(sum)))
}

const MIRROR = { LW: 'RW', RW: 'LW', LD: 'RD', RD: 'LD' }
const PERIMETER = new Set(['LW', 'RW', 'LD', 'RD'])

// מקדם התאמה של שחקן לעמדה (1 = עמדה טבעית). 0 = לא חוקי.
export function positionFit(position, slot) {
  if (position === slot) return 1
  if (position === 'GK' || slot === 'GK') return 0
  if (MIRROR[position] === slot) return 0.97
  if (PERIMETER.has(position) && PERIMETER.has(slot)) return 0.94
  return 0.88
}

// כמה השחקן מתאים לעמדה, כולל היד החזקה. לבחירת הרכב בלבד.
export const slotFit = (player, slot) => positionFit(player.position, slot) * handFit(player.hand, slot)
