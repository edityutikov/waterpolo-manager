// פרסי סוף העונה. לשחקן נשמר p.awards = [{ type, year }], ולארכיון של הליגה שלי history[].awards.
export const AWARD_NAMES = {
  mvp: 'שחקן העונה',
  keeper: 'שוער העונה',
  rookie: 'תגלית העונה',
  scorer: 'מלך השערים',
  euro: 'מצטיין ליגת האלופות',
}
export const AWARD_TYPES = Object.keys(AWARD_NAMES)

// מה הזוכה מקבל בעונה שאחרי הפרס. מי שזכה בכמה פרסים מקבל רק את הגדול מביניהם.
const BIG = { value: 1.1, morale: 8 }
const SMALL = { value: 1.06, morale: 5 }
const BOOST = { mvp: BIG, euro: BIG, keeper: SMALL, rookie: SMALL, scorer: SMALL }
const NO_BOOST = { value: 1, morale: 0 }

// year = העונה שבה חולקו הפרסים. השווי נבנה מחדש מהדירוג בכל עונה, ולכן התוספת נעלמת לבד אחרי עונה אחת ולא מצטברת.
export const boostOf = (p, year) =>
  (p.awards ?? []).filter((a) => a.year === year).reduce((best, { type }) => (BOOST[type].value > best.value ? BOOST[type] : best), NO_BOOST)
