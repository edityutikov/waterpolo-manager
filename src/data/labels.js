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
  { id: 'counter', name: 'מתפרצות', hint: 'שוחים קדימה מיד, מעייף' },
  { id: 'drive', name: 'תנועה וחיתוכים', hint: 'שובר אישית לוחצת וסוחט הרחקות מחוץ לסנטר, מעייף מאוד' },
  { id: 'wide', name: 'אגפים ובידוד', hint: 'כנפיים ושמאלי בצד ימין. טוב מול הגנה שסוגרת את האמצע' },
  { id: 'patient', name: 'התקפה סבלנית', hint: 'מנצלים את השעון: פחות חטיפות, מתפרצות ועייפות, ופחות זריקות' },
]

export const DEFENSE_TACTICS = [
  { id: 'press', name: 'אישית לוחצת', hint: 'יותר חטיפות, יותר הרחקות ועייפות' },
  { id: 'zone', name: 'אזורית M', hint: 'סוגרת את הסנטר, פותחת זריקות מרחוק' },
  { id: 'double', name: 'שמירה כפולה על הסנטר', hint: 'מנטרלת סנטר חזק, משאירה את החוד פנוי' },
  { id: 'retreat', name: 'חזרה מהירה', hint: 'עוצרת מתפרצות, פחות לחץ על הכדור' },
  { id: 'wings', name: 'אזורית מהקיצונים', hint: 'שומרי הכנפיים עוזרים על הסנטר, והקשת לחוצה' },
  { id: 'side', name: 'אזורית מצד אחד', hint: 'עוזרים על הסנטר מאגף אחד, ובשני שומרים צמוד' },
  { id: 'spot', name: 'אזורית מעמדה', hint: 'עוזבים שחקן אחד בקשת, ולוחצים את ארבעת האחרים' },
]

export const SIDE_LABELS = { right: 'צד ימין', left: 'צד שמאל' }
// עמדות הקשת. ה"מרכז" הוא מגן הסנטר של היריבה, שעומד בראש הקשת.
export const SPOT_LABELS = { LW: 'כנף שמאל', LD: 'מרכז שמאל', CB: 'מרכז', RD: 'מרכז ימין', RW: 'כנף ימין' }

export const INTENSITIES = [
  { id: 'calm', name: 'רגוע', hint: 'שומר על רעננות, מעט הרחקות' },
  { id: 'balanced', name: 'מאוזן', hint: 'ברירת המחדל' },
  { id: 'aggressive', name: 'אגרסיבי', hint: 'יותר חטיפות, סיכון גבוה להרחקות' },
]

// מערכים ביתרון ובחיסרון מספרי. short: לכפתור בפאנל הצר.
export const MAN_UP = [
  { id: '4-2', name: '4-2', hint: 'ארבעה על 2 מ׳ ושניים בקשת: סיום מקרוב. חזק מול לחץ' },
  { id: '3-3', name: '3-3', hint: 'שלושה על 2 מ׳ ושלושה בקשת: זריקות מבחוץ. חזק מול אזורית' },
]
export const MAN_DOWN = [
  { id: 'zone', name: 'אזורית', hint: 'קומפקטי סביב הקורות: יותר חסימות. חזק מול 4-2' },
  { id: 'press', name: 'לחץ', hint: 'יוצאים לקשת: יותר חטיפות, ומעט יותר עייפות. חזק מול 3-3' },
]

export const SET_PLAYS = [
  { id: 'center', name: 'תרגיל לסנטר', hint: 'בהתקפה הבאה: מסירה בטוחה יותר לסנטר' },
  { id: 'outside', name: 'זריקה מרחוק', hint: 'בהתקפה הבאה: זריקה חזקה יותר מחוץ ל-6 מ׳' },
  { id: 'powerplay', name: 'דגש 6 על 5', hint: 'ביתרון המספרי הבא: סיום טוב יותר' },
]

export const TRAINING_FOCUSES = [
  { id: 'shooting', name: 'זריקות', hint: 'עוצמה ודיוק. לשוערים: רפלקסים ו-1 על 1' },
  { id: 'swimming', name: 'שחייה', hint: 'מהירות וסיבולת. לשוערים: עלייה במים' },
  { id: 'strength', name: 'כושר וכוח', hint: 'כוח וסיבולת. לשוערים: עלייה במים' },
  { id: 'center', name: 'סנטר (משחק 2 מטר)', hint: 'סנטרים ומגיניהם: כוח, דיוק ושמירה. השאר: מסירות עומק. ומעלה את התרגול במשחק הסנטר, בהתקפה ובהגנה' },
  { id: 'attack', name: 'התקפה', hint: 'מסירה וטכניקה, ומעלה את התרגול ב-6 על 6: פחות איבודים ומצבים טובים יותר' },
  { id: 'defense', name: 'הגנה', hint: 'שמירה וחסימה, ומעלה את התרגול ההגנתי: קווי מסירה, עזרה וחסימות' },
  { id: 'powerplay', name: 'אחד יותר (6 על 5)', hint: 'מסירה וזריקה, ומעלה את התרגול ביתרון מספרי' },
  { id: 'mandown', name: 'אחד פחות (5 על 6)', hint: 'חסימה ושמירה, ומעלה את התרגול בחיסרון מספרי' },
  { id: 'zonal', name: 'הגנה אזורית', hint: 'חסימה, מסירה וזריקה מרחוק, ומעלה את התרגול בהגנה אזורית ומולה' },
  { id: 'tactics', name: 'טקטיקה', hint: 'קור רוח ומסירה, וכל הקבוצה מסיימת טוב יותר' },
]

export const LEDGER_LABELS = {
  sponsor: 'ספונסר ראשי',
  kit: 'ספונסר משני',
  sponsorBonus: 'בונוסי ספונסרים',
  gate: 'משחקי בית',
  prize: 'מענקים',
  sell: 'מכירת שחקנים',
  wages: 'משכורות שחקנים',
  staff: 'שכר צוות',
  upkeep: 'אחזקת מתקנים',
  facility: 'שדרוג מתקנים',
  severance: 'פיצויי פיטורים',
  buy: 'רכישת שחקנים',
  loan: 'דמי השאלה',
  bonus: 'מענקי חתימה',
  release: 'פיצויי התרת חוזה',
  friendly: 'משחקי אימון',
  camp: 'מחנות אימונים',
  tournament: 'טורנירי ידידות',
}
