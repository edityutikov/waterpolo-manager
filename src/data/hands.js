// צד ימין וצד שמאל מנקודת המבט של התוקף
export const RIGHT_SIDE = new Set(['RW', 'RD'])
export const LEFT_SIDE = new Set(['LW', 'LD'])

// שמאלי בצד ימין: זווית פתוחה, שחרור מהיר ומסירה נוחה לסנטר
export const isLeftyRight = (hand, slot) => hand === 'left' && RIGHT_SIDE.has(slot)

// מקדם איכות הזריקה לפי היד והצד
export function handShot(hand, slot) {
  if (hand === 'left') return RIGHT_SIDE.has(slot) ? 1.06 : LEFT_SIDE.has(slot) ? 0.94 : 1
  return slot === 'RW' ? 0.96 : slot === 'RD' ? 0.98 : 1
}

export const HAND = {
  powerplay: 1.04, // תוספת לשמאלי בצד ימין ב-6 על 5
  release: 0.88, // משך ההחלטה עם הכדור
  block: 0.85, // סיכוי להיחסם
  centerPass: 0.012, // תוספת להצלחת המסירה לסנטר
}

// לבחירת הרכב: כחצי מההשפעה על הזריקה
export const handFit = (hand, slot) => (slot === 'GK' ? 1 : 1 + (handShot(hand, slot) - 1) / 2)
