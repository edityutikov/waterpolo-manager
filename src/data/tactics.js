import { LEFT_SIDE, RIGHT_SIDE } from './hands.js'

// טקטיקה אחת או שתיים תואמות בכל צד: { attack: [..], defense: [..], intensity, side, spot }
// side ו-spot נקראים לפי התוקף היריב, ומשפיעים רק באזורית מצד אחד ובאזורית מעמדה.
export const MAX_TACTICS = 2
export const TACTIC_SIDES = ['right', 'left']
export const TACTIC_SPOTS = ['LW', 'LD', 'CB', 'RD', 'RW']
// manUp: המערך ב-6 על 5. manDown: המערך ב-5 על 6.
export const MAN_UP_IDS = ['4-2', '3-3']
export const MAN_DOWN_IDS = ['zone', 'press']
export const DEFAULT_TACTICS = { attack: ['normal'], defense: ['press'], intensity: 'balanced', side: 'right', spot: 'CB', manUp: '4-2', manDown: 'zone' }

const SHAPES = new Set(['press', 'zone', 'wings', 'side', 'spot']) // מערכי עמידה: רק אחד בכל פעם
export const ZONES = new Set(['zone', 'wings', 'side', 'spot'])
const PAIRS = [['counter', 'patient'], ['press', 'retreat'], ['double', 'zone'], ['double', 'wings']]

export const tacticsClash = (a, b) =>
  a !== b && (a === 'normal' || b === 'normal' || (SHAPES.has(a) && SHAPES.has(b)) || PAIRS.some((p) => p.includes(a) && p.includes(b)))

// בחירה תקינה: אחת או שתיים שונות, שלא סותרות. known = המזהים של אותו צד.
export const validChoice = (list, known) =>
  Array.isArray(list) && list.length >= 1 && list.length <= MAX_TACTICS && list.every((id) => known.includes(id)) && (list.length === 1 || (list[0] !== list[1] && !tacticsClash(...list)))

// לחיצה על טקטיקה: בחורה מתבטלת, וחדשה מחליפה את מי שסותר אותה, או את הוותיקה כשכבר יש שתיים
export function toggleTactic(list, id) {
  if (list.includes(id)) {
    if (list.length > 1) return list.filter((x) => x !== id)
    return SHAPES.has(id) || id === 'double' || id === 'retreat' ? list : ['normal']
  }
  const keep = list.filter((x) => !tacticsClash(x, id))
  return [...keep.slice(-(MAX_TACTICS - 1)), id]
}

// התוקפים שהשומר שלהם נסוג פנימה לעזור על הסנטר
export function droppedSlots({ defense, side, spot }) {
  if (defense.includes('wings')) return new Set(['LW', 'RW'])
  if (defense.includes('side')) return side === 'right' ? RIGHT_SIDE : LEFT_SIDE
  if (defense.includes('spot')) return new Set([spot])
  return new Set()
}
