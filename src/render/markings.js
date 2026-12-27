import { DIST, POOL, REENTRY } from '../engine/rules.js'

// סימוני הבריכה לפי חוקת World Aquatics. נתונים בלבד, בלי ציור.
export const COLORS = { white: '#f2fbff', red: '#ff4b45', yellow: '#ffd23f' }

const HALF = POOL.L / 2
const both = (d) => [d, POOL.L - d]
export const fromGoal = (y) => Math.min(y, POOL.L - y)

// קונוסים על השפה: y לאורך הבריכה. label מבדיל בין שני הקונוסים האדומים.
export const CONES = [
  ...both(0).map((y) => ({ y, color: COLORS.white })),
  ...both(DIST.two).map((y) => ({ y, color: COLORS.red })),
  ...both(DIST.penalty).map((y) => ({ y, color: COLORS.red, label: '5' })),
  ...both(DIST.six).map((y) => ({ y, color: COLORS.yellow })),
  { y: HALF, color: COLORS.white },
]

export const floatColor = (y) => {
  const d = fromGoal(y)
  return d < DIST.two ? COLORS.red : d < DIST.six ? COLORS.yellow : COLORS.white
}

// מצופי המסלול בכל צד: אחד לכל חצי מטר, ומצוף אדום גדול בנקודת ה-5 מ'
export const FLOATS = [
  ...Array.from({ length: POOL.L * 2 }, (_, i) => 0.25 + i * 0.5).map((y) => ({ y, color: floatColor(y), size: 1 })),
  ...both(DIST.penalty).map((y) => ({ y, color: COLORS.red, size: 1.7 })),
]

// תיבת אזור ההרחקה של קבוצה: y0-y1 לאורך הבריכה (מחוץ לקו השער), x0-x1 לרוחבה
export function reentryBox(team) {
  const own = team.dir < 0 ? POOL.L : 0
  const edge = own + (team.dir < 0 ? 1 : -1) * (POOL.BEHIND - 0.1)
  return { y0: Math.min(own, edge), y1: Math.max(own, edge), x0: 0, x1: REENTRY.width }
}
