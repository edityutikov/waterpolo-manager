// כלי כיול ידני לספונסרים ולמתקנים, וגם המנוע של balanceEconomy.test.js. דוגמאות:
// node tests/calibrateEconomy.js isr-10 basic          4 עונות, רק חוזי ברירת מחדל
// node tests/calibrateEconomy.js ita-1 auto build      בחירה אוטומטית, ושדרוג מתקנים בכל פעם שאפשר
// node tests/calibrateEconomy.js hun-7 auto top 5      seed 5, מתקנים וצוות ברמה 5 (בדיקת אינפלציה)
import { pathToFileURL } from 'node:url'
import { ROLE_IDS, STAFF_SALARY } from '../src/data/staff.js'
import { TRACK_IDS } from '../src/data/facilities.js'
import { isSeasonOver, weekOf } from '../src/world/calendar.js'
import { askingTerms, expiring, offerContract, talkBlock } from '../src/world/contracts.js'
import { startUpgrade } from '../src/world/facilities.js'
import { totalsByType, weeklySponsor } from '../src/world/finance.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { autoSignSponsors, openOffers, signSponsor, vacantSlots } from '../src/world/sponsors.js'
import { extendStaff, staffOf } from '../src/world/staff.js'
import { graduates, releaseGraduates } from '../src/world/youth.js'
import { make, playDay } from './helpers.js'

export const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length
const isTop = (c) => TRACK_IDS.every((id) => c.facilities[id].level === 5)

const topClub = (c) => ({
  ...c,
  facilities: Object.fromEntries(TRACK_IDS.map((id) => [id, { level: 5, weeksLeft: 0 }])),
  staff: { ...c.staff, [c.clubId]: Object.fromEntries(ROLE_IDS.map((role) => [role, { id: `t-${role}`, role, name: `בדיקה ${role}`, age: 45, nationality: 'isr', level: 5, salary: STAFF_SALARY[5], years: 3 }])) },
})

function pickSponsors(c, how) {
  if (how === 'basic') return c
  if (how === 'auto') return autoSignSponsors(c)
  for (const slot of vacantSlots(c)) {
    const offers = openOffers(c, slot)
    c = signSponsor(c, (offers.find((o) => o.profile === how) ?? offers[0]).id)
  }
  return c
}

// מאמן סביר: ספונסרים לפי how, חידוש חוזים לפי הדרישה, הארכת צוות, ולפי הבקשה גם שדרוג מתקנים
function manage(c, how, build) {
  if (weekOf(c) === 0) c = pickSponsors(c, how)
  if (weekOf(c) === 10 || weekOf(c) === 30) {
    for (const p of expiring(c)) {
      if (talkBlock(c, p)) continue
      const { years, salaryFor } = askingTerms(c, p)
      c = offerContract(c, p.id, salaryFor(years), years)
    }
    for (const [role, person] of Object.entries(staffOf(c))) if (person.years === 1) c = extendStaff(c, role)
  }
  if (build) for (const id of TRACK_IDS) c = startUpgrade(c, id)
  return c
}

export function fourSeasons(clubId, { how = 'auto', build = false, top = false, seed = 42, seasons = 4 } = {}) {
  let c = make({ clubId, seed })
  return Array.from({ length: seasons }, () => {
    if (top && !isTop(c)) c = topClub(c)
    const start = c
    const scale = weeklySponsor(c.clubs[clubId]) * 38 // מה שהמערכת הקודמת הייתה משלמת
    let low = Infinity
    while (!isSeasonOver(c)) {
      c = playDay(manage(c, how, build))
      low = Math.min(low, c.clubs[clubId].budget)
    }
    const end = c
    c = startNextSeason(releaseGraduates(end, graduates(end).map((p) => p.id)))
    const totals = totalsByType(end.finance.ledger)
    const next = c
    const gains = (mine) => Object.values(start.players).filter((p) => p.age >= 16 && p.age <= 21 && next.players[p.id] && (!mine || (p.clubId === clubId && next.players[p.id].clubId === clubId))).map((p) => next.players[p.id].overall - p.overall)
    const young = [...start.youth.u16, ...start.youth.u18].map((p) => [...end.youth.u16, ...end.youth.u18].find((x) => x.id === p.id)?.overall - p.overall).filter(Number.isFinite)
    const singles = Object.values(start.players).filter((p) => p.clubId === clubId && next.players[p.id]).map((p) => Math.max(...Object.keys(p.attrs).map((k) => next.players[p.id].attrs[k] - p.attrs[k])))
    const level = (x) => mean(Object.values(x.players).map((p) => p.overall))
    return { start, end, next, totals, low, scale, income: ((totals.sponsor ?? 0) + (totals.kit ?? 0) + (totals.sponsorBonus ?? 0)) / scale, gains, young, single: Math.max(...singles), before: level(start), after: level(next), stars: Object.values(next.players).filter((p) => p.overall >= 85).length }
  })
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [clubId, how = 'auto', mode = '', seed = 42] = process.argv.slice(2)
  const k = (v) => Math.round((v ?? 0) / 1000)
  const years = fourSeasons(clubId, { how, build: mode === 'build', top: mode === 'top', seed: Number(seed) })
  years.forEach((y, i) => {
    const { totals: t, end, start } = y
    const cash = (c) => c.clubs[clubId].budget
    console.log([
      `${clubId} ${how} ${mode} s${i + 1}`, `W*38 ${k(y.scale)}`, `חסות ${k(t.sponsor)}+${k(t.kit)}+${k(t.sponsorBonus)} = ${y.income.toFixed(2)}`, `נטו ${k(cash(end) - cash(start))}`, `שפל ${k(y.low)}`, `סוף ${k(cash(end))}`,
      `מתקנים ${TRACK_IDS.map((id) => end.facilities[id].level).join('/')} ${k(t.facility)} אחזקה ${k(t.upkeep)}`, `מקום ${end.history.at(-1).position} ${end.history.at(-1).titles.join('+')}`,
      `ליגה ${y.after.toFixed(2)} (${(y.after - years[0].before).toFixed(2)})`, `85+ ${y.stars}`, `16-21: כולם ${mean(y.gains(false)).toFixed(2)} שלי ${mean(y.gains(true)).toFixed(2)} (${y.gains(true).length})`, `נוער ${mean(y.young).toFixed(2)}`, `תכונה ${y.single.toFixed(1)}`,
    ].join(' | '))
  })
}
