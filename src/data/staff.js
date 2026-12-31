// הצוות המקצועי. בכל טבלה המקום הראשון (0) הוא "אין איש צוות בתפקיד", ואחריו רמות 1-5.
export const STAFF_ROLES = [
  { id: 'assistant', name: 'עוזר מאמן', hint: 'אימוני שחקני השדה, תרגול 6 על 5 ו-5 על 6, קור רוח והמלצות טקטיות חיות במשחק' },
  { id: 'keepers', name: 'מאמן שוערים', hint: 'קצב ההתפתחות של השוערים' },
  { id: 'physio', name: 'פיזיותרפיסט', hint: 'פחות פציעות, התאוששות מהירה והתרעות עומס' },
  { id: 'doctor', name: 'רופא קבוצה', hint: 'החלמה קצרה, פחות סיבוכים וצפי חזרה מדויק' },
  { id: 'youth', name: 'מאמן נוער', hint: 'התקדמות הנוער, איכות הדור הבא ודוחות' },
  { id: 'fitness', name: 'מאמן כושר ושחייה', hint: 'מהירות, סיבולת וכוח, פחות עייפות במים ורצפה גבוהה יותר לכושר המשחק' },
  { id: 'analyst', name: 'אנליסט / סקאוט', hint: 'תובנות על היריבה, שליחת סקאוט לשחקנים, והערכת פוטנציאל, מחיר ושכר' },
]
export const ROLE_IDS = STAFF_ROLES.map((r) => r.id)
export const roleName = (id) => STAFF_ROLES.find((r) => r.id === id).name
export const MAX_LEVEL = 5
export const MAX_CONTRACT = 3 // עונות

const CAMP = [0.85, 1.05, 1.1, 1.15, 1.2, 1.25] // תפוקת מחנה אימונים
export const EFFECTS = {
  assistant: {
    progress: [0.9, 1.04, 1.08, 1.12, 1.16, 1.2], // אימוני שדה ותרגול קבוצתי
    composure: [0, 0.4, 0.8, 1.2, 1.6, 2], // נקודות קור רוח במשחק החי
    camp: CAMP, // תרגול ומורל
  },
  keepers: { progress: [0.5, 1, 1.15, 1.3, 1.5, 1.7] },
  physio: {
    risk: [1.2, 0.92, 0.84, 0.76, 0.68, 0.6],
    recovery: [0.9, 1.02, 1.04, 1.06, 1.08, 1.1],
    healing: [1, 0.98, 0.96, 0.94, 0.92, 0.9],
    camp: CAMP, // ימי פציעה שמתקצרים
    campDrain: [1.1, 0.95, 0.9, 0.85, 0.8, 0.75], // ירידת הרעננות במחנה כושר
  },
  doctor: {
    healing: [1.25, 0.95, 0.88, 0.8, 0.72, 0.65],
    setback: [0.15, 0.08, 0.06, 0.04, 0.02, 0.01], // עיכוב ביום החזרה
    aggravate: [0.35, 0.3, 0.25, 0.2, 0.15, 0.1], // החמרה אצל מי ששיחק בספק
    error: [0.4, 0.3, 0.2, 0.12, 0.06, 0], // אי דיוק בצפי החזרה
  },
  youth: {
    progress: [0.6, 1, 1.1, 1.2, 1.35, 1.5],
    intake: [-4, -1, 0.5, 2, 3.5, 5], // נקודות פוטנציאל לדור החדש
  },
  fitness: {
    progress: [0.9, 1.04, 1.08, 1.12, 1.16, 1.2], // מהירות, סיבולת וכוח
    drain: [1, 0.99, 0.98, 0.97, 0.96, 0.95],
    camp: CAMP, // כושר משחק ויכולות פיזיות
  },
  analyst: {
    insights: [0, 2, 3, 4, 4, 4],
    price: [null, 0.2, 0.15, 0.1, 0.06, 0.03], // אי דיוק בהערכת הדרישה של המוכרת
    // סקאוטינג (scoutReports.js)
    slots: [0, 1, 2, 3, 3, 4], // בדיקות במקביל
    weeks: [null, 2, 2, 2, 2, 1], // שבועות לדוח
    potential: [10, 7, 5, 3.5, 2, 1], // אי דיוק בטווח הפוטנציאל, בנקודות
    wage: [null, 0.25, 0.2, 0.15, 0.1, 0.05], // אי דיוק בהערכת דרישת השכר
  },
}
// אי דיוק בהערכת הפוטנציאל של הנוער, בנקודות. לפי הטוב מבין מאמן הנוער והאנליסט.
export const POTENTIAL_ERROR = [10, 7, 5, 3.5, 2, 0.5]

export const STAFF_SALARY = [0, 95, 190, 380, 710, 1180] // לשבוע, 38 שבועות בעונה
const MIN_PRESTIGE = [0, 0, 0, 58, 72, 86]

export const prestigeFor = (level) => MIN_PRESTIGE[level]
// הרמה הגבוהה ביותר שמוכנה לחתום במועדון ביוקרה נתונה
export const topLevel = (prestige) => MIN_PRESTIGE.findLastIndex((min) => prestige >= min)

// כמה אנשי צוות ובאילו רמות יש למועדון בייצור העולם
export function startingStaff(prestige) {
  if (prestige >= 80) return { count: [5, 7], levels: [3, 5] }
  if (prestige >= 65) return { count: [3, 5], levels: [2, 3] }
  return { count: [1, 3], levels: [1, 2] }
}

// עלות שבועית של צוות טיפוסי. החסויות מכסות אותה, ומה שמעבר לה יורד מהקופה.
const TYPICAL = [[45, 235], [62, 330], [72, 1140], [80, 2600], [88, 4500], [99, 4970]]
export function typicalStaffCost(prestige) {
  const i = TYPICAL.findIndex(([p]) => p >= prestige)
  if (i === 0) return TYPICAL[0][1]
  if (i < 0) return TYPICAL.at(-1)[1]
  const [[p0, c0], [p1, c1]] = [TYPICAL[i - 1], TYPICAL[i]]
  return c0 + ((c1 - c0) * (prestige - p0)) / (p1 - p0)
}
