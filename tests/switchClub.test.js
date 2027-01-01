// מעבר מועדון: באמצע העונה, בפלייאוף ובפגרה. שימור שחקנים, השאלות, ארכיון, תקציבים, יעדים ותארים
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { START_TRUST } from '../src/data/board.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { boardBudgets, goalViews } from '../src/world/board.js'
import { isSeasonOver, isWindowOpen, weekOf } from '../src/world/calendar.js'
import { CUP_FINAL, winnerOf } from '../src/world/cups.js'
import { isLegalLineup, lineupIds } from '../src/world/lineup.js'
import { loanInBlock, loanOfferBlock, loanOutBlock, answerLoan, requestLoan } from '../src/world/loans.js'
import { playoffRun } from '../src/world/playoffs.js'
import { bookCamp } from '../src/world/prep.js'
import { recordsOf } from '../src/world/records.js'
import { foreignCap, foreignCount, leaveBlock, loanedIn, loanedOut, rosterOf, squadOf } from '../src/world/squads.js'
import { previewJob, switchClub } from '../src/world/switchClub.js'
import { askingPrice, makeOffer } from '../src/world/transfers.js'
import { graduates } from '../src/world/youth.js'
import { at, make, mine, playDay, playSeason, playUntil, rich, target, valid } from './helpers.js'

const TERMS = { years: 2, goal: 1, bonus: 10 }
const freeze = (o) => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) Object.values(Object.freeze(o)).forEach(freeze)
  return o
}
const frozen = (c) => freeze(structuredClone(c))
const num = (id) => Number(id.slice(1))

// אין NaN או Infinity בשום מקום בקריירה
function finite(value, path = 'career') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), path)
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) finite(v, `${path}.${k}`)
}

// כל מי שהיה נשאר בדיוק כמו שהיה. מצטרפים רק בוגרי נוער חתומים וצעירים חדשים להשלמה.
function conserved(before, after) {
  const signed = new Set([...before.youth.u18, ...before.youth.u16].filter((p) => p.contract > 0).map((p) => p.id))
  for (const [id, p] of Object.entries(before.players)) assert.deepEqual(after.players[id], p, id)
  for (const id of Object.keys(after.players)) {
    if (before.players[id]) continue
    assert.ok(signed.has(id) || (/^n\d+$/.test(id) && num(id) >= before.nextId), id)
    assert.equal(after.players[id].clubId, before.clubId)
  }
  assert.deepEqual(after.freeAgents, before.freeAgents)
  const youth = [...after.youth.u18, ...after.youth.u16]
  assert.ok(youth.every((p) => p.clubId === after.clubId && /^y\d+$/.test(p.id) && num(p.id) >= before.nextId))
  const ids = [...Object.keys(after.players), ...Object.keys(after.freeAgents), ...youth.map((p) => p.id)]
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(Object.values(after.players).every((p) => after.clubs[p.clubId] && (!p.loan || after.clubs[p.loan.from])))
}

// מעבר שלם: טהור, דטרמיניסטי ותקין
function move(before, clubId, terms = TERMS) {
  const input = frozen(before)
  const after = switchClub(input, clubId, terms)
  assert.deepEqual(input, before)
  assert.deepEqual(switchClub(input, clubId, terms), after)
  valid(after)
  finite(after)
  conserved(before, after)

  const old = before.clubId
  const club = after.clubs[clubId]
  assert.equal(after.clubId, clubId)
  assert.equal(lineupIds(after.lineup).length, 15)
  assert.ok(isLegalLineup(after.lineup, rosterOf(after)))
  assert.ok(foreignCount(squadOf(after, clubId), club) <= foreignCap(club))
  assert.ok(squadOf(after, old).length >= 17)
  assert.equal(after.players[after.captains[old]].clubId, old)
  assert.ok(!after.players[after.captains[old]].loan)

  const stint = after.manager.stints.at(-1)
  const closed = after.manager.stints.at(-2)
  assert.deepEqual([closed.clubId, closed.end.reason, closed.end.cost, closed.end.date], [old, 'moved', 0, before.date])
  assert.equal(after.manager.reputation, before.manager.reputation)
  assert.deepEqual([stint.clubId, stint.since, stint.end, stint.matches], [clubId, before.date, null, 0])
  assert.equal(stint.from, isSeasonOver(before) ? before.year + 1 : before.year)

  assert.equal(after.board.trust, START_TRUST)
  assert.equal(after.board.ultimatum, null)
  assert.equal(after.board.talk, null)
  assert.ok(after.facilities)
  assert.deepEqual(after.prep, [])
  assert.deepEqual([after.jobs.offers, after.jobs.talk, after.jobs.recap], [[], null, false])
  assert.ok(!after.jobs.vacancies.some((v) => v.clubId === clubId))

  assert.deepEqual(Object.keys(after.archive), [old])
  assert.deepEqual(after.records, { win: null, leagueWin: null, goals: null, streak: { best: 0, year: null, run: 0 } })
  assert.deepEqual(after.legends, {})
  assert.deepEqual(after.archive[old].records, recordsOf(before))
  assert.deepEqual(after.archive[old].legends, Object.fromEntries(Object.entries(before.legends).map(([id, x]) => [id, { ...x, base: x.goals }])))
  return after
}

// המספרים של previewJob זהים למה שקורה באמת
function previewMatches(career, clubId, terms = TERMS) {
  const input = frozen(career)
  const preview = previewJob(input, clubId, terms)
  assert.deepEqual(input, career)
  const real = switchClub(career, clubId, terms)
  assert.equal(preview.treasury, real.clubs[clubId].budget)
  assert.equal(preview.estimate, false)
  assert.deepEqual([preview.transferBudget, preview.wageCap], [real.finance.transferBudget, real.finance.wageCap])
  assert.deepEqual(preview.goals, goalViews(real).map(({ id, title, text, state }) => ({ id, title, text, skip: state === 'skip' })))
}

// ---------- מצבים משותפים ----------

const base = make({ mode: 'manager', seed: 5 })
const mid = playUntil(base, at(base, 'winter', 0))
const semis = playUntil(mid, at(base, 'playoff', 0))
const finals = playUntil(semis, at(base, 'playoff', 4))
const end = playSeason(finals)

test('מעבר באמצע העונה להונגריה ולאיטליה: תקציב, חוזה, יעדים ורשומה חלקית', () => {
  assert.equal(mid.clubId, 'isr-1')
  for (const clubId of ['hun-6', 'ita-3']) {
    const after = move(mid, clubId)
    assert.deepEqual(after.board.contract, { years: 2, goal: 1, bonus: 0, next: null })
    assert.deepEqual(after.board.goals.map((g) => g.id), ['league', 'cup', 'extra'])
    assert.ok(after.finance.wageCap > 0 && after.finance.transferBudget >= 0)
    assert.equal(after.finance.opening, after.clubs[clubId].budget)
    assert.deepEqual(after.finance.ledger.filter((e) => e.type === 'wages'), [])
    const entry = after.history.at(-1)
    assert.equal(after.history.length, mid.history.length + 1)
    assert.deepEqual([entry.year, entry.clubId, entry.partial, entry.champions, entry.scorer, entry.awards], [mid.year, 'isr-1', true, null, null, []])
    assert.ok(entry.position >= 1 && entry.won + entry.drawn + entry.lost > 0)
    assert.deepEqual([after.youth.u18.length, after.youth.u16.length], [19, 19])
    previewMatches(mid, clubId)
  }
})

test('מעבר בשבועות הפלייאוף: יעדים שאי אפשר למדוד מסומנים skip', () => {
  for (const state of [semis, finals]) {
    const out = Object.keys(state.clubs).find((id) => state.clubs[id].leagueId === 'hun' && playoffRun(state, id) === null)
    const after = move(state, out)
    const [league] = goalViews(after)
    assert.equal(league.state, 'skip')
    assert.equal(after.board.goals[0].skip, true)
    previewMatches(state, out)
  }
  const inside = Object.keys(finals.clubs).find((id) => finals.clubs[id].leagueId === 'ita' && finals.fixtures.some((f) => f.comp === 'playoff' && f.round === 1 && (f.home === id || f.away === id)))
  const after = move(semis, inside)
  assert.equal(after.board.goals[0].skip, undefined)
  previewMatches(semis, inside)
})

test('חזרה למועדון קודם משחזרת שיאים ואגדות', () => {
  const away = move(mid, 'hun-6')
  const later = playUntil(away, at(base, 'league', 11))
  const back = switchClub(later, 'isr-1', TERMS)
  valid(back)
  assert.deepEqual(back.records, away.archive['isr-1'].records)
  assert.deepEqual(back.legends, away.archive['isr-1'].legends)
  assert.deepEqual(Object.keys(back.archive), ['hun-6'])
  assert.deepEqual(back.archive['hun-6'].records, recordsOf(later))
  // שתי קדנציות סגורות, והסכומים של הפרופיל עדיין תואמים
  assert.deepEqual(back.manager.stints.map((s) => s.clubId), ['isr-1', 'hun-6', 'isr-1'])
  assert.equal(back.manager.matches, back.manager.stints.reduce((s, x) => s + x.matches, 0))
})

// ---------- השאלות, עסקאות ממתינות, הכנות, מעקב ----------

function busyCareer() {
  let c = playDay(rich(5e6, { mode: 'manager', seed: 5 }))
  assert.ok(isWindowOpen(c))
  // מושאל שלי בחוץ
  let out = null
  for (const kid of mine(c).filter((p) => !loanOutBlock(c, p))) {
    const host = Object.keys(c.clubs).find((clubId) => clubId !== c.clubId && !loanOfferBlock(c, { playerId: kid.id, clubId }))
    if (!host) continue
    c = answerLoan({ ...c, market: { ...c.market, loanOffers: [{ id: 't', playerId: kid.id, clubId: host, share: 60, role: 'starter' }] } }, 't', true)
    out = { id: kid.id, host }
    break
  }
  // מושאל אצלי
  const incoming = Object.values(c.players).find((p) => p.clubId !== out.host && !loanInBlock(c, p))
  const lender = incoming.clubId
  c = requestLoan(c, incoming.id, 100, 200000)
  assert.equal(c.players[incoming.id].clubId, c.clubId)

  while (isWindowOpen(c) || weekOf(c) < 9) c = playDay(c)
  const bought = target(c, {})
  c = makeOffer(c, bought.id, askingPrice(c, bought))
  assert.equal(c.market.pending.length, 1)
  const sold = mine(c).find((p) => !p.loan && p.position !== 'GK' && p.nationality === 'hun') ?? mine(c).find((p) => !p.loan && p.position !== 'GK' && !leaveBlock(mine(c), p))
  c = { ...c, market: { ...c.market, pending: [...c.market.pending, { playerId: sold.id, from: c.clubId, to: 'hun-1', fee: 1000 }] } }
  const camp = bookCamp(c, 16, 'local', 'fitness')
  assert.notEqual(camp, c)
  valid(camp)
  return { career: camp, unbooked: c.clubs[c.clubId].budget, out, incoming: incoming.id, lender, bought: bought.id, sold: sold.id }
}

const busy = busyCareer()

test('השאלות בשני הכיוונים, עסקאות ממתינות והכנות שעוד לא התחילו', () => {
  const { career, out, incoming, lender, bought, sold } = busy
  const after = move(career, 'ita-3')
  assert.deepEqual(after.players[out.id].loan, career.players[out.id].loan)
  assert.deepEqual(after.players[incoming].loan, career.players[incoming].loan)
  assert.deepEqual([after.players[out.id].clubId, after.players[incoming].clubId], [out.host, 'isr-1'])
  assert.deepEqual(after.market.pending, career.market.pending)
  assert.ok(career.clubs['isr-1'].budget < busy.unbooked)
  assert.equal(after.clubs['isr-1'].budget, busy.unbooked) // הכסף של המחנה חזר

  // העסקאות מתבצעות בחלון, בין שני המועדונים שסיכמו, בלי כסף אליי
  const later = playUntil(after, at(base, 'winter', 1))
  valid(later)
  assert.equal(later.players[bought].clubId, 'isr-1')
  assert.equal(later.players[sold].clubId, 'hun-1')
  assert.deepEqual(later.market.pending, [])
  assert.deepEqual(later.finance.ledger.filter((e) => e.type === 'sell' || e.type === 'buy'), [])

  // ובמעבר העונה כל מושאל חוזר לאם
  const over = playSeason(later)
  const done = nextSeason(over)
  valid(done)
  // החוזר לאם יכול כבר להידחק מהסגל במעבר העונה, אבל לא להישאר מושאל
  assert.ok(Object.values(done.players).every((p) => !p.loan || p.loan.since >= done.date))
  assert.equal(done.players[incoming]?.clubId, lender)
})

test('מעבר למועדון ששאל ממני או השאיל לי: ההשאלה נשמרת ומתהפכת', () => {
  const { career, out, incoming, lender } = busy
  const host = move(career, out.host)
  assert.ok(loanedIn(host).some((p) => p.id === out.id))
  const owner = move(career, lender)
  assert.ok(loanedOut(owner).some((p) => p.id === incoming))
})

test('מעקב וסקאוטינג: מי שעכשיו שלי יוצא מהמעקב, והדוחות נשמרים', () => {
  const [theirs] = squadOf(mid, 'hun-6')
  const [other] = squadOf(mid, 'cro-1')
  const reports = [{ playerId: theirs.id, year: mid.year }, { playerId: other.id, year: mid.year }]
  const c = { ...mid, shortlist: { [theirs.id]: [], [other.id]: [] }, scouting: { jobs: [{ playerId: other.id, weeksLeft: 1 }], reports } }
  const after = move(c, 'hun-6')
  assert.deepEqual(Object.keys(after.shortlist), [other.id])
  assert.deepEqual(after.scouting, { jobs: [], reports })
})

// ---------- תארים ----------

test('תואר שהוכרע לפני שהגעתי לא שלי, ותואר שהוכרע אחרי ההגעה כן', () => {
  const before = playUntil(mid, at(base, 'cup', CUP_FINAL))
  const final = before.fixtures.find((f) => f.comp === 'cup' && f.round === CUP_FINAL && f.leagueId !== 'isr' && f.date === before.date)
  // התוצאה תלויה רק בשתי הקבוצות, ולכן מחליפים מועדון לפי המנצחת
  const winnerAs = (clubId) => winnerOf(playDay(switchClub(before, clubId, TERMS)).fixtures.find((f) => f.id === final.id))
  const winner = winnerAs(final.home) === final.home ? final.home : final.away

  const early = playDay(switchClub(before, winner, TERMS))
  assert.equal(winnerOf(early.fixtures.find((f) => f.id === final.id)), winner)
  assert.equal(early.manager.stints.at(-1).trophies.cup, 1)
  const earlyEnd = playSeason(early)
  assert.ok(earlyEnd.history.at(-1).titles.includes('cup'))

  const decided = playDay(before)
  const champion = winnerOf(decided.fixtures.find((f) => f.id === final.id))
  const late = playSeason(switchClub(decided, champion, TERMS))
  const entry = late.history.at(-1)
  assert.deepEqual([entry.clubId, entry.champions.cup, entry.joined], [champion, champion, true])
  assert.ok(!entry.titles.includes('cup'))
  assert.equal(late.manager.stints.at(-1).trophies.cup, 0)
  valid(late)
})

// ---------- חתימה בפגרה ----------

const act = (career, action) => gameReducer({ slot: 1, career, stop: null }, action).career
// קודם משחררים את בוגרי הנוער, אחרת מעבר העונה חסום
function nextSeason(c) {
  const next = act(act(c, { type: 'RELEASE_YOUTH', playerIds: graduates(c).map((p) => p.id) }), { type: 'NEXT_SEASON', year: c.year })
  assert.equal(next.year, c.year + 1)
  return next
}

test('מעבר בפגרה: אין רשומה חלקית, אין תקציב ויעדים עד פתיחת העונה', () => {
  assert.ok(isSeasonOver(end))
  assert.equal(end.clubId, 'isr-1')
  const after = move(end, 'hun-6')
  assert.deepEqual(after.history, end.history)
  assert.deepEqual(after.board.goals, [])
  assert.deepEqual(after.board.contract, { years: 1, goal: 1, bonus: 0, next: TERMS })
  assert.equal(after.finance.transferBudget, 0)
  assert.deepEqual(after.sponsors, { main: null, kit: null, offers: [], broken: false })
  assert.ok([...after.youth.u18, ...after.youth.u16].every((p) => p.age <= 17))

  const input = frozen(end)
  const preview = previewJob(input, 'hun-6', TERMS)
  assert.deepEqual(input, end)
  assert.deepEqual([preview.estimate, preview.goals], [true, []])
  assert.equal(preview.treasury, after.clubs['hun-6'].budget)
  assert.ok(Number.isFinite(preview.transferBudget) && preview.transferBudget > 0 && preview.wageCap > 0)
})

for (const years of [1, 2, 3]) {
  test(`חתימה בפגרה ל-${years} עונות: אף עונה לא אובדת, והבונוס והספונסרים פעם אחת`, () => {
    const [with20, without] = [20, 0].map((bonus) => move(end, 'hun-6', { years, goal: 1, bonus }))
    const [a, b] = [with20, without].map(nextSeason)
    valid(a)
    finite(a)
    assert.equal(a.year, end.year + 1)
    assert.deepEqual(a.board.contract, { years, goal: 1, bonus: 0, next: null })
    assert.equal(a.board.trust, START_TRUST)
    assert.deepEqual(a.board.goals.map((g) => g.id), ['league', 'cup', 'extra'])
    assert.ok(a.board.goals.every((g) => g.done === null && !g.skip))
    assert.equal(a.manager.stints.at(-1).from, a.year)

    // הבונוס נכנס לתקציב פעם אחת: בדיוק מה שהנוסחה נותנת עם 20, ויותר מאשר בלעדיו
    const budget = (bonus) => boardBudgets({ ...a, board: { ...a.board, contract: { ...a.board.contract, bonus } } }).transferBudget
    assert.equal(a.finance.transferBudget, budget(20))
    assert.equal(b.finance.transferBudget, budget(0))
    assert.ok(a.finance.transferBudget > b.finance.transferBudget)

    assert.ok(a.sponsors.main && a.sponsors.kit)
    assert.deepEqual(a.sponsors.offers, [])
    for (const { company } of [a.sponsors.main, a.sponsors.kit]) {
      assert.equal(a.inbox.filter((m) => m.kind === 'finance' && m.text.includes(company)).length, 1, company)
    }

    // הנוער הזדקן בשנה אחת בדיוק
    const ages = new Map([...with20.youth.u18, ...with20.youth.u16].map((p) => [p.id, p.age]))
    const stayed = [...a.youth.u18, ...a.youth.u16].filter((p) => ages.has(p.id))
    assert.ok(stayed.length >= 20)
    assert.ok(stayed.every((p) => p.age === ages.get(p.id) + 1))
  })
}
