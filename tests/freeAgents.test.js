// שוק השחקנים החופשיים, בוגרי הנוער שלא הוחתמו, ויציבות הליגה לאורך עונות
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gameReducer } from '../src/state/gameReducer.js'
import { addDays, isWindowOpen } from '../src/world/calendar.js'
import { askingTerms, talkBlock } from '../src/world/contracts.js'
import { IDLE_MAX, POOL_MAX, addFree, freeWeek, idleDiscount, isWorthy, leagueLevel, placeGraduate, releaseCost } from '../src/world/freeAgents.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { foreignCap, foreignCount, hasForeignRoom, isForeign, squadOf } from '../src/world/squads.js'
import { searchPlayers } from '../src/world/transfers.js'
import { graduates } from '../src/world/youth.js'
import { at, make, mine, playDay, playSeason, playUntil, rich, valid } from './helpers.js'

const act = (career, action) => gameReducer({ slot: 1, career }, action).career
const decide = (end) => act(end, { type: 'RELEASE_YOUTH', playerIds: graduates(end).map((p) => p.id) })
// משחרר שחקן של קבוצת מחשב לשוק, כדי שיהיה את מי להחתים
const free = (c, pick) => {
  const p = Object.values(c.players).find((x) => x.clubId !== c.clubId && squadOf(c, x.clubId).length > 15 && pick(x))
  const players = { ...c.players }
  delete players[p.id]
  return [addFree({ ...c, players }, [p]), p.id]
}
const local = (p) => p.nationality === 'isr' && p.position === 'LD' && p.overall < 66 && p.age < 30

test('החתמה כשהחלון סגור: מיד, בלי דמי העברה, ובכפוף לתקרה ולגודל הסגל', () => {
  const [c, id] = free(playUntil(rich(), at(make(), 'league', 5)), local)
  assert.equal(isWindowOpen(c), false)
  valid(c)
  const p = c.freeAgents[id]
  assert.equal(talkBlock(c, p), null)
  const { years, salaryFor } = askingTerms(c, p)
  const next = act(c, { type: 'OFFER_CONTRACT', playerId: id, salary: salaryFor(years), years })
  assert.deepEqual([next.players[id].clubId, next.players[id].contract, next.players[id].salary, next.players[id].idle], [c.clubId, years, salaryFor(years), undefined])
  assert.equal(next.freeAgents[id], undefined)
  assert.equal(next.finance.transferBudget, c.finance.transferBudget)
  assert.equal(new Set(mine(next).map((x) => x.number)).size, mine(next).length)
  valid(next)
  valid(playDay(next))
  const capped = { ...c, finance: { ...c.finance, wageCap: 1 } }
  assert.equal(act(capped, { type: 'OFFER_CONTRACT', playerId: id, salary: salaryFor(years), years }), capped)
  const full = { ...c, players: { ...c.players } }
  for (const x of searchPlayers(c, { position: 'RW' }).filter((y) => y.nationality === 'isr').slice(0, 3)) full.players[x.id] = { ...x, clubId: c.clubId }
  assert.match(talkBlock(full, p), /הסגל מלא/)
})

test('בלי קבוצה: הדרישה וכושר המשחק יורדים כל שבוע, עד גבול', () => {
  const [c, id] = free(make(), local)
  let x = { ...c, freeAgents: { [id]: { ...c.freeAgents[id], sharpness: 80, injury: { type: 'sprain', days: 10 } } } }
  const ask = (s) => askingTerms(s, s.freeAgents[id]).salaryFor(2)
  const start = ask(x)
  // בלי ההגרלה של קבוצות המחשב, כדי לבדוק רק את השחיקה
  const week = (s) => {
    const next = freeWeek({ ...s, clubs: { [s.clubId]: s.clubs[s.clubId] } })
    return { ...next, clubs: s.clubs }
  }
  x = week(x)
  assert.deepEqual([x.freeAgents[id].idle, x.freeAgents[id].sharpness, x.freeAgents[id].injury.days], [1, 78.5, 3])
  for (let i = 0; i < 19; i++) x = week(x)
  assert.ok(ask(x) < start * 0.85 && x.freeAgents[id].sharpness === 50 && x.freeAgents[id].injury === null)
  for (let i = 0; i < 20; i++) x = week(x)
  assert.deepEqual([x.freeAgents[id].sharpness, idleDiscount(x.freeAgents[id])], [35, 0.65])
  assert.ok(IDLE_MAX === 38)
})

test('מכסת הזרים של קבוצת מחשב כוללת כל מה שכבר סוכם: העברה ממתינה, קדם-חוזה ופנייה פתוחה', () => {
  const c = make()
  const club = Object.values(c.clubs).find((x) => x.id !== c.clubId && foreignCap(x) - foreignCount(squadOf(c, x.id), x) === 1)
  const [mover, other] = Object.values(c.players).filter((p) => p.clubId !== club.id && isForeign(p, club))
  const local = Object.values(c.players).find((p) => !isForeign(p, club))
  const market = (extra) => ({ ...c, market: { ...c.market, ...extra } })
  const deal = { playerId: mover.id, from: mover.clubId, to: club.id, fee: 0 }
  assert.equal(hasForeignRoom(c, club, other), true)
  for (const full of [market({ pending: [deal] }), market({ pending: [{ ...deal, free: true }] }), market({ approaches: [{ playerId: mover.id, clubId: club.id, until: at(c, 'winter') }] })]) {
    assert.equal(hasForeignRoom(full, club, other), false)
    assert.equal(hasForeignRoom(full, club, local), true)
  }
  // הקבוצה היחידה בשוק: בלי העסקה היא מחתימה זר חופשי, ועם העסקה לעולם לא
  const agent = Object.values(c.freeAgents).find((p) => isForeign(p, club))
  const signs = (state) => {
    let n = 0
    for (let seed = 0; seed < 40; seed++) {
      const fit = { ...agent, overall: 40 + Math.round(club.prestige * 0.4) }
      const next = freeWeek({ ...state, seed, clubs: { [club.id]: club, [c.clubId]: c.clubs[c.clubId] }, freeAgents: { [agent.id]: fit } })
      if (next.players[agent.id]) n++
    }
    return n
  }
  assert.ok(signs(c) > 5)
  assert.equal(signs(market({ pending: [deal] })), 0)
})

test('עולם חדש: שלושה שחקנים חופשיים מכל ליגה, ובכל נקודה בעונה יש ממי לבחור', () => {
  const c = make()
  const pool = Object.values(c.freeAgents)
  assert.equal(pool.length, 24)
  assert.equal(new Set(pool.map((p) => p.nationality)).size, 8)
  assert.ok(pool.every((p) => p.clubId === null && p.idle === 0 && p.salary === 0))
  assert.ok(searchPlayers(c, { pool: 'free', leagueId: 'isr' }).length === 3)
  const end = playSeason(c, (x) => assert.ok(Object.keys(x.freeAgents).length >= 10))
  valid(end)
})

test('המאגר מוגבל ל-60 ומחולק בין הלאומים, וקבוצות המחשב מחתימות ממנו', () => {
  const c = { ...make(), freeAgents: {} }
  const many = Object.values(c.players).filter((p) => p.clubId !== c.clubId && Number(p.id.split('-p')[1]) > 14)
  const x = addFree(c, many.map((p) => ({ ...p, id: `x-${p.id}` })))
  const pool = Object.values(x.freeAgents)
  assert.equal(pool.length, POOL_MAX)
  assert.ok(new Set(pool.map((p) => p.nationality)).size >= 8)
  let y = x
  for (let day = 0; day < 25; day++) y = freeWeek({ ...y, date: addDays(x.date, day * 7) })
  const left = Object.keys(y.freeAgents).length
  assert.ok(left < POOL_MAX && left > POOL_MAX - 13, `${left}`)
  assert.equal(Object.keys(y.players).length + left, Object.keys(x.players).length + POOL_MAX) // אף שחקן לא הלך לאיבוד
})

test('בן 19 שלא הוחתם: מתחת לסף פורש, ומעליו עובר לקבוצה אחרת או לחופשיים', () => {
  const end = playSeason(make({ seed: 3 }))
  const base = graduates(end)[0]
  const level = leagueLevel(end)
  const weak = { ...base, overall: Math.round(level - 15), potential: Math.round(level - 5) }
  assert.ok(!isWorthy(end, weak) && placeGraduate(end, weak).fate === 'retired')
  assert.ok(isWorthy(end, { ...weak, potential: Math.ceil(level) }) && isWorthy(end, { ...weak, overall: Math.ceil(level - 8) }))
  const fates = Array.from({ length: 40 }, (_, i) => placeGraduate(end, { ...base, id: `g${i}`, overall: Math.round(level - 2), potential: Math.round(level + 8) }))
  assert.deepEqual([...new Set(fates.map((x) => x.fate))].sort(), ['free', 'signed'])
  const signed = fates.find((x) => x.fate === 'signed')
  const player = Object.values(signed.next.players).find((p) => /^g\d+$/.test(p.id))
  assert.ok(player.clubId === signed.club.id && player.contract > 0 && player.salary > 0 && player.marks === undefined)
  valid(signed.next)
  valid(fates.find((x) => x.fate === 'free').next)
  // הוא באמת מופיע מולך בעונה הבאה, בקבוצה אחרת
  const next = startNextSeason(decide(signed.next))
  assert.deepEqual([next.players[player.id]?.clubId, next.players[player.id]?.age], [signed.club.id, 19])
})

test('בן 19 עם חוזה בתוקף: אפשר לשחרר רק בפיצוי התרה', () => {
  const end = playSeason(make({ seed: 3 }))
  const [kid] = graduates(end)
  const x = { ...end, youth: { ...end.youth, u18: end.youth.u18.map((p) => (p.id === kid.id ? { ...p, contract: 3, salary: 500 } : p)) } }
  const cost = releaseCost(x, graduates(x).find((p) => p.id === kid.id))
  assert.equal(cost, 500 * 38)
  const next = act(x, { type: 'RELEASE_YOUTH', playerIds: [kid.id] })
  assert.equal(next.clubs[x.clubId].budget, x.clubs[x.clubId].budget - cost)
  const up = act(x, { type: 'PROMOTE_YOUTH', playerId: kid.id })
  assert.deepEqual([up.players[kid.id].contract, up.players[kid.id].salary], [3, 500])
})

for (const [seed, clubId] of [[7, 'isr-1'], [3, 'hun-1']]) {
  test(`ארבע עונות (${clubId}): המאגר, החוזים, הרמה והשמירה יציבים, בלי NaN`, () => {
    let c = make({ seed, clubId })
    const mean = (x) => Object.values(x.players).reduce((s, p) => s + p.overall, 0) / Object.keys(x.players).length
    const level = mean(c)
    for (let y = 0; y < 4; y++) {
      const all = Object.values(c.players)
      const last = all.filter((p) => p.contract === 1).length / all.length
      assert.ok(last > 0.13 && last < 0.33, `עונה ${y}: ${last} בעונתם האחרונה`)
      assert.ok(Object.keys(c.freeAgents).length <= POOL_MAX && (y === 0 || Object.keys(c.freeAgents).length > 0))
      assert.ok(Math.abs(mean(c) - level) < 2.5)
      for (const p of [...all, ...Object.values(c.freeAgents)]) for (const k of ['salary', 'value', 'overall', 'contract', 'sharpness']) assert.ok(Number.isFinite(p[k]), `${p.id}.${k}`)
      assert.ok(JSON.stringify(c).length < 900000)
      c = decide(playSeason(c))
      valid(c)
      c = act(c, { type: 'NEXT_SEASON', year: c.year })
      valid(c)
    }
  })
}
