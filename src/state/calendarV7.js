import { LEAGUE_WEEKS, WEEK_SHARE, addDays, bosmanDate, buildCalendar, endDate, sortEvents } from '../world/calendar.js'

// הלוח של שמירות מגרסה 2 עד 7, קפוא: 18 סופי שבוע ו-10 מועדי אמצע שבוע, ומיקום לפי אינדקס (day).
// כאן הוא מומר ללוח התאריכים של גרסה 8, והסכומים השבועיים מומרים לעונה של 38 שבועות.

const MIDWEEK = {
  1: ['euro', 0], 3: ['cup', 0], 4: ['euro', 1], 6: ['cup', 1], 8: ['euro', 2],
  10: ['euro', 3], 12: ['cup', 2], 14: ['euro', 4], 15: ['euro', 5], 16: ['cup', 3],
}
export const OLD_CALENDAR = Array.from({ length: LEAGUE_WEEKS }, (_, week) => [
  { type: 'league', stage: week, week, offset: week * 7 },
  ...(MIDWEEK[week] ? [{ type: MIDWEEK[week][0], stage: MIDWEEK[week][1], week, offset: week * 7 + 4 }] : []),
]).flat()
export const OLD_DAYS = OLD_CALENDAR.length
const OLD_BOSMAN_WEEK = 8

// התאריך שהוצג במקור. משמש רק להודעות מעונות קודמות.
function oldDate(year, day) {
  const start = new Date(Date.UTC(year, 9, 8))
  return addDays(start.toISOString().slice(0, 10), ((6 - start.getUTCDay() + 7) % 7) + OLD_CALENDAR[Math.min(day, OLD_DAYS - 1)].offset)
}

const key = (e) => `${e.type}-${e.stage}`

// הלוח של העונה הנוכחית אחרי ההמרה. כל מה ששוחק מקבל תאריך לפני המיקום, וכל מה שלא: אחריו.
// בלוח החדש הגביע ואירופה נמצאים במקומות אחרים. מועד שעבר ולא שוחק נדחה ליום רביעי הפנוי הקרוב בשבוע של ליגה,
// ומועד ששוחק מוקדם יותר מהחדש נשאר צמוד לסוף השבוע שאחריו שוחק.
function rebuild(year, day) {
  const calendar = buildCalendar(year)
  if (day === 0 || day === OLD_DAYS) return { calendar, date: day ? endDate(calendar) : calendar[0].date }
  const standard = Object.fromEntries(calendar.map((e) => [key(e), e]))
  const league = calendar.filter((e) => e.type === 'league')
  const played = OLD_CALENDAR.slice(0, day)
  const lastRound = league[played.filter((e) => e.type === 'league').length - 1]
  const moved = {}
  for (const e of played) if (standard[key(e)].date > lastRound.date) moved[key(e)] = { ...standard[key(e)], date: addDays(league[e.week].date, 1), week: league[e.week].week }
  const passed = Object.values(moved).reduce((last, e) => (e.date > last ? e.date : last), lastRound.date)

  const last = {} // המועד האחרון שנקבע בכל מפעל, כדי שהשלבים יישארו לפי הסדר
  for (const e of OLD_CALENDAR.slice(day)) {
    if (e.type === 'league') continue
    const after = last[e.type] ?? passed
    let next = standard[key(e)]
    if (next.date <= after) {
      const taken = new Set(Object.values(moved).map((x) => x.date))
      const free = league.map((x) => ({ week: x.week, date: addDays(x.date, -3) })).find((x) => x.date > after && !taken.has(x.date))
      next = { ...next, ...free }
      moved[key(e)] = next
    }
    last[e.type] = next.date
  }
  const placed = calendar.map((e) => moved[key(e)] ?? e)
  // שבוע שהתרוקן כי המועד היחיד שלו זז נשאר בלוח כשבוע פנוי, כי גם בו משלמים משכורות ומתאמנים
  const start = calendar[0].date
  const frees = placed.filter((e) => e.type === 'free').length
  const empty = [...new Set(calendar.map((e) => e.week))].filter((week) => !placed.some((e) => e.week === week))
  const events = sortEvents([...placed, ...empty.map((week, i) => ({ date: addDays(start, week * 7), week, type: 'free', stage: frees + i }))])
  return { calendar: events, date: events.find((e) => e.date > passed).date }
}

const round10 = (v) => (v > 0 ? Math.max(10, Math.round((v * WEEK_SHARE) / 10) * 10) : v)
const scalePay = (map) => Object.fromEntries(Object.entries(map).map(([id, p]) => [id, { ...p, salary: round10(p.salary) }]))
const scaleList = (list) => list.map((p) => ({ ...p, salary: round10(p.salary) }))

const REPLY_DAYS = 21 // הצעות ופניות פתוחות: שלושה שבועות לענות מרגע ההמרה

function convertMarket(market, day, date, calendar) {
  if (!market) return market
  const later = (closed) => (closed > day ? addDays(date, (closed - day) * 5) : date)
  const talks = (map) => Object.fromEntries(Object.entries(map).map(([id, t]) => [id, t.closedUntil === undefined ? t : { ...t, closedUntil: later(t.closedUntil) }]))
  const next = { ...market }
  if (market.offers) next.offers = market.offers.map((o) => ({ ...o, expires: addDays(date, REPLY_DAYS) }))
  if (market.talks) next.talks = talks(market.talks)
  if (market.pending) next.pending = market.pending.map((d) => (d.salary === undefined ? d : { ...d, salary: round10(d.salary) }))
  if (market.contracts) next.contracts = Object.fromEntries(Object.entries(talks(market.contracts)).map(([id, t]) => [id, { ...t, lastOffer: round10(t.lastOffer), ask: Math.max(1, Math.round(t.ask * WEEK_SHARE)) }]))
  if (market.approaches) next.approaches = market.approaches.map(({ playerId, clubId }) => ({ playerId, clubId, until: addDays(date, REPLY_DAYS) }))
  if (market.approachFrom !== undefined) {
    const week = OLD_CALENDAR[Math.min(day, OLD_DAYS - 1)].week
    next.approachFrom = market.approachFrom > Math.max(OLD_BOSMAN_WEEK, week) ? addDays(date, (market.approachFrom - week) * 14) : bosmanDate(calendar)
  }
  return next
}

// שמירה מכל גרסה קודמת, עם תאריכים במקום day ועם סכומים שבועיים חדשים. כל השאר נשאר כמו שהיה.
export function toDates(old) {
  const { day, ...rest } = old
  if (!Number.isInteger(day) || day < 0 || day > OLD_DAYS) throw new Error('מועד לא חוקי')
  const { calendar, date } = rebuild(old.year, day)
  const dates = OLD_CALENDAR.map((e) => calendar.find((x) => key(x) === key(e)).date)
  const convert = ({ day: d, ...x }, of) => {
    if (!Number.isInteger(d)) throw new Error('מועד לא חוקי')
    return { ...x, date: of(d) }
  }
  const matchDate = (d) => dates[d] ?? endDate(calendar)
  // הגביע ואירופה עברו מקום בלוח, ולכן יומן והודעות מקבלים את התאריך המאוחר ביותר עד אותו מועד: הסדר ביניהם נשמר
  const noteDate = (d) => (d < OLD_DAYS ? dates.slice(0, d + 1).reduce((a, b) => (a > b ? a : b)) : endDate(calendar))
  const next = {
    ...rest,
    calendar,
    date,
    players: scalePay(old.players),
    fixtures: old.fixtures.map((f) => convert(f, matchDate)),
    finance: { ...old.finance, wageCap: Math.floor((old.finance.wageCap * WEEK_SHARE) / 10) * 10, ledger: old.finance.ledger.map((e) => convert(e, noteDate)) },
    inbox: old.inbox.map(({ year, day: d, ...m }) => ({ ...m, date: year === old.year ? noteDate(d) : oldDate(year, d) })),
    market: convertMarket(old.market, day, date, calendar),
  }
  if (old.youth) next.youth = { ...old.youth, ...Object.fromEntries(['u18', 'u16', 'candidates'].filter((k) => old.youth[k]).map((k) => [k, scaleList(old.youth[k])])) }
  if (old.staff) next.staff = Object.fromEntries(Object.entries(old.staff).map(([id, team]) => [id, scalePay(team)]))
  if (old.staffMarket) next.staffMarket = scaleList(old.staffMarket)
  return next
}

