export const POSITION_LABELS = {
  GK: 'שוער',
  CF: 'סנטר',
  CB: 'מגן סנטר',
  LW: 'כנף שמאל',
  RW: 'כנף ימין',
  LD: 'מרכז שמאל',
  RD: 'מרכז ימין',
}

export const ATTR_LABELS = {
  speed: 'מהירות שחייה',
  endurance: 'סיבולת',
  strength: 'כוח פיזי',
  power: 'עוצמת זריקה',
  technique: 'דיוק וטכניקה',
  passing: 'מסירה וראיית משחק',
  marking: 'שמירה וחטיפה',
  blocking: 'מיקום וחסימה',
  composure: 'קור רוח ומשמעת',
  reflexes: 'רפלקסים',
  angles: 'מיקום וזוויות',
  reach: 'עלייה במים',
  oneOnOne: 'עצירת 1 על 1 ופנדלים',
  outlet: 'הוצאת מתפרצת',
}

const FIELD_GROUPS = [
  { title: 'פיזי', keys: ['speed', 'endurance', 'strength'] },
  { title: 'התקפה', keys: ['power', 'technique', 'passing'] },
  { title: 'הגנה ומנטלי', keys: ['marking', 'blocking', 'composure'] },
]
const KEEPER_GROUPS = [{ title: 'שוער', keys: ['reflexes', 'angles', 'reach', 'oneOnOne', 'outlet', 'composure'] }]
export const attrGroups = (position) => (position === 'GK' ? KEEPER_GROUPS : FIELD_GROUPS)
export const attrLabel = (key, position) => (key === 'composure' && position === 'GK' ? 'קור רוח' : ATTR_LABELS[key])

export const HAND_LABELS = { right: 'ימין', left: 'שמאל' }

export const ATTACK_TACTICS = [
  { id: 'normal', name: 'רגיל', hint: 'משחק מאוזן, זריקה כשיש מצב' },
  { id: 'center', name: 'מסירות לסנטר', hint: 'יותר הרחקות ליריב, יותר חטיפות בדרך' },
  { id: 'outside', name: 'זריקות מרחוק', hint: 'טוב מול הגנה אזורית' },
  { id: 'counter', name: 'מתפרצות', hint: 'שוחים קדימה מיד, שורף כושר' },
]

export const DEFENSE_TACTICS = [
  { id: 'press', name: 'אישית לוחצת', hint: 'יותר חטיפות, יותר הרחקות ועייפות' },
  { id: 'zone', name: 'אזורית M', hint: 'סוגרת את הסנטר, פותחת זריקות מרחוק' },
  { id: 'double', name: 'שמירה כפולה על הסנטר', hint: 'מנטרלת סנטר חזק, משאירה את החוד פנוי' },
  { id: 'retreat', name: 'חזרה מהירה', hint: 'עוצרת מתפרצות, פחות לחץ על הכדור' },
]

export const INTENSITIES = [
  { id: 'calm', name: 'רגוע', hint: 'שומר כושר, מעט הרחקות' },
  { id: 'balanced', name: 'מאוזן', hint: 'ברירת המחדל' },
  { id: 'aggressive', name: 'אגרסיבי', hint: 'יותר חטיפות, סיכון גבוה להרחקות' },
]

export const SET_PLAYS = [
  { id: 'center', name: 'תרגיל לסנטר', hint: 'בהתקפה הבאה: מסירה בטוחה יותר לסנטר' },
  { id: 'outside', name: 'זריקה מרחוק', hint: 'בהתקפה הבאה: זריקה חזקה יותר מחוץ ל-6 מ׳' },
  { id: 'powerplay', name: 'דגש 6 על 5', hint: 'ביתרון המספרי הבא: סיום טוב יותר' },
]

export const DEFAULT_TACTICS = { attack: 'normal', defense: 'press', intensity: 'balanced' }

export const TRAINING_FOCUSES = [
  { id: 'shooting', name: 'זריקות', hint: 'עוצמה ודיוק. לשוערים: רפלקסים ו-1 על 1' },
  { id: 'swimming', name: 'שחייה', hint: 'מהירות וסיבולת. לשוערים: עלייה במים' },
  { id: 'strength', name: 'כושר וכוח', hint: 'כוח וסיבולת. לשוערים: עלייה במים' },
  { id: 'attack', name: 'התקפה', hint: 'מסירה וטכניקה. לשוערים: הוצאת מתפרצת' },
  { id: 'defense', name: 'הגנה', hint: 'שמירה וחסימה. לשוערים: מיקום וזוויות' },
  { id: 'powerplay', name: 'אחד יותר (6 על 5)', hint: 'מסירה וזריקה, ומעלה את התרגול ביתרון מספרי' },
  { id: 'mandown', name: 'אחד פחות (5 על 6)', hint: 'חסימה ושמירה, ומעלה את התרגול בחיסרון מספרי' },
  { id: 'tactics', name: 'טקטיקה', hint: 'קור רוח ומסירה, וכל הקבוצה מסיימת טוב יותר' },
]

export const LEDGER_LABELS = {
  sponsor: 'חסויות',
  gate: 'משחקי בית',
  prize: 'מענקים',
  sell: 'מכירת שחקנים',
  wages: 'משכורות שחקנים',
  staff: 'שכר צוות',
  severance: 'פיצויי פיטורים',
  buy: 'רכישת שחקנים',
}
