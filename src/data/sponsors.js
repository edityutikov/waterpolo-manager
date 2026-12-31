// ספונסרים: שמות, פרופילים ומספרים. הכללים ב-src/world/sponsors.js.
// בסיס ובונוסים הם חלק מ-weeklySponsor (finance.js), מדד הגודל של המועדון, ולכן הם מתאימים לכל ליגה.

export const SLOTS = ['main', 'kit']
export const SLOT_NAMES = { main: 'ספונסר ראשי', kit: 'ספונסר משני' }

// base: חלק מהחסות השבועית. years: האורך שהחברה מעדיפה. floor: כמה מקומות מתחת לציפיות מותר לסיים.
// place: יעד המיקום ביחס לציפיות. bonuses: חלק מהחסות של עונה שלמה.
export const PROFILES = {
  solid: { name: 'סולידי', hint: 'בסיס גבוה ובטוח, בונוסים צנועים', base: 0.76, years: [2, 3], place: 0, floor: null, bonuses: { place: 0.02, playoff: 0.02, cup: 0.03, title: 0.05, euro: 0.03 } },
  ambitious: { name: 'הישגי', hint: 'בסיס נמוך יותר, בונוסים גדולים, וקיצוץ אם מסיימים מתחת לרף', base: 0.66, years: [2, 2], place: -1, floor: 2, bonuses: { place: 0.08, playoff: 0.06, cup: 0.1, title: 0.16, euro: 0.1 } },
  bridge: { name: 'גשר', hint: 'עונה אחת, בלי התחייבות ארוכה', base: 0.7, years: [1, 1], place: 0, floor: null, bonuses: { place: 0.03, playoff: 0.03, cup: 0.04, title: 0.07, euro: 0.04 } },
  basic: { name: 'ברירת מחדל', hint: 'הצעה צנועה לעונה אחת, תמיד זמינה', base: 0.68, years: [1, 1], place: 0, floor: null, bonuses: {} },
}
export const MAIN_OFFERS = ['solid', 'ambitious', 'bridge'] // ההצעה הרביעית היא סולידית או הישגית, מחברה אחרת
// תואר של מי שמצופה לזכות בו שווה פחות: לפי המיקום הצפוי, 1 ו-2. נמדד: בלי זה מועדון ענק מקבל כ-120% מהחסות הרגילה.
export const FAVOURITE = { keys: ['cup', 'title', 'euro'], share: { 1: 0.5, 2: 0.7 } }

// הספונסר המשני: בסיס קטן והטבה. perk: 'camp' הנחה על מחנה, 'euro' ו-'cup' בונוס לכל משחק, null = בסיס גבוה יותר
export const KIT_BASE = { plain: 0.2, perk: 0.17, basic: 0.17 }
export const CAMP_DISCOUNT = [0.1, 0.15]
export const PERK_GAME = { euro: 0.25, cup: 0.35 } // לכל משחק, ביחידות של החסות השבועית

export const BONUS_NAMES = { place: 'יעד מיקום', playoff: 'עלייה לפלייאוף', cup: 'זכייה בגביע', title: 'אליפות', euro: 'רבע גמר באירופה' }
export const BONUS_KEYS = Object.keys(BONUS_NAMES)

// רמת היעד במו"מ. places: כמה מקומות היעד והרף זזים
export const GOALS = [
  { id: 0, name: 'מתון', base: 0.94, bonus: 0.75, places: 1 },
  { id: 1, name: 'רגיל', base: 1, bonus: 1, places: 0 },
  { id: 2, name: 'שאפתני', base: 1.06, bonus: 1.25, places: -1 },
]

export const MAX_YEARS = 3
export const MAX_ROUNDS = 3
export const LIMIT = [1.04, 1.12] // התקרה הנסתרת של החברה, ביחס להצעה הראשונה
export const YEAR_COST = 0.03 // כל עונה רחוק מהאורך שהיא מעדיפה
export const COUNTER = 0.4 // כמה מהפער לתקרה היא סוגרת בכל סיבוב
// שחיקת הסבלנות לפי החריגה מהתקרה
export const PATIENCE_LOSS = [[0.05, 25], [0.15, 45], [Infinity, 70]]

export const CUT = 0.8 // הבסיס אחרי סיום מתחת לרף
export const BROKEN = 0.92 // ההצעות בעונה שאחרי

const LOCAL = ['אורנים השקעות', 'מגדלור ביטוח', 'גלבוע אנרגיה', 'שדות הצפון', 'תמר תקשורת', 'רותם נדל"ן', 'מפרץ לוגיסטיקה', 'ארז פיננסים', 'נחלים מזון', 'כוכב ים שיט', 'אלונית מערכות', 'סלעית בנייה']
const GLOBAL = ['Adriva Energy', 'Norvello Bank', 'Marelux', 'Danubia Telecom', 'Castellan Insurance', 'Heliora', 'Blue Meridian', 'Vastro Logistics', 'Aquilon Capital', 'Terranova Foods', 'Orbelis', 'Corvane Motors']
export const COMPANIES = { local: LOCAL, global: GLOBAL, kit: ['Aquaflex', 'Hydronix Sport', 'Swimora', 'דולפין ציוד ים', 'Torvane', 'גל-טק ספורט', 'Nautiq Wear', 'Pelagos Sport'] }
