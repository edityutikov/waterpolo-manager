import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLUBS } from '../src/data/clubs.js'
import { LEAGUES } from '../src/data/leagues.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { listSaves, loadCareer, parseImport, saveCareer } from '../src/state/saves.js'
import { createCareer, leagueClubIds, squadOf, userFixture } from '../src/world/generateWorld.js'
import { isValidLineup, swapPlayers } from '../src/world/lineup.js'
import { quickSim } from '../src/world/quickSim.js'
import { computeStandings, topScorers } from '../src/world/standings.js'

const make = (extra) => createCareer({ seed: 42, managerName: 'אדי', clubId: 'isr-1', ...extra })
const base = make()
const memory = () => {
  const map = new Map()
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) }
}

test('8 ליגות, 8 קבוצות בכל אחת, 13 שחקנים עם 2 שוערים', () => {
  assert.equal(LEAGUES.length, 8)
  assert.equal(CLUBS.length, 64)
  for (const l of LEAGUES) assert.equal(leagueClubIds(base, l.id).length, 8)
  for (const c of CLUBS) {
    const squad = squadOf(base, c.id)
    assert.equal(squad.length, 13)
    assert.equal(squad.filter((p) => p.position === 'GK').length, 2)
    assert.equal(new Set(squad.map((p) => p.number)).size, 13)
    assert.equal(new Set(squad.map((p) => p.name)).size, 13)
    for (const p of squad) assert.ok(p.age >= 17 && p.age <= 36 && p.potential >= p.overall && p.overall <= 99)
  }
})

test('אותו seed יוצר אותו עולם, seed אחר יוצר עולם אחר', () => {
  assert.deepEqual(make(), base)
  assert.notDeepEqual(createCareer({ seed: 43, managerName: 'אדי', clubId: 'isr-1' }).players, base.players)
})

test('לוח: כל זוג נפגש פעמיים, בית וחוץ, ומשחק אחד לקבוצה במחזור', () => {
  for (const l of LEAGUES) {
    const fx = base.fixtures.filter((f) => f.leagueId === l.id)
    assert.equal(fx.length, 56)
    assert.equal(new Set(fx.map((f) => `${f.home}>${f.away}`)).size, 56)
    for (let r = 0; r < 14; r++) {
      const ids = fx.filter((f) => f.round === r).flatMap((f) => [f.home, f.away])
      assert.equal(new Set(ids).size, 8)
    }
  }
})

test('הרכב: שוער מתחלף רק עם שוער', () => {
  const squad = squadOf(base, 'isr-1')
  assert.ok(isValidLineup(base.lineup, squad))
  const { starters, bench } = base.lineup
  const benchField = bench.find((id) => base.players[id].position !== 'GK')
  const benchKeeper = bench.find((id) => base.players[id].position === 'GK')
  assert.equal(swapPlayers(base.lineup, starters.GK, benchField, squad), null)
  assert.equal(swapPlayers(base.lineup, starters.GK, benchKeeper, squad).starters.GK, benchKeeper)
  assert.equal(swapPlayers(base.lineup, starters.CF, benchField, squad).starters.CF, benchField)
})

test('עונה שלמה: 14 מחזורים, טבלאות עקביות, אין מעבר למחזור 14', () => {
  let state = { slot: 1, career: base }
  while (state.career.round < 14) {
    const c = state.career
    const f = userFixture(c)
    const result = quickSim(squadOf(c, f.home), squadOf(c, f.away), 5 + c.round)
    state = gameReducer(state, { type: 'FINISH_ROUND', round: c.round, result })
    // שליחה כפולה של אותו מחזור לא מקדמת שוב
    assert.equal(gameReducer(state, { type: 'FINISH_ROUND', round: c.round, result }), state)
  }
  const { career } = state
  assert.ok(career.fixtures.every((f) => f.result))
  assert.equal(userFixture(career), undefined)
  for (const l of LEAGUES) {
    const ids = leagueClubIds(career, l.id)
    const fx = career.fixtures.filter((f) => f.leagueId === l.id)
    const table = computeStandings(ids, fx)
    assert.ok(table.every((r) => r.played === 14 && r.points === r.won * 3 + r.drawn))
    assert.equal(table.reduce((s, r) => s + r.gf - r.ga, 0), 0)
    const goals = fx.reduce((s, f) => s + f.result.home + f.result.away, 0)
    const scored = Object.values(career.players).filter((p) => ids.includes(p.clubId)).reduce((s, p) => s + p.season.goals, 0)
    assert.equal(scored, goals)
    assert.ok(topScorers(career.players, ids).length > 0)
  }
  for (const p of Object.values(career.players)) assert.ok(p.stamina >= 0 && p.stamina <= 100 && p.ratings.length <= 5)
  parseImport(JSON.stringify({ career }))
})

test('יצירת קבוצה מחליפה מועדון קיים', () => {
  const c = make({ clubId: 'isr-8', customClub: { replaceId: 'isr-8', name: 'כרישי הצפון', colors: ['#112233', '#ffffff'] } })
  assert.equal(c.clubs['isr-8'].name, 'כרישי הצפון')
  assert.equal(Object.keys(c.clubs).length, 64)
})

test('שמירה, טעינה, וקובץ פגום', () => {
  const store = memory()
  saveCareer(2, base, store)
  assert.deepEqual(loadCareer(2, store), base)
  assert.deepEqual(listSaves(store).map((s) => Boolean(s.empty)), [true, false, true])
  store.setItem('waterpolo-manager:save:3', '{"career":{}}')
  assert.equal(listSaves(store)[2].broken, true)

  const corrupt = (fn) => {
    const c = structuredClone(base)
    fn(c)
    return () => parseImport(JSON.stringify({ career: c }))
  }
  assert.throws(() => parseImport('לא json'))
  assert.throws(() => parseImport('null'))
  assert.throws(corrupt((c) => (c.version = 99)))
  assert.throws(corrupt((c) => (c.clubId = 'constructor')))
  assert.throws(corrupt((c) => (c.clubs['isr-1'].colors[0] = 'url(x)')))
  assert.throws(corrupt((c) => (c.players['isr-1-p1'].attrs.def = '80')))
  assert.throws(corrupt((c) => (c.lineup.starters.GK = c.lineup.starters.CF)))
  assert.throws(corrupt((c) => c.fixtures.pop()))
  assert.throws(corrupt((c) => (c.tactics.attack = 'x')))
})
