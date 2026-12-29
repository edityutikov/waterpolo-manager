import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LEAGUES } from '../src/data/leagues.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { parseImport } from '../src/state/saves.js'
import { cupWinner } from '../src/world/cups.js'
import { isValidLineup } from '../src/world/lineup.js'
import { createRng } from '../src/world/rng.js'
import { agePlayer, retireChance, startNextSeason } from '../src/world/seasonEnd.js'
import { isLegalSquad, leagueClubIds, squadOf } from '../src/world/squads.js'
import { computeStandings } from '../src/world/standings.js'
import { graduates } from '../src/world/youth.js'
import { champion, finalRanking } from '../src/world/playoffs.js'
import { make, playDay, playSeason } from './helpers.js'

const end = playSeason(make({ clubId: 'hun-1' }))
const next = startNextSeason(end)
const tableOf = (c, id) => computeStandings(leagueClubIds(c, id), c.fixtures.filter((f) => f.comp === 'league' && f.leagueId === id))

test('סיום עונה: היסטוריה, תארים ומענקים', () => {
  const [h] = end.history
  const table = tableOf(end, 'hun')
  assert.equal(h.year, 2026)
  assert.equal(table[h.position - 1].clubId, 'hun-1')
  assert.deepEqual(h.champions, { league: champion(end.fixtures, 'hun'), cup: cupWinner(end.fixtures, 'cup', 'hun'), euro: cupWinner(end.fixtures, 'euro') })
  assert.deepEqual(h.titles, ['league', 'cup', 'euro'].filter((k) => h.champions[k] === 'hun-1'))
  assert.ok(h.prizes > 0)
  assert.equal(end.finance.opening + end.finance.ledger.reduce((s, e) => s + e.amount, 0), end.clubs['hun-1'].budget)
})

test('עונה חדשה: לוח נקי, אירופה לאלופות ולפיינליסטיות, נוער ויומן חדשים', () => {
  assert.equal(next.year, 2027)
  assert.equal(next.date, '2027-09-11')
  assert.ok(next.fixtures.every((f) => f.result === null))
  const euro = new Set(next.fixtures.filter((f) => f.comp === 'euro').flatMap((f) => [f.home, f.away]))
  const expected = LEAGUES.flatMap((l) => finalRanking(end, l.id).slice(0, 2))
  assert.deepEqual([...euro].sort(), expected.sort())
  assert.ok(['u18', 'u16'].every((k) => Object.keys(next.youth.tables[k]).length === 0))
  assert.equal(next.history.length, 1)
  assert.equal(next.finance.opening, end.clubs['hun-1'].budget)
  for (const c of Object.values(next.clubs)) assert.ok(Math.abs(c.prestige - end.clubs[c.id].prestige) <= 2)
  parseImport(JSON.stringify({ career: next }))
})

test('עונה חדשה: גיל עולה, פורשים יוצאים, כל סגל חוקי והסטטיסטיקה מתאפסת', () => {
  let gone = 0
  for (const p of Object.values(end.players)) {
    const now = next.players[p.id]
    if (!now) gone++
    else {
      assert.equal(now.age, p.age + 1)
      assert.equal(now.season.apps, 0)
      assert.equal(now.stamina, 100)
    }
  }
  assert.ok(gone > 0)
  for (const id of Object.keys(next.clubs)) assert.ok(isLegalSquad(squadOf(next, id)), id)
  assert.ok(isValidLineup(next.lineup, squadOf(next, 'hun-1')))
  assert.ok(Object.values(next.players).every((p) => p.potential >= p.overall))
})

test('גיל: צעירים עולים, ותיקים יורדים ובעיקר בשחייה, פרישה מגיל 33', () => {
  const p = { ...squadOf(end, 'hun-1')[4], overall: 70, potential: 88 }
  const mean = (age) => {
    const rng = createRng(3)
    return Array.from({ length: 50 }, () => agePlayer({ ...p, age }, rng)).reduce((s, x) => s + x.attrs.power - p.attrs.power, 0) / 50
  }
  assert.ok(mean(19) > 1)
  assert.ok(mean(33) < -1)
  const old = agePlayer({ ...p, age: 34 }, createRng(1))
  assert.ok(p.attrs.speed - old.attrs.speed > p.attrs.power - old.attrs.power)
  assert.equal(retireChance(32, 80), 0)
  assert.ok(retireChance(33, 70) > 0 && retireChance(37, 70) > retireChance(34, 70))
  assert.equal(retireChance(40, 90), 1)
})

test('מעבר עונה רק בסיום, פעם אחת, וסגל שהתרוקן מושלם', () => {
  const mid = playDay(make())
  assert.equal(startNextSeason(mid), mid)
  // קודם מחליטים על כל מי שמגיע ל-19 בנוער
  const waiting = { slot: 1, career: end }
  assert.ok(graduates(end).length > 0)
  assert.equal(gameReducer(waiting, { type: 'NEXT_SEASON', year: 2026 }), waiting)
  const decided = gameReducer(waiting, { type: 'RELEASE_YOUTH', playerIds: graduates(end).map((p) => p.id) })
  const state = gameReducer(decided, { type: 'NEXT_SEASON', year: 2026 })
  assert.equal(state.career.year, 2027)
  assert.equal(gameReducer(state, { type: 'NEXT_SEASON', year: 2026 }), state)

  const old = structuredClone(end)
  for (const p of squadOf(old, 'hun-1')) p.age = 41
  const fresh = startNextSeason(old)
  assert.equal(squadOf(fresh, 'hun-1').length, 15) // אצל המשתמש משלימים רק עד המינימום
  assert.ok(isLegalSquad(squadOf(fresh, 'hun-1')))
  parseImport(JSON.stringify({ career: fresh }))
})

test('שלוש עונות ברצף נשארות תקינות', () => {
  let c = next
  for (let i = 0; i < 2; i++) c = startNextSeason(playSeason(c))
  assert.equal(c.year, 2029)
  assert.equal(c.history.length, 3)
  assert.equal(Object.keys(c.clubs).length, 64)
  parseImport(JSON.stringify({ career: c }))
})
