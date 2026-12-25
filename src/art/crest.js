import { CLUBS } from '../data/clubs.js'
import { hashSeed } from '../world/rng.js'

// קווי מתאר בתוך תיבה של 64x72
export const SHIELDS = [
  'M32 3 L59 10 V36 C59 53 47 63 32 69 C17 63 5 53 5 36 V10 Z',
  'M5 7 H59 V38 C59 55 45 63 32 69 C19 63 5 55 5 38 Z',
  'M32 4 C41 10 50 11 59 9 C61 30 58 55 32 69 C6 55 3 30 5 9 C14 11 23 10 32 4 Z',
  'M32 5 A31 31 0 1 1 31.9 5 Z',
  'M5 14 L18 5 H46 L59 14 V46 L32 69 L5 46 Z',
  'M32 3 L60 19 V51 L32 69 L4 51 V19 Z',
  'M8 5 C16 9 24 9 32 5 C40 9 48 9 56 5 L60 17 C54 28 61 45 32 69 C3 45 10 28 4 17 Z',
]

export const PATTERNS = ['stripes', 'halves', 'diagonal', 'waves', 'chevron', 'hoops', 'quarters', 'sash']
export const CHARGES = ['ball', 'trident', 'waves', 'star', 'cap']

const SKIP = new Set(['הפועל', 'מכבי', 'CN'])

// אות מכל מילה (בלי ה"א הידיעה), או שתיים ממילה יחידה. ראשי תיבות לועזיים נשארים כמו שהם.
export function initialsOf(name) {
  const words = name.replace(/["'׳״]/g, '').split(/[\s-]+/).filter(Boolean)
  const main = words.filter((w) => !SKIP.has(w))
  const list = main.length ? main : words
  if (!list.length) return '?'
  if (/^[A-Z]{2,4}$/.test(list[0])) return list[0]
  const letters = list.length > 1 ? list.slice(0, 2).map((w) => Array.from(w.replace(/^ה(?=.{3})/, ''))[0]) : Array.from(list[0]).slice(0, 2)
  return letters.join('')
}

const channel = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
export const luminance = (hex) => (0.299 * channel(hex, 0) + 0.587 * channel(hex, 1) + 0.114 * channel(hex, 2)) / 255
export const inkOn = (hex) => (luminance(hex) > 0.58 ? '#071723' : '#ffffff')

const PLACE = new Map(CLUBS.map((c, i) => [c.id, i]))

// הכוכבים לפי יוקרת הפתיחה הקבועה, כדי שהסמל לא ישתנה בין עונות
const starsOf = (club) => {
  const prestige = CLUBS[PLACE.get(club.id)]?.prestige ?? 0
  return prestige >= 95 ? 3 : prestige >= 88 ? 2 : prestige >= 80 ? 1 : 0
}

// תיאור הסמל. המיקום ברשימה מבטיח שאין שני מועדונים עם אותו צירוף של מגן, דוגמה וסמל.
export function crestOf(club) {
  const n = PLACE.get(club.id) ?? hashSeed(club.id) % 280
  return {
    shield: n % SHIELDS.length,
    pattern: PATTERNS[(n * 3 + 1) % PATTERNS.length],
    charge: CHARGES[(n * 2) % CHARGES.length],
    initials: initialsOf(club.short ?? club.name ?? ''),
    stars: starsOf(club),
    colors: club.colors,
  }
}
