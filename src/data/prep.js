// אירועי ההכנה: משחקי אימון, מחנות וטורניר ידידות. כאן רק המספרים והשמות, והכללים ב-src/world/prep.js.
// העלויות ביחידות של חסות שבועית של המועדון שלי, ולכן הן מתאימות לכל ליגה ולכל קופה.

export const PREP_NAMES = { friendly: 'משחק אימון', camp: 'מחנה אימונים', tournament: 'טורניר ידידות' }
export const YOUTH_SIDE = 'u18' // קבוצת הנוער שלי כיריבה במשחק אימון
export const MAX_GUESTS = 4 // שחקני עד 18 שמצטרפים לאירוע אחד

// מה משחק הכנה עושה לגוף. gain: חלק מהפער בכושר המשחק שנסגר במשחק מלא (רשמי: 0.35). loss: חלק מירידת הרעננות של משחק רשמי.
// risk: סיכון פציעה לשחקן במשחק מדומה (רשמי: 0.006). hurt: חלק השחקנים שיכולים להיפצע ממגע במשחק חי. drill: תוספת למדי התרגול.
export const GAME_KINDS = {
  friendly: { gain: 0.28, loss: 0.65, risk: 0.002, hurt: 1 / 3, drill: 1 },
  youth: { gain: 0.2, loss: 0.5, risk: 0.0015, hurt: 1 / 4, drill: 0.7 },
  tournament: { gain: 0.2, loss: 0.65, risk: 0.0015, hurt: 1 / 4, drill: 0.5 },
}

export const FRIENDLY_COST = { local: 0, strong: 0.3, euro: 1, youth: 0 }

// ---------- מחנות ----------

export const CAMP_LEVELS = [
  { id: 'local', name: 'מחנה מקומי', cost: 1, games: 0, sharpness: 6, weeks: 1, drain: 15, drill: 6, morale: 4, heal: 2, risk: 0.003, hint: 'בבריכה הביתית, בלי משחקים' },
  { id: 'abroad', name: 'מחנה בחו"ל', cost: 3, games: 1, sharpness: 9, weeks: 1.5, drain: 20, drill: 10, morale: 6, heal: 3, risk: 0.004, hint: 'כולל משחק אימון מול קבוצה מקומית טובה' },
  { id: 'elite', name: 'מחנה עלית', cost: 6, games: 2, sharpness: 12, weeks: 2, drain: 25, drill: 14, morale: 8, heal: 4, risk: 0.005, hint: 'כולל 2 משחקים מול צמרת אירופה' },
]
export const campLevel = (id) => CAMP_LEVELS.find((l) => l.id === id)
export const CAMP_FOCUSES = [
  { id: 'fitness', name: 'כושר ושחייה', hint: 'כושר משחק ויכולות פיזיות. הרעננות יורדת בסוף שבוע המחנה וחוזרת בשבוע שאחריו' },
  { id: 'tactics', name: 'טקטיקה ותרגול', hint: 'מקפיץ שני מדי תרגול לבחירתך' },
  { id: 'bonding', name: 'גיבוש ומורל', hint: 'מעלה מורל ומקצר פציעות' },
]
export const CAMP_DRILLS = 2
export const CAMP_HOSTS = ['hun', 'cro', 'esp']

// ---------- טורניר ----------

// days: כמה ימי כרטיסים. rest: רעננות שחוזרת לפני כל סיבוב. slots: מתי כל סיבוב.
export const FORMATS = [
  { id: 'final4', name: 'פיינל-פור', teams: 4, games: 2, days: 2, rest: [0, 10], slots: ['שבת', 'ראשון'], hint: 'חצי גמר, ואז גמר או מקום 3' },
  { id: 'group4', name: 'בית של 4', teams: 4, games: 3, days: 3, rest: [0, 10, 10], slots: ['שישי', 'שבת', 'ראשון'], hint: 'כולם מול כולם' },
  { id: 'group5', name: 'בית של 5', teams: 5, games: 4, days: 3, rest: [0, 10, 6, 10, 6], slots: ['שישי בערב', 'שבת בבוקר', 'שבת בערב', 'ראשון בבוקר', 'ראשון בערב'], hint: 'כולם מול כולם, 4 משחקים לכל קבוצה' },
]
export const formatOf = (id) => FORMATS.find((f) => f.id === id)
export const DAY_COST = 0.35 // ארגון, לכל יום
export const APPEARANCE = 0.45 // מענק הופעה, ביחידות של החסות השבועית של האורחת
export const PREMIUM_GAP = 12 // קבוצה שיוקרתית ממני ביותר מזה מבקשת יותר
export const PREMIUM = 1.5
export const REFUSE_GAP = 30 // ומעל זה היא לא באה
export const PLACE_MORALE = [6, 3] // לזוכה ולסגנית
