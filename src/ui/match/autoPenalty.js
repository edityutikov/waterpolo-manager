// "תמיד אוטומטי" בבחירת הזורק בפנדל. נשמר על המכשיר, ולא בקריירה.
const KEY = 'wpm-auto-penalty'

export function isAutoPenalty() {
  try {
    return globalThis.localStorage?.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function saveAutoPenalty(on) {
  try {
    globalThis.localStorage?.setItem(KEY, on ? '1' : '0')
  } catch {
    // אין גישה לאחסון: הבחירה תקפה עד סוף המשחק
  }
}
