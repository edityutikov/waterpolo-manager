import { roundDate } from '../world/schedule.js'

const money = new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const dayMonth = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const stamp = new Intl.DateTimeFormat('he-IL', { dateStyle: 'short', timeStyle: 'short' })

export const formatMoney = (v) => money.format(v)
export const formatRoundDate = (round) => dayMonth.format(roundDate(round))
export const formatStamp = (ms) => stamp.format(ms)
export const formatClock = (seconds) => {
  const s = Math.ceil(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
export const average = (list) => (list.length ? list.reduce((s, v) => s + v, 0) / list.length : null)
export const staminaTone = (v) => (v > 60 ? 'bg-kelp' : v > 35 ? 'bg-buoy' : 'bg-rope')
