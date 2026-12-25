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
  swim: 'שחייה',
  shoot: 'זריקה',
  def: 'הגנה',
  pass: 'מסירה וראיית משחק',
  str: 'כוח ומיקום',
}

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
  { id: 'outside', name: 'זריקה מרחוק', hint: 'בהתקפה הבאה: זריקה חזקה יותר מחוץ ל-5 מ׳' },
  { id: 'powerplay', name: 'דגש 6 על 5', hint: 'ביתרון המספרי הבא: סיום טוב יותר' },
]

export const DEFAULT_TACTICS = { attack: 'normal', defense: 'press', intensity: 'balanced' }
