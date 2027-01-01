// קריירת מאמן ארוכה דרך ה-reducer: התפטרות, עונה בלי מועדון, פניות, הצעות, מעברים, ושש עונות רצופות
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { JOB } from '../src/data/jobs.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { awaitingCoach } from '../src/world/boardDeals.js'
import { isSeasonOver, weekOf } from '../src/world/calendar.js'
import { applyBlock, vacancyList } from '../src/world/jobs.js'
import { isJobless } from '../src/world/manager.js'
import { clubRecords, leagueRecords, recordClubs } from '../src/world/records.js'
import { foreignCap, foreignCount, squadOf } from '../src/world/squads.js'
import { graduates } from '../src/world/youth.js'
import { make, playDay, valid } from './helpers.js'

const MAX_SIZE = 1.1 * 1024 * 1024
const act = (career, action) => gameReducer({ slot: 1, career, stop: null }, action).career
const lastStint = (c) => c.manager.stints.at(-1)
const leagueOf = (c, id = c.clubId) => c.clubs[id].leagueId

function finite(value, path = 'career') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), path)
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) finite(v, `${path}.${k}`)
}

function healthy(c) {
  valid(c)
  finite(c)
  const ids = [...Object.keys(c.players), ...Object.keys(c.freeAgents), ...c.youth.u18.map((p) => p.id), ...c.youth.u16.map((p) => p.id)]
  assert.equal(new Set(ids).size, ids.length, 'שחקן כפול')
  for (const club of Object.values(c.clubs)) assert.ok(foreignCount(squadOf(c, club.id), club) <= foreignCap(club), `זרים ב-${club.id}`)
  assert.ok(JSON.stringify(c).length < MAX_SIZE, `${c.year}: ${JSON.stringify(c).length}`)
}

// מאמן פנוי שמחפש: קודם מו"מ פתוח, אחר כך הצעה, ואז פנייה למשרות
function seek(career, wants = () => true) {
  let c = career
  const { talk, offers } = c.jobs
  if (!talk) {
    const offer = offers.find((o) => wants(c, o.clubId))
    if (offer) c = act(c, { type: 'JOB_TALK', clubId: offer.clubId })
    for (const v of vacancyList(c)) {
      if (c.jobs.talk) break
      if (wants(c, v.clubId) && !applyBlock(c, v.clubId)) c = act(c, { type: 'JOB_APPLY', clubId: v.clubId })
    }
  }
  if (!c.jobs.talk) return c
  const { years, goal, bonus } = c.jobs.talk
  return act(c, { type: 'JOB_NEGOTIATE', years, goal, bonus })
}

// מקדם עד סוף העונה. hunting: מאמן פנוי מחפש משרה כל שבוע.
function finishSeason(career, hunting = true) {
  let c = career
  while (!isSeasonOver(c)) {
    if (hunting && isJobless(c)) c = seek(c)
    const before = c
    c = playDay(c)
    assert.notEqual(c, before, `תקוע ב-${c.date}`)
  }
  return c
}

function rollover(career) {
  let c = act(career, { type: 'RELEASE_YOUTH', playerIds: graduates(career).map((p) => p.id) })
  if (c.clubId !== null && awaitingCoach(c)) {
    const { years, goal, bonus } = c.board.talk
    c = act(c, { type: 'NEGOTIATE_COACH', years, goal, bonus })
  }
  const next = act(c, { type: 'NEXT_SEASON', year: c.year })
  assert.equal(next.year, career.year + 1)
  return next
}

// ---------- מצבים משותפים ----------

const base = make({ mode: 'manager', seed: 5 })
let mid = base
while (weekOf(mid) < 14) mid = playDay(mid)
const resigned = act(mid, { type: 'RESIGN' })

test('התפטרות: בלי קנס מוניטין, ועם אולטימטום פעיל פחות 2', () => {
  assert.equal(resigned.clubId, null)
  assert.equal(resigned.manager.reputation, mid.manager.reputation)
  assert.deepEqual([lastStint(resigned).end.reason, lastStint(resigned).end.cost, resigned.jobs.recap], ['resigned', 0, true])
  healthy(resigned)

  const pressed = { ...mid, board: { ...mid.board, ultimatum: { since: mid.date, target: 4, points: 0, games: 0 } } }
  valid(pressed)
  const after = act(pressed, { type: 'RESIGN' })
  assert.equal(after.manager.reputation, Math.round((mid.manager.reputation - 2) * 10) / 10)
  assert.equal(lastStint(after).end.cost, -2)
  valid(after)

  assert.equal(act(resigned, { type: 'JOBS_RECAP' }).jobs.recap, false)
})

test('בלי מועדון: כל פעולות המועדון מחזירות את אותו מצב', () => {
  const [player] = squadOf(resigned, 'isr-1')
  const state = { slot: 1, career: resigned, stop: null }
  const types = [
    'SWAP_PLAYERS', 'CLEAR_LINEUP', 'PLACE_PLAYER', 'SET_TACTICS', 'CHANGE_UNITS', 'SET_SESSIONS', 'BOOK_FRIENDLY', 'BOOK_CAMP',
    'BOOK_TOURNAMENT', 'CANCEL_PREP', 'START_PREP', 'TOGGLE_GUEST', 'PLAY_PREP_GAME', 'SET_WAGE_CAP', 'MAKE_OFFER',
    'OFFER_CONTRACT', 'RELEASE_PLAYER', 'SET_CAPTAIN', 'TOGGLE_LISTED', 'ANSWER_OFFER', 'TOGGLE_LOAN_LISTED', 'ANSWER_LOAN',
    'REQUEST_LOAN', 'TOGGLE_SHORTLIST', 'SEND_SCOUT', 'PROMOTE_YOUTH', 'RETURN_TO_YOUTH', 'RELEASE_YOUTH', 'TOGGLE_WATCH',
    'HIRE_STAFF', 'FIRE_STAFF', 'EXTEND_STAFF', 'SIGN_SPONSOR', 'NEGOTIATE_SPONSOR', 'UPGRADE_FACILITY', 'BOARD_REQUEST',
    'NEGOTIATE_COACH', 'END_TENURE', 'RESIGN',
  ]
  for (const type of types) assert.equal(gameReducer(state, { type, playerId: player.id, sessions: 8, patch: { side: 'left' }, wageCap: 1000 }), state, type)
})

test('בעלים: אין התפטרות ואין שוק', () => {
  const owner = make()
  const state = { slot: 1, career: owner, stop: null }
  for (const type of ['RESIGN', 'JOB_APPLY', 'JOB_TALK', 'JOB_NEGOTIATE', 'JOB_DROP', 'JOBS_RECAP']) {
    assert.equal(gameReducer(state, { type, clubId: 'hun-1', years: 2, goal: 1, bonus: 0 }), state, type)
  }
  assert.equal(owner.jobs, null)
})

test('פנוי: פנייה, קבלה, מו"מ וחתימה במדינה אחרת', () => {
  const abroad = (c, id) => c.clubs[id].leagueId !== 'isr'
  let c = resigned
  let applied = null
  for (let week = 0; c.clubId === null && week < 80; week++) {
    const next = seek(c, abroad)
    if (next.clubId !== null) applied = { before: c, after: next }
    c = next
    if (c.clubId === null) c = isSeasonOver(c) ? rollover(c) : playDay(c)
  }
  assert.ok(applied, 'לא נמצאה משרה בחו"ל תוך 80 שבועות')
  const { before, after } = applied
  assert.notEqual(leagueOf(after), 'isr')
  assert.equal(after.manager.reputation, before.manager.reputation)
  assert.equal(after.manager.stints.length, 2)
  assert.deepEqual([lastStint(after).clubId, lastStint(after).end, after.jobs.talk, after.jobs.offers], [after.clubId, null, null, []])
  assert.ok(after.board && after.facilities && after.youth.u18.length)
  healthy(after)
})

// הצעה למאמן מועסק, בנויה ביד: ההצעה הטבעית נדירה מדי לבדיקה
const offered = (() => {
  const clubId = 'hun-1'
  const until = '2028-01-01'
  return {
    ...mid,
    jobs: {
      ...mid.jobs,
      vacancies: [...mid.jobs.vacancies.filter((v) => v.clubId !== clubId), { clubId, reason: 'sacked', since: mid.date, until, answer: null }],
      offers: [{ clubId, kind: 'poach', since: mid.date, until }],
    },
  }
})()

test('דחיית הצעה נותנת אמון פלוס 2', () => {
  valid(offered)
  const declined = act(offered, { type: 'JOB_DROP', clubId: 'hun-1' })
  assert.equal(declined.board.trust, Math.min(100, offered.board.trust + JOB.loyalTrust))
  assert.equal(JOB.loyalTrust, 2)
  assert.deepEqual(declined.board.log.at(-1), { date: offered.date, key: 'loyal', delta: 2 })
  assert.deepEqual([declined.jobs.offers, declined.clubId], [[], 'isr-1'])
  valid(declined)
})

test('קבלת הצעה סוגרת קדנציה ב-moved בלי קנס מוניטין', () => {
  const talking = act(offered, { type: 'JOB_TALK', clubId: 'hun-1' })
  assert.equal(talking.jobs.talk.clubId, 'hun-1')
  valid(talking)
  const { years, goal, bonus } = talking.jobs.talk
  const signed = act(talking, { type: 'JOB_NEGOTIATE', years, goal, bonus })
  assert.equal(signed.clubId, 'hun-1')
  assert.equal(signed.manager.reputation, offered.manager.reputation)
  const closed = signed.manager.stints.at(-2)
  assert.deepEqual([closed.clubId, closed.end.reason, closed.end.cost], ['isr-1', 'moved', 0])
  assert.deepEqual(signed.board.contract, { years, goal, bonus: 0, next: null })
  healthy(signed)
})

// ---------- הקריירה הארוכה: שש עונות ----------

// עונה 1: התפטרות באמצע. עונה 2: כולה בלי מועדון. אחר כך חיפוש, ולפני עונה 5 התפטרות ומעבר נוסף.
const seasons = []
const record = (c) => {
  seasons.push(c)
  return rollover(c)
}
let career = record(finishSeason(resigned, false))
const jobless = career
career = record(finishSeason(career, false))
const afterJobless = career
for (let n = 3; n <= 6; n++) {
  if (n === 5 && !isJobless(career)) career = act(career, { type: 'RESIGN' })
  career = record(finishSeason(career))
}

test('עונה שלמה בלי מועדון: אין רשומה, כספים, ספונסרים או הנהלה', () => {
  const over = seasons[1]
  for (const c of [jobless, over, afterJobless]) {
    assert.equal(c.clubId, null)
    assert.deepEqual([c.board, c.facilities, c.youth.u18, c.youth.u16, c.prep, c.staffMarket], [null, null, [], [], [], []])
    assert.deepEqual(c.sponsors, { main: null, kit: null, offers: [], broken: false })
    assert.deepEqual(c.finance, { opening: 0, ledger: [], transferBudget: 0, wageCap: 0 })
    healthy(c)
  }
  assert.ok(!over.history.some((h) => h.year === over.year))
  assert.deepEqual(afterJobless.history, over.history)
  assert.equal(afterJobless.manager.seasonsManaged, jobless.manager.seasonsManaged)
  assert.equal(afterJobless.manager.matches, jobless.manager.matches)
  assert.equal(afterJobless.year, jobless.year + 1)
  // פרסים ושיאים עובדים גם בלי מועדון
  assert.deepEqual(recordClubs(over), ['isr-1'])
  assert.ok(clubRecords(over, 'isr-1').scorer.goals > 0)
  assert.ok('champions' in leagueRecords(over, 'isr-1'))
})

test('שש עונות עם לפחות שני מעברים: כל סוף עונה תקין', () => {
  assert.equal(seasons.length, 6)
  seasons.forEach(healthy)
  healthy(career)
  const { stints } = career.manager
  assert.ok(stints.length >= 3, `קדנציות: ${stints.map((s) => s.clubId).join()}`)
  assert.ok(stints.slice(0, -1).every((s) => s.end))
  assert.equal(career.manager.seasonsManaged, stints.reduce((s, x) => s + x.seasons, 0))
  assert.ok(career.manager.reputation >= 1 && career.manager.reputation <= 100)
  // ההיסטוריה לפי שנים, ורק עם מועדונים שאימנתי בהם
  const mine = new Set(stints.map((s) => s.clubId))
  assert.ok(career.history.every((h) => mine.has(h.clubId)))
  assert.deepEqual(career.history.map((h) => h.year), career.history.map((h) => h.year).sort())
  assert.ok(career.history.length >= 4)
  for (const id of recordClubs(career)) {
    assert.ok(mine.has(id))
    clubRecords(career, id)
    leagueRecords(career, id)
  }
})
