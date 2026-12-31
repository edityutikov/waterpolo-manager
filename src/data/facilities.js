// מתקני המועדון. בכל טבלה המקום הראשון (0) ריק, ואחריו רמות 1-5. רמה 3 ניטרלית: שם נמצא המועדון הממוצע בעולם,
// ולכן המתקנים מפרידים בין מועדונים ולא מעלים את הרמה של כולם.
export const TRACKS = [
  { id: 'training', name: 'מתקני אימון', hint: 'בריכה, חדר כושר ושיקום' },
  { id: 'academy', name: 'אקדמיית נוער', hint: 'עד 16 ועד 18' },
]
export const TRACK_IDS = TRACKS.map((t) => t.id)
export const trackName = (id) => TRACKS.find((t) => t.id === id).name
export const MAX_FACILITY = 5

export const FACILITY_COST = [0, 0, 50000, 150000, 400000, 900000]
export const BUILD_WEEKS = [0, 0, 8, 12, 16, 24]
export const UPKEEP = [0, 0, 150, 450, 1100, 2400] // לשבוע, לכל מסלול
export const FACILITY_EFFECTS = {
  training: {
    progress: [1, 0.96, 0.98, 1, 1.025, 1.05], // קצב האימון השבועי
    recovery: [1, 0.97, 0.985, 1, 1.02, 1.04], // חזרת הרעננות
  },
  academy: {
    intake: [0, -1.5, -0.75, 0, 1, 2], // נקודות פוטנציאל לדור החדש
    progress: [1, 0.92, 0.96, 1, 1.06, 1.12], // קצב ההתפתחות בנוער
  },
}
// היוקרה שממנה מתחילים ברמות 2, 3, 4 ו-5
export const START_PRESTIGE = { training: [56, 70, 83, 96], academy: [56, 70, 83, Infinity] }

export const SUMMER_WEEKS = 14 // הפגרה בין העונות, לעניין הבנייה
export const RESERVE_WEEKS = 4 // כמה שבועות של הוצאות קבועות חייבים להישאר בקופה
