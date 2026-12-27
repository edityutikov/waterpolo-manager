// כמות אימונים בשבוע. progress: קצב ההתקדמות. recovery: נקודות כושר לשבוע מלא. risk: סיכון פציעה שבועי לשחקן.
const LOADS = {
  3: { progress: 0.6, recovery: 62, morale: 1, risk: 0.005 },
  4: { progress: 0.75, recovery: 58, morale: 1, risk: 0.0075 },
  5: { progress: 0.9, recovery: 55, morale: 0, risk: 0.01 },
  6: { progress: 1, recovery: 52, morale: 0, risk: 0.0115 },
  7: { progress: 1.12, recovery: 47, morale: -1, risk: 0.017 },
  8: { progress: 1.24, recovery: 42, morale: -1, risk: 0.024 },
  9: { progress: 1.34, recovery: 36, morale: -3, risk: 0.034 },
  10: { progress: 1.42, recovery: 30, morale: -3, risk: 0.045 },
}

export const MIN_SESSIONS = 3
export const MAX_SESSIONS = 10
export const DEFAULT_SESSIONS = 6 // גם של כל קבוצות המחשב

export const loadOf = (sessions) => LOADS[sessions]

const LEVELS = [
  { max: 4, id: 'light', name: 'קל', hint: 'התאוששות מהירה ומעט פציעות, אבל ההתקדמות איטית' },
  { max: 6, id: 'normal', name: 'רגיל', hint: 'איזון בין התקדמות להתאוששות' },
  { max: 8, id: 'intense', name: 'אינטנסיבי', hint: 'התקדמות מהירה, פחות התאוששות ויותר פציעות' },
  { max: 10, id: 'extreme', name: 'קיצוני', hint: 'התקדמות מרבית, אבל הכושר והמורל נשחקים וסיכון הפציעות גבוה' },
]
export const loadLevel = (sessions) => LEVELS.find((l) => sessions <= l.max)
