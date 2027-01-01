// מצבי המשחק מקצה לקצה: reducer, חסימות, עצירות, פיטורים, מעבר עונה ושמירות
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { gameReducer, initialState } from '../src/state/gameReducer.js'
import { listSaves, loadCareer, parseImport, saveCareer } from '../src/state/saves.js'
import { advance, advanceToEvent, stopReason } from '../src/world/advance.js'
import { createBoard } from '../src/world/board.js'
import { awaitingCoach } from '../src/world/boardDeals.js'
import { releaseBlock } from '../src/world/contracts.js'
import { releaseCost } from '../src/world/freeAgents.js'
import { wageCapRange } from '../src/world/finance.js'
import { isJobless, matchOutcome } from '../src/world/manager.js'
import { isSeasonOver } from '../src/world/seasonEnd.js'
import { fireBlock, fireStaff, hireBlock, hireStaff, severance, staffBill } from '../src/world/staff.js'
import { squadOf, userFixture } from '../src/world/squads.js'
import { graduates, releaseGraduates } from '../src/world/youth.js'
import { boardSeasons } from './calibrateBoard.js'
import { fresh, make, mine, playDay, playSeason, valid, withStaff } from './helpers.js'

const memory = (entries = {}) => {
  const data = new Map(Object.entries(entries))
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) }
}
const open = (career) => ({ slot: 1, career, stop: null })
const ignored = (career, action) => {
  const state = open(career)
  assert.ok(gameReducer(state, action) === state, action.type) // לא equal: diff של שתי קריירות שלמות גומר את הזיכרון
}
const run = (career, action) => gameReducer(open(career), action).career
const budgetOf = (c, budget) => ({ ...c, clubs: { ...c.clubs, [c.clubId]: { ...c.clubs[c.clubId], budget } } })
const talk = { years: 2, goal: 1, bonus: 5, rounds: 0 }
const withContract = (c, contract, extra) => ({ ...c, board: { ...c.board, contract: { ...c.board.contract, ...contract }, ...extra } })

// ---------- קריירות משותפות לכל הבדיקות ----------

const owner = make()
const manager = make({ mode: 'manager' })

// מפסיד הכול עד שמפוטר באמצע העונה
const lost = boardSeasons('isr-1', { style: 'loser', seasons: 1 })
const fired = lost.last
const oldClub = fired.manager.stints.at(-1).clubId

// עונה שלמה אחת של מאמן בשנה האחרונה בחוזה. המצב שלפני הצעד האחרון שבו אין משחק שלי נשמר לבדיקת העצירה.
let quiet
const ended = playSeason(withContract(make({ clubId: 'isr-10', mode: 'manager' }), { years: 1 }), (c, before) => {
  if (!userFixture(before)) quiet = before
})

// ---------- reducer ----------

test('מצב מאמן: החלטות הבעלים מתעלמות, ובמצב בעלים הן עובדות', () => {
  const c = budgetOf(owner, 5e6)
  const offer = c.sponsors.offers[0]
  const actions = [
    { type: 'SET_WAGE_CAP', wageCap: wageCapRange(c).max },
    { type: 'UPGRADE_FACILITY', track: 'training' },
    { type: 'SIGN_SPONSOR', offerId: offer.id },
    { type: 'NEGOTIATE_SPONSOR', offerId: offer.id, base: offer.base + 10, years: offer.years, goal: offer.goal },
  ]
  const asManager = { ...c, mode: 'manager', board: manager.board }
  for (const action of actions) {
    assert.notEqual(run(c, action), c, action.type)
    ignored(asManager, action)
  }
})

test('בקשה להנהלה ומו"מ על חוזה קיימים רק במצב מאמן', () => {
  const request = { type: 'BOARD_REQUEST', request: 'transfer' }
  assert.equal(run(manager, request).board.requests.transfer.date, manager.date)
  const offered = withContract(manager, { years: 1 }, { talk })
  const sign = { type: 'NEGOTIATE_COACH', years: talk.years, goal: talk.goal, bonus: talk.bonus }
  const signed = run(offered, sign)
  assert.deepEqual(signed.board.contract.next, { years: 2, goal: 1, bonus: 5 })
  assert.equal(signed.board.talk, null)
  ignored(owner, request)
  ignored(owner, sign)
  ignored(owner, { type: 'END_TENURE' })
})

test('בלי מועדון: כל פעולת ניהול מתעלמת, ו-CLOSE עובד', () => {
  assert.ok(isJobless(fired))
  const [player, other] = squadOf(fired, oldClub)
  const actions = [
    { type: 'SWAP_PLAYERS', a: player.id, b: other.id },
    { type: 'CLEAR_LINEUP' },
    { type: 'PLACE_PLAYER', slot: player.position, playerId: player.id },
    { type: 'SET_TACTICS', patch: { intensity: 'high' } },
    { type: 'CHANGE_UNITS', focus: 'attack', by: -1 },
    { type: 'SET_SESSIONS', sessions: fired.training.sessions + 1 },
    { type: 'BOOK_FRIENDLY', week: 30, rivalId: 'isr-2' },
    { type: 'START_PREP' },
    { type: 'NEXT_SEASON', year: fired.year },
    { type: 'SET_WAGE_CAP', wageCap: 100 },
    { type: 'MAKE_OFFER', playerId: player.id, amount: 1000 },
    { type: 'OFFER_CONTRACT', playerId: player.id, salary: 1000, years: 2 },
    { type: 'RELEASE_PLAYER', playerId: player.id },
    { type: 'SET_CAPTAIN', playerId: player.id },
    { type: 'TOGGLE_LISTED', playerId: player.id },
    { type: 'TOGGLE_LOAN_LISTED', playerId: player.id },
    { type: 'TOGGLE_SHORTLIST', playerId: player.id },
    { type: 'SEND_SCOUT', playerId: player.id },
    { type: 'HIRE_STAFF', personId: Object.values(fired.staff[oldClub])[0].id },
    { type: 'FIRE_STAFF', role: Object.keys(fired.staff[oldClub])[0] },
    { type: 'EXTEND_STAFF', role: Object.keys(fired.staff[oldClub])[0] },
    { type: 'UPGRADE_FACILITY', track: 'training' },
    { type: 'BOARD_REQUEST', request: 'transfer' },
    { type: 'NEGOTIATE_COACH', years: 2, goal: 1, bonus: 0 },
    { type: 'END_TENURE' },
  ]
  for (const action of actions) ignored(fired, action)
  assert.equal(gameReducer(open(fired), { type: 'CLOSE' }), initialState)
})

test('סוף חוזה: NEXT_SEASON חסום עד שמחליטים, ואחרי חתימה עובד', () => {
  assert.ok(isSeasonOver(ended) && !isJobless(ended))
  assert.ok(awaitingCoach(ended), `trust ${ended.board.trust}`)
  const ready = releaseGraduates(ended, graduates(ended).map((p) => p.id))
  const next = { type: 'NEXT_SEASON', year: ready.year }
  ignored(ready, next)
  const { years, goal, bonus } = ready.board.talk
  const signed = run(ready, { type: 'NEGOTIATE_COACH', years, goal, bonus })
  assert.equal(awaitingCoach(signed), false)
  const after = run(signed, next)
  assert.equal(after.year, ready.year + 1)
  assert.deepEqual(after.board.contract, { years, goal, bonus: 0, next: null }) // הבונוס מנוצל בפתיחת העונה
  valid(after)
})

test('סוף חוזה: END_TENURE מסיים את הקדנציה, והעונה הבאה נפתחת בלי מועדון', () => {
  const left = run(ended, { type: 'END_TENURE' })
  assert.ok(isJobless(left))
  assert.equal(left.manager.stints.at(-1).end.reason, 'contract')
  assert.equal(left.manager.reputation, ended.manager.reputation) // סוף חוזה אינו פיטורים
  valid(left)
  const next = run(left, { type: 'NEXT_SEASON', year: left.year })
  assert.deepEqual([next.year, next.clubId, next.history.length], [left.year + 1, null, left.history.length])
  valid(next)
})

// ---------- ספונסרים וחסימות ----------

test('קריירה של מאמן: הספונסרים חתומים, ואין הודעה על הצעות שמחכות', () => {
  assert.ok(manager.sponsors.main && manager.sponsors.kit)
  assert.ok(!manager.inbox.some((m) => m.text.includes('הצעות חסות')))
  assert.ok(owner.inbox.some((m) => m.text.includes('הצעות חסות')))
  assert.equal(owner.sponsors.main, null)
  assert.ok(manager.inbox.some((m) => m.kind === 'board'))
})

test('תקציב הצוות חוסם גיוס רק במצב מאמן', () => {
  const tight = (c) => budgetOf(withStaff(c), 5e6)
  const capped = withContract(tight(manager), {}, { staffCap: 0 })
  const free = tight(owner)
  const person = free.staffMarket.find((x) => !hireBlock(free, x))
  assert.match(hireBlock(capped, person), /תקציב הצוות/)
  assert.equal(hireStaff(capped, person.id), capped)
  assert.equal(hireBlock(withContract(capped, {}, { staffCap: staffBill(capped) + person.salary }), person), null)
})

test('פיצויים שהקופה לא מכסה חוסמים פיטורים ושחרור רק במצב מאמן', () => {
  const [poorOwner, poorManager] = [budgetOf(owner, 0), budgetOf(manager, 0)]
  const [role, person] = Object.entries(poorManager.staff[poorManager.clubId])[0]
  assert.ok(severance(poorManager, person) > 0)
  assert.match(fireBlock(poorManager, person), /פיצויים/)
  assert.equal(fireStaff(poorManager, role), poorManager)
  assert.equal(fireBlock(poorOwner, person), null)
  assert.notEqual(fireStaff(poorOwner, role), poorOwner)

  const player = mine(poorOwner).find((p) => releaseCost(poorOwner, p) > 0 && !releaseBlock(poorOwner, p))
  assert.match(releaseBlock(poorManager, player), /פיצויים/)
  ignored(poorManager, { type: 'RELEASE_PLAYER', playerId: player.id })
})

// ---------- פיטורים ועצירות ----------

test('מפסיד הכול: אולטימטום, פיטורים, והמועדון נעזב באותו יום', () => {
  const [row] = lost.rows
  assert.equal(row.ultimatums, 1)
  assert.equal(row.fired.reason, 'ultimatum')
  assert.ok(fired.inbox.some((m) => m.text.startsWith('אולטימטום מההנהלה')))
  assert.deepEqual([fired.clubId, fired.board, fired.jobs.recap], [null, null, true])
  assert.ok(!isSeasonOver(fired))
  assert.deepEqual(valid(fired), fired)
})

test('סיבת העצירה היא fired רק ברגע הפיטורים, ואחריו הזמן ממשיך', () => {
  assert.equal(stopReason(manager, fired), 'fired')
  const next = advance(fired)
  assert.ok(next.date > fired.date && next.clubId === null)
  assert.notEqual(stopReason(fired, next), 'fired')
  assert.notEqual(advanceToEvent(fired).stop, 'fired')
})

test('פיטורים בסוף העונה עוצרים את הדילוג', () => {
  assert.ok(quiet)
  const doomed = withContract(quiet, {}, { trust: 0, warned: true, ultimatum: null })
  const state = gameReducer(open(doomed), { type: 'NEXT_EVENT', date: doomed.date })
  assert.equal(state.stop, 'fired')
  assert.equal(state.career.manager.stints.at(-1).end.reason, 'season')
})

test('הצעת חוזה חדשה עוצרת את הדילוג עם coach', () => {
  const calm = withContract(quiet, {}, { talk: null })
  assert.equal(userFixture(calm), undefined)
  assert.equal(stopReason(calm, withContract(calm, {}, { talk })), 'coach')
})

// ---------- מעבר עונה ----------

test('מעבר עונה: כל יעד נשפט פעם אחת, ובעונה החדשה יעדים ותקציבים חדשים', () => {
  assert.ok(ended.board.goals.every((g) => typeof g.done === 'boolean'))
  assert.equal(ended.board.ultimatum, null)
  // יעד ליגה נשפט רק בסגירה, ולכן יש לו רשומה אחת
  assert.equal(ended.board.log.filter((e) => e.key === 'leagueMet' || e.key === 'leagueMissed').length, 1)

  const two = withContract(releaseGraduates(ended, graduates(ended).map((p) => p.id)), { years: 2, next: null }, { talk: null })
  const after = run(two, { type: 'NEXT_SEASON', year: two.year })
  assert.equal(after.year, two.year + 1)
  assert.equal(after.board.contract.years, 1)
  assert.equal(after.board.ultimatum, null)
  assert.equal(after.board.played, 0)
  assert.ok(after.board.goals.length === 3 && after.board.goals.every((g) => g.done === null))
  assert.ok(after.finance.transferBudget >= 0 && after.finance.wageCap > 0)
  assert.ok(fresh(after, two).some((m) => m.kind === 'board' && m.text.startsWith('ההנהלה הקצתה')))
  valid(after)
})

// ---------- שמירות ----------

const fixture = (name) => gunzipSync(readFileSync(new URL(`./fixtures/save-${name}.json.gz`, import.meta.url))).toString()

for (const name of ['v11', 'v11-end', 'v10', 'v2']) {
  test(`שמירה ${name} מלפני מצבי המשחק: בעלים, פרופיל ממה ששוחק, וממשיכים לשחק`, () => {
    const text = fixture(name)
    const c = parseImport(text)
    assert.deepEqual([c.mode, c.board, c.manager.name], ['owner', null, 'אדי'])

    const tally = { win: 0, draw: 0, loss: 0 }
    for (const h of c.history.filter((x) => x.year !== c.year)) {
      tally.win += h.won
      tally.draw += h.drawn
      tally.loss += h.lost
    }
    for (const f of c.fixtures) if (f.result && [f.home, f.away].includes(c.clubId)) tally[matchOutcome(f, c.clubId)]++
    const { matches, wins, draws, losses, seasonsManaged, stints } = c.manager
    assert.deepEqual([wins, draws, losses], [tally.win, tally.draw, tally.loss])
    assert.equal(matches, tally.win + tally.draw + tally.loss)
    assert.ok(matches > 0)
    assert.equal(seasonsManaged, c.history.length)
    assert.deepEqual([stints.length, stints[0].clubId, stints[0].matches, stints[0].end], [1, c.clubId, matches, null])

    const storage = memory({ 'waterpolo-manager:save:1': text })
    assert.deepEqual(loadCareer(1, storage), c)
    assert.deepEqual(loadCareer(1, storage), c)

    let next = c
    if (isSeasonOver(next)) {
      next = releaseGraduates(next, graduates(next).map((p) => p.id))
      next = run(next, { type: 'NEXT_SEASON', year: next.year })
      assert.equal(next.year, c.year + 1)
    }
    for (let i = 0; i < 3; i++) next = playDay(next)
    assert.ok(next.date > c.date)
    assert.equal(next.mode, 'owner')
    valid(next)
  })
}

test('שמירה וטעינה של קריירת מאמן לא מאבדות כלום, ו-listSaves מדווח מצב ומועדון', () => {
  const storage = memory()
  saveCareer(1, ended, storage)
  saveCareer(2, fired, storage)
  saveCareer(3, owner, storage)
  assert.deepEqual(loadCareer(1, storage), ended)
  assert.deepEqual(loadCareer(2, storage), fired)
  assert.deepEqual(
    listSaves(storage).map((s) => [s.managerName, s.club.id, s.mode, s.jobless, s.converts]),
    [['אדי', 'isr-10', 'manager', false, false], ['אדי', 'isr-1', 'manager', true, false], ['אדי', 'isr-1', 'owner', false, false]],
  )
})

test('שמירה עם מצב, פרופיל או הנהלה פגומים נדחית', () => {
  const base = run(manager, { type: 'BOARD_REQUEST', request: 'transfer' })
  valid(base)
  const broken = {
    'מצב לא מוכר': (x) => (x.mode = 'boss'),
    'הנהלה במצב בעלים': (x) => (x.mode = 'owner'),
    'אין הנהלה במצב מאמן': (x) => (x.board = null),
    'אמון מעל 100': (x) => (x.board.trust = 101),
    'אמון שלילי': (x) => (x.board.trust = -1),
    'סך המשחקים לא תואם': (x) => {
      x.manager.matches = 1
      x.manager.wins = 1
    },
    'סך העונות לא תואם': (x) => (x.manager.seasonsManaged = 3),
    'סך התארים לא תואם': (x) => (x.manager.trophies.cup = 1),
    'סוג יעד ליגה לא מוכר': (x) => (x.board.goals[0].kind = 'top'),
    'סוג יעד נוסף לא מוכר': (x) => (x.board.goals[2].kind = 'fame'),
    'סוג בקשה לא מוכר': (x) => (x.board.requests.stadium = x.board.requests.transfer),
    'שתי קדנציות פתוחות': (x) => x.manager.stints.push(structuredClone(x.manager.stints[0])),
    'אין שם בפרופיל': (x) => (x.manager.name = ''),
    'חוזה של 4 עונות': (x) => (x.board.contract.years = 4),
  }
  for (const [name, fn] of Object.entries(broken)) {
    const x = structuredClone(base)
    fn(x)
    assert.throws(() => valid(x), /שמירה תקינה/, name)
  }
  assert.throws(() => valid({ ...owner, board: createBoard() }), /שמירה תקינה/)
})
