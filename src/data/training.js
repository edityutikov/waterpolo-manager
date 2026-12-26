// כמות אימונים בשבוע. progress: קצב ההתקדמות. recovery: נקודות כושר לשבוע מלא. risk: סיכון פציעה שבועי לשחקן.
const LOADS = {
  3: { progress: 0.6, recovery: 62, morale: 1, risk: 0.004 },
  4: { progress: 0.75, recovery: 58, morale: 1, risk: 0.006 },
  5: { progress: 0.9, recovery: 55, morale: 0, risk: 0.008 },
  6: { progress: 1, recovery: 52, morale: 0, risk: 0.009 },
  7: { progress: 1.12, recovery: 47, morale: -1, risk: 0.014 },
  8: { progress: 1.24, recovery: 42, morale: -1, risk: 0.02 },
  9: { progress: 1.34, recovery: 36, morale: -3, risk: 0.03 },
  10: { progress: 1.42, recovery: 30, morale: -3, risk: 0.04 },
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
