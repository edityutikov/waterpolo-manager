import { DIST, POOL } from '../engine/rules.js'

// סימוני הבריכה לפי חוקת World Aquatics. נתונים בלבד, בלי ציור.
export const COLORS = { white: '#f2fbff', red: '#ff4b45', yellow: '#ffd23f' }

const HALF = POOL.L / 2
const both = (d) => [d, POOL.L - d]
export const fromGoal = (y) => Math.min(y, POOL.L - y)

// קונוסים על השפה: y לאורך הבריכה. ה-5 מ' זהה ל-2 מ'.
export const CONES = [
  ...both(0).map((y) => ({ y, color: COLORS.white })),
  ...both(DIST.two).map((y) => ({ y, color: COLORS.red })),
  ...both(DIST.penalty).map((y) => ({ y, color: COLORS.red })),
  ...both(DIST.six).map((y) => ({ y, color: COLORS.yellow })),
  { y: HALF, color: COLORS.white },
]

export const floatColor = (y) => {
  const d = fromGoal(y)
  return d <= DIST.two || d === DIST.penalty ? COLORS.red : d < DIST.six ? COLORS.yellow : COLORS.white
}

// מצופי המסלול בכל צד: אחד לכל חצי מטר, כולם באותו גודל. אחד מהם יושב בדיוק על קו ה-5 מ'.
export const FLOATS = Array.from({ length: POOL.L * 2 + 1 }, (_, i) => i * 0.5).map((y) => ({ y, color: floatColor(y) }))

// קו השער, זהה בשני הצדדים. x0-x1 לרוחב הבריכה, מהדופן העליונה (W) לתחתונה (0).
// אדום: 2 מ' מכל צד של השער, ו-2 מ' בחזית אזור ההרחקה שליד הדופן התחתונה.
const POST = (POOL.W - POOL.GOAL_W) / 2
const REENTRY_FRONT = 2
const EDGES = [POOL.W, POOL.W - POST + DIST.two, POOL.W - POST, POST, POST - DIST.two, REENTRY_FRONT, 0]
export const GOAL_LINE = ['white', 'red', 'white', 'red', 'white', 'red'].map((name, i) => ({ x0: EDGES[i], x1: EDGES[i + 1], color: COLORS[name] }))

// תיבת אזור ההרחקה של קבוצה: y0-y1 לאורך הבריכה (מחוץ לקו השער), x0-x1 לרוחבה
export function reentryBox(team) {
  const own = team.dir < 0 ? POOL.L : 0
  const edge = own + (team.dir < 0 ? 1 : -1) * (POOL.BEHIND - 0.1)
  return { y0: Math.min(own, edge), y1: Math.max(own, edge), x0: 0, x1: REENTRY_FRONT }
}
