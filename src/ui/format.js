const dayMonth = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const month = new Intl.DateTimeFormat('he-IL', { month: 'long', timeZone: 'UTC' })
const stamp = new Intl.DateTimeFormat('he-IL', { dateStyle: 'short', timeStyle: 'short' })

// תווי הבידוד (LRI/PDI) שומרים על סדר הסימן, המטבע והמספר בתוך טקסט עברי
export const formatMoney = (v, { plus = false } = {}) =>
  `\u2066${v < 0 ? '-' : plus && v > 0 ? '+' : ''}€${Math.abs(Math.round(v)).toLocaleString('en-US')}\u2069`
// שם שאולי כתוב באנגלית, לפני מספר או פסיק: בלי בידוד הסדר מתהפך
export const isolate = (text) => `\u2068${text}\u2069`
export const formatDay = (date) => dayMonth.format(new Date(date)) // תאריך ISO
export const formatShortDay = (date) => `${Number(date.slice(8))}.${Number(date.slice(5, 7))}`
export const formatMonth = (date) => month.format(new Date(date))
export const formatStamp = (ms) => stamp.format(ms)
export const formatClock = (seconds) => {
  const s = Math.ceil(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
// טווח מספרים, עם בידוד LTR כדי שלא יתהפך. מספר אחד כשהקצוות שווים.
export const formatRange = ([lo, hi]) => (lo === hi ? `${lo}` : `\u2066${lo}-${hi}\u2069`)
// מצב דוח הסקאוט: אותו ניסוח בכרטיס וברשימת המעקב
export function reportState(job, ready) {
  if (ready) return 'דוח מוכן'
  if (!job) return 'אין דוח'
  return job.weeksLeft === 1 ? 'בדרך, שבוע' : `בדרך, ${job.weeksLeft} שבועות`
}
export const average = (list) => (list.length ? list.reduce((s, v) => s + v, 0) / list.length : null)
export const staminaTone = (v) => (v > 60 ? 'bg-kelp' : v > 35 ? 'bg-buoy' : 'bg-rope')
