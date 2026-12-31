import { BUILD_WEEKS, FACILITY_COST, FACILITY_EFFECTS, MAX_FACILITY, RESERVE_WEEKS, START_PRESTIGE, TRACK_IDS, UPKEEP, trackName } from '../data/facilities.js'
import { pay, payroll } from './finance.js'
import { notify } from './inbox.js'
import { staffBill } from './staff.js'

// מתקנים: career.facilities = { training: { level, weeksLeft }, academy: { level, weeksLeft } }, רק למועדון שלי.
// weeksLeft 0 = לא בונים. למועדוני המחשב, ולאובייקט בלי השדה, הרמה נגזרת מהיוקרה.

const moneyText = (v) => `\u2066€${v.toLocaleString('en-US')}\u2069`

export const startLevel = (prestige, trackId) => 1 + START_PRESTIGE[trackId].filter((min) => prestige >= min).length

export const startFacilities = (club) =>
  Object.fromEntries(TRACK_IDS.map((id) => [id, { level: startLevel(club.prestige, id), weeksLeft: 0 }]))

export const facilityLevel = (career, trackId, clubId = career.clubId) =>
  (clubId === career.clubId ? career.facilities?.[trackId]?.level : undefined) ?? startLevel(career.clubs[clubId].prestige, trackId)

export const facilityEffect = (career, trackId, key, clubId) => FACILITY_EFFECTS[trackId][key][facilityLevel(career, trackId, clubId)]

export const upkeepOf = (career, trackId) => UPKEEP[facilityLevel(career, trackId)]
export const facilityBill = (career) => TRACK_IDS.reduce((s, id) => s + upkeepOf(career, id), 0)

// ---------- שדרוג. החישוב נפרד מהביצוע, כדי שאפשר יהיה להעביר את הבקשה דרך ההנהלה ----------

export function upgradePlan(career, trackId) {
  const from = facilityLevel(career, trackId)
  if (from >= MAX_FACILITY) return null
  const to = from + 1
  return { from, to, cost: FACILITY_COST[to], weeks: BUILD_WEEKS[to], upkeep: UPKEEP[to], more: UPKEEP[to] - UPKEEP[from] }
}

// ההוצאות הקבועות של כמה שבועות, שאחרי התשלום חייבות להישאר בקופה
export const upgradeReserve = (career) => RESERVE_WEEKS * (payroll(career) + staffBill(career) + facilityBill(career))

export function upgradeBlock(career, trackId) {
  const plan = upgradePlan(career, trackId)
  if (!plan) return 'המתקן כבר ברמה הגבוהה ביותר'
  const weeksLeft = career.facilities?.[trackId]?.weeksLeft ?? 0
  if (weeksLeft > 0) return `השדרוג כבר בבנייה. שבועות שנשארו: ${weeksLeft}`
  const reserve = upgradeReserve(career)
  const missing = plan.cost + reserve - career.clubs[career.clubId].budget
  if (missing <= 0) return null
  return `חסרים ${moneyText(missing)}: השדרוג עולה ${moneyText(plan.cost)}, ובקופה צריכים להישאר ${moneyText(reserve)} להוצאות קבועות`
}

export function startUpgrade(career, trackId) {
  if (!TRACK_IDS.includes(trackId) || upgradeBlock(career, trackId)) return career
  const { to, cost, weeks } = upgradePlan(career, trackId)
  const facilities = { ...startFacilities(career.clubs[career.clubId]), ...career.facilities }
  facilities[trackId] = { ...facilities[trackId], weeksLeft: weeks }
  return pay({ ...career, facilities }, career.clubId, 'facility', -cost, `${trackName(trackId)}, רמה ${to}`)
}

// עד שהבנייה נגמרת הרמה, ההשפעה והאחזקה נשארות כמו שהיו
export function buildWeeks(career, weeks = 1) {
  const building = TRACK_IDS.filter((id) => career.facilities?.[id]?.weeksLeft > 0)
  if (!building.length) return career
  return building.reduce((next, id) => {
    const { level, weeksLeft } = next.facilities[id]
    const done = weeksLeft <= weeks
    const track = done ? { level: level + 1, weeksLeft: 0 } : { level, weeksLeft: weeksLeft - weeks }
    const built = { ...next, facilities: { ...next.facilities, [id]: track } }
    if (!done) return built
    return notify(built, 'finance', `השדרוג הסתיים: ${trackName(id)} ברמה ${track.level}. האחזקה: ${moneyText(UPKEEP[track.level])} לשבוע.`)
  }, career)
}
