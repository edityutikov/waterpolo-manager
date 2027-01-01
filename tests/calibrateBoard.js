// כלי כיול ידני להנהלה, וגם המנוע של balanceBoard.test.js. דוגמאות:
// node tests/calibrateBoard.js isr-10 normal 42          4 עונות של מאמן סביר במצב "מאמן בלבד"
// node tests/calibrateBoard.js hun-5 greedy 3 owner      מבזבז הכול, במצב "מאמן ובעלים", להשוואה
// סגנונות: normal, good (הסגל שלי חזק יותר במים), weak (חלש יותר), loser (מפסיד הכול), greedy (מבקש ומבזבז הכול)
import { pathToFileURL } from 'node:url'
import { REQUESTS, YOUTH_AGE } from '../src/data/board.js'
import { TRACK_IDS } from '../src/data/facilities.js'
import { ROLE_IDS } from '../src/data/staff.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { awaitingCoach, makeRequest, negotiateCoach, requestBlock } from '../src/world/boardDeals.js'
import { isSeasonOver, isWindowOpen, weekOf } from '../src/world/calendar.js'
import { askingTerms, expiring, offerContract, talkBlock } from '../src/world/contracts.js'
import { isKnockout } from '../src/world/cups.js'
import { startUpgrade, upgradeReserve } from '../src/world/facilities.js'
import { setWageCap, spendable, wageCapRange } from '../src/world/finance.js'
import { isJobless } from '../src/world/manager.js'
import { quickSim } from '../src/world/quickSim.js'
import { clamp } from '../src/world/rng.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { autoSignSponsors } from '../src/world/sponsors.js'
import { squadOf, userFixture } from '../src/world/squads.js'
import { extendStaff, hireBlock, hireStaff, staffOf } from '../src/world/staff.js'
import { askingPrice, makeOffer, offerBlock, searchPlayers } from '../src/world/transfers.js'
import { graduates, releaseGraduates } from '../src/world/youth.js'
import { make } from './helpers.js'

const BOOST = { normal: 0, greedy: 0, good: 9, weak: -9, loser: -60 }

const shift = (squad, by) => (by ? squad.map((p) => ({ ...p, attrs: Object.fromEntries(Object.entries(p.attrs).map(([k, v]) => [k, clamp(v + by, 1, 99)])) })) : squad)

// מועד אחד, כשרק הרמה של הסגל שלי במים משתנה לפי הסגנון
export function step(career, by = 0) {
  const f = userFixture(career)
  const side = (id) => shift(squadOf(career, id), id === career.clubId ? by : 0)
  const seed = 5 + career.calendar.findIndex((e) => e.date === career.date)
  const result = f && quickSim(side(f.home), side(f.away), seed, { knockout: isKnockout(f), neutral: Boolean(f.neutral) })
  return gameReducer({ slot: 1, career }, { type: 'FINISH_DAY', date: career.date, result }).career
}

function renewals(c) {
  if (![10, 30].includes(weekOf(c))) return c
  for (const p of expiring(c)) {
    if (talkBlock(c, p)) continue
    const { years, salaryFor } = askingTerms(c, p)
    c = offerContract(c, p.id, salaryFor(years), years)
  }
  for (const [role, person] of Object.entries(staffOf(c))) if (person.years === 1) c = extendStaff(c, role)
  return c
}

// רכישות עד סוף התקציב, צוות יקר, וכל בקשה שאפשר לשלוח. stats אוסף את מה שאושר ואת המרווח שנשאר מעל הרזרבה
function spend(c, stats) {
  if (c.mode === 'manager') {
    for (const { id } of REQUESTS) {
      if (requestBlock(c, id)) continue
      const { max } = wageCapRange(c)
      const next = makeRequest(c, id, max)
      if (next === c) continue
      const { ok } = next.board.requests[id]
      stats.sent++
      if (ok) {
        stats.ok++
        const spare = next.clubs[next.clubId].budget - upgradeReserve(next)
        stats.spare = Math.min(stats.spare, id === 'convert' ? Infinity : spare)
      }
      c = next
    }
  } else {
    for (const id of TRACK_IDS) c = startUpgrade(c, id)
    if (weekOf(c) % 6 === 0) c = setWageCap(c, wageCapRange(c).max)
  }
  if (weekOf(c) % 4 === 0) {
    for (const role of ROLE_IDS) {
      const best = c.staffMarket.filter((x) => x.role === role && !hireBlock(c, x)).sort((a, b) => b.level - a.level)[0]
      if (best) c = hireStaff(c, best.id)
    }
  }
  if (!isWindowOpen(c)) return c
  for (let i = 0; i < 3; i++) {
    const p = searchPlayers(c, { onlyInterested: true }).filter((x) => !offerBlock(c, x) && askingPrice(c, x) <= spendable(c)).sort((a, b) => b.overall - a.overall)[0]
    if (!p) break
    c = makeOffer(c, p.id, askingPrice(c, p))
  }
  return c
}

export function boardSeasons(clubId, { style = 'normal', seed = 42, seasons = 4, mode = 'manager', by = BOOST[style] } = {}) {
  let c = make({ clubId, seed, mode })
  const rows = []
  for (let i = 0; i < seasons && !isJobless(c); i++) {
    if (mode === 'owner') c = autoSignSponsors(c)
    const start = c
    const young = squadOf(c, clubId).filter((p) => p.age <= YOUTH_AGE).length
    const stats = { sent: 0, ok: 0, spare: Infinity }
    let low = Infinity
    let lowTrust = 100
    let ultimatums = 0
    while (!isSeasonOver(c) && !isJobless(c)) {
      const before = c
      c = renewals(c)
      if (style === 'greedy') c = spend(c, stats)
      c = step(c, by)
      if (c.board?.ultimatum && !before.board.ultimatum) ultimatums++
      if (c.board?.talk) c = negotiateCoach(c, c.board.talk)
      low = Math.min(low, c.clubs[clubId].budget)
      lowTrust = Math.min(lowTrust, c.board?.trust ?? 100)
    }
    if (awaitingCoach(c)) c = negotiateCoach(c, c.board.talk)
    const end = c
    rows.push({ start, end, low, lowTrust, ultimatums, young, ...stats, fired: isJobless(c) ? c.manager.stints.at(-1).end : null })
    if (!isJobless(c)) c = startNextSeason(releaseGraduates(end, graduates(end).map((p) => p.id)))
  }
  return { rows, last: c }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [clubId, style = 'normal', seed = 42, mode = 'manager'] = process.argv.slice(2)
  const k = (v) => `${Math.round(v / 1000)}K`
  boardSeasons(clubId, { style, seed: Number(seed), mode }).rows.forEach((r, i) => {
    const { start, end } = r
    const b = end.board
    const h = isSeasonOver(end) ? end.history.at(-1) : null
    console.log([
      `${clubId} ${style} ${mode} #${seed} s${i + 1}`, `קופה ${k(start.clubs[clubId].budget)} שפל ${k(r.low)} סוף ${k(end.clubs[clubId].budget)}`, `העברות ${k(start.finance.transferBudget)} תקרה ${start.finance.wageCap}`,
      ...(b ? [`אמון ${start.board.trust}>${b.trust} (שפל ${r.lowTrust})`, `אולט ${r.ultimatums}`, `יעדים ${b.goals.map((g) => `${g.kind ?? g.comp}${g.place ?? g.stage ?? g.target ?? ''}:${g.done === null ? '?' : g.done ? 'v' : 'x'}`).join(' ')}`, `צעירים ${r.young}/${b.youthApps}`, `בקשות ${r.ok}/${r.sent} מרווח ${Number.isFinite(r.spare) ? k(r.spare) : '-'}`] : []),
      h ? `מקום ${h.position} (צפוי ${b?.expected ?? '-'}) ${h.playoff ?? ''} ${h.titles.join('+')}` : `אחרי ${end.manager.stints.at(-1).matches} משחקים`, `מוניטין ${end.manager.reputation}`, ...(r.fired ? [`סיום: ${r.fired.reason}`] : []),
    ].join(' | '))
  })
}
