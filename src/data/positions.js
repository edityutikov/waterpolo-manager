// שבע העמדות בבריכה. למשחק נרשמים 13 שחקנים: 2 שוערים ו-11 שחקני שדה.
export const SLOTS = ['GK', 'CF', 'CB', 'LW', 'RW', 'LD', 'RD']
export const FIELD_SLOTS = SLOTS.slice(1)
export const ATTRS = ['swim', 'shoot', 'def', 'pass', 'str']

// משקל כל תכונה בציון הכללי. אצל שוער "הגנה" היא יכולת ההצלה.
export const WEIGHTS = {
  GK: { swim: 0.05, shoot: 0.02, def: 0.58, pass: 0.13, str: 0.22 },
  CF: { swim: 0.1, shoot: 0.27, def: 0.1, pass: 0.15, str: 0.38 },
  CB: { swim: 0.15, shoot: 0.12, def: 0.38, pass: 0.13, str: 0.22 },
  LW: { swim: 0.28, shoot: 0.27, def: 0.15, pass: 0.2, str: 0.1 },
  RW: { swim: 0.28, shoot: 0.27, def: 0.15, pass: 0.2, str: 0.1 },
  LD: { swim: 0.22, shoot: 0.28, def: 0.17, pass: 0.23, str: 0.1 },
  RD: { swim: 0.22, shoot: 0.28, def: 0.17, pass: 0.23, str: 0.1 },
}

export function overallOf(attrs, position) {
  const w = WEIGHTS[position]
  let sum = 0
  for (const key of ATTRS) sum += attrs[key] * w[key]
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
