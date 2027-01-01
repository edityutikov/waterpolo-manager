// כמות אימונים בשבוע. progress: קצב ההתקדמות. recovery: נקודות רעננות לשבוע מלא. risk: סיכון פציעה שבועי לשחקן. morale: בכל שבוע שני.
const LOADS = {
  3: { progress: 0.6, recovery: 62, morale: 1, risk: 0.0024 },
  4: { progress: 0.75, recovery: 58, morale: 1, risk: 0.0036 },
  5: { progress: 0.9, recovery: 55, morale: 0, risk: 0.0047 },
  6: { progress: 1, recovery: 52, morale: 0, risk: 0.0055 },
  7: { progress: 1.12, recovery: 47, morale: -1, risk: 0.008 },
  8: { progress: 1.24, recovery: 42, morale: -1, risk: 0.0114 },
  9: { progress: 1.34, recovery: 36, morale: -3, risk: 0.0161 },
  10: { progress: 1.42, recovery: 30, morale: -3, risk: 0.0213 },
}

export const MIN_SESSIONS = 3
export const MAX_SESSIONS = 10
export const DEFAULT_SESSIONS = 6 // גם של כל קבוצות המחשב

export const loadOf = (sessions) => LOADS[sessions]

const LEVELS = [
  { max: 4, id: 'light', name: 'קל', hint: 'התאוששות מהירה ומעט פציעות, אבל ההתקדמות איטית' },
  { max: 6, id: 'normal', name: 'רגיל', hint: 'איזון בין התקדמות להתאוששות' },
  { max: 8, id: 'intense', name: 'אינטנסיבי', hint: 'התקדמות מהירה, פחות התאוששות ויותר פציעות' },
  { max: 10, id: 'extreme', name: 'קיצוני', hint: 'התקדמות מרבית, אבל הרעננות והמורל נשחקים וסיכון הפציעות גבוה' },
]
export const loadLevel = (sessions) => LEVELS.find((l) => sessions <= l.max)

// ---------- יחידות אימון ----------

export const UNITS_PER_SESSION = 2
export const unitsFor = (sessions) => sessions * UNITS_PER_SESSION
export const FOCUS_IDS = ['shooting', 'swimming', 'strength', 'center', 'attack', 'defense', 'powerplay', 'mandown', 'zonal', 'tactics']
export const unitsUsed = (units) => FOCUS_IDS.reduce((s, id) => s + units[id], 0)
// מדי תרגול שנוספו בתוך גרסת שמירה 6. שמירה שאין בה אותם מתחילה ברמה הרגילה.
export const NEW_DRILLS = { attack: 50, defense: 50, center: 50 }
export const noUnits = () => Object.fromEntries(FOCUS_IDS.map((id) => [id, 0]))
// חלוקה מאוזנת ל-6 אימונים: נקודת הפתיחה של קריירה חדשה
export const defaultUnits = () => ({ ...noUnits(), shooting: 2, swimming: 2, strength: 2, attack: 2, defense: 2, tactics: 2 })

// תוכנית האימונים ומדי התרגול של קריירה חדשה, ושל מאמן שהגיע למועדון חדש
export const openingTraining = () => ({ sessions: DEFAULT_SESSIONS, units: defaultUnits(), powerplay: 50, mandown: 50, cohesion: 50, zonal: 50, ...NEW_DRILLS })

// פחות אימונים: העודף יורד יחידה אחר יחידה, תמיד מהנושא הגדול ביותר
export function trimUnits(units, total) {
  const next = { ...units }
  while (unitsUsed(next) > total) next[FOCUS_IDS.reduce((big, id) => (next[id] >= next[big] ? id : big))]--
  return next
}

// WEAR: נקודות רעננות שיורדות מההתאוששות כשכל השבוע מוקדש לנושא (שלילי = שבוע קל). PHYSICAL: כמה הוא בונה כושר משחק.
const WEAR = { swimming: 5, strength: 5, center: 2, powerplay: -2, mandown: -2, zonal: -2, tactics: -3 }
const PHYSICAL_SHARE = { swimming: 1, strength: 1, center: 0.4 }
const weigh = (units, total, table) => FOCUS_IDS.reduce((s, id) => s + (units[id] / total) * (table[id] ?? 0), 0)
export const wearOf = (units, sessions) => weigh(units, unitsFor(sessions), WEAR)
export const physicalShare = (units, sessions) => weigh(units, unitsFor(sessions), PHYSICAL_SHARE)

// תשואה פוחתת: שיפור מלא עד 80, יורד ל-40% ב-88 ול-5% מ-95
export const returns = (value) => (value <= 80 ? 1 : value <= 88 ? 1 - 0.075 * (value - 80) : Math.max(0.05, 0.4 - 0.05 * (value - 88)))
