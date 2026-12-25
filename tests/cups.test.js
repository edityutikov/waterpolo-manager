import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LEAGUES } from '../src/data/leagues.js'
import { CUP_FINAL, cupRun, cupStageSize, cupWinner, drawGroups, groupTables, isKnockout, winnerOf } from '../src/world/cups.js'
import { quickSim } from '../src/world/quickSim.js'
import { squadOf } from '../src/world/squads.js'
import { make, playSeason } from './helpers.js'

const start = make()
const end = playSeason(start)
const stage = (c, comp, round, leagueId = null) => c.fixtures.filter((f) => f.comp === comp && f.round === round && f.leagueId === leagueId)
const teams = (list) => list.flatMap((f) => [f.home, f.away])

test('גביע: סיבוב מקדים ב-10 קבוצות, פטור לשתי הבכירות ב-6', () => {
  assert.deepEqual(teams(stage(start, 'cup', 0, 'isr')).sort(), start.seeds.isr.slice(6).sort())
  assert.equal(stage(start, 'cup', 0, 'hun').length, 0)
  assert.equal(stage(start, 'cup', 1, 'hun').length, 4)
  assert.deepEqual(teams(stage(start, 'cup', 1, 'mne')).sort(), start.seeds.mne.slice(2).sort())
  for (const top of end.seeds.mne.slice(0, 2)) assert.ok(teams(stage(end, 'cup', 2, 'mne')).includes(top))
})

test('גביע: רק מנצחות עולות, ויש זוכה אחת בכל ליגה', () => {
  for (const l of LEAGUES) {
    const n = end.seeds[l.id].length
    for (let s = 1; s <= CUP_FINAL; s++) {
      const now = teams(stage(end, 'cup', s, l.id))
      assert.equal(now.length, cupStageSize(n, s) * 2)
      assert.equal(new Set(now).size, now.length)
      for (const w of stage(end, 'cup', s - 1, l.id).map(winnerOf)) assert.ok(now.includes(w))
    }
    const winner = cupWinner(end.fixtures, 'cup', l.id)
    assert.equal(end.clubs[winner].leagueId, l.id)
    assert.equal(cupRun(end.fixtures, 'cup', winner), 'זוכה')
  }
})

test('תיקו בנוקאאוט מוכרע בפנדלים, ובליגה ובבתים נשאר תיקו', () => {
  for (const f of end.fixtures) {
    if (isKnockout(f) && f.result.home === f.result.away) assert.notEqual(f.result.shootout[0], f.result.shootout[1])
    else assert.equal(f.result.shootout, null)
  }
  const [a, b] = [squadOf(start, 'hun-1'), squadOf(start, 'hun-2')]
  let ties = 0
  for (let seed = 0; seed < 200; seed++) {
    const r = quickSim(a, b, seed, { knockout: true, neutral: true })
    if (r.home !== r.away) continue
    ties++
    assert.ok([a, b].flat().some((p) => p.id.startsWith(winnerOf({ home: 'hun-1', away: 'hun-2', result: r }))))
    assert.notEqual(r.shootout[0], r.shootout[1])
  }
  assert.ok(ties > 0)
})

test('ליגת האלופות: שתי הבכירות מכל ליגה, 4 בתים בלי שתי קבוצות מאותה מדינה', () => {
  const groups = drawGroups(start)
  assert.deepEqual(groups.flat().sort(), LEAGUES.flatMap((l) => start.seeds[l.id].slice(0, 2)).sort())
  assert.ok(groups.flat().includes('isr-1') && groups.flat().includes('isr-2'))
  for (const g of groups) assert.equal(new Set(g.map((id) => start.clubs[id].leagueId)).size, 4)
  for (let r = 0; r < 3; r++) assert.equal(new Set(teams(stage(start, 'euro', r))).size, 16)
})

test('ליגת האלופות: שתיים עולות מכל בית, פיינל-פור וזוכה', () => {
  const tables = groupTables(end.fixtures)
  assert.ok(tables.every((t) => t.length === 4 && t.every((r) => r.played === 3)))
  assert.deepEqual(teams(stage(end, 'euro', 3)).sort(), tables.flatMap((t) => t.slice(0, 2).map((r) => r.clubId)).sort())
  assert.deepEqual([4, 2, 1], [3, 4, 5].map((s) => stage(end, 'euro', s).length))
  assert.ok(stage(end, 'euro', 4).every((f) => f.neutral))
  assert.equal(cupRun(end.fixtures, 'euro', cupWinner(end.fixtures, 'euro')), 'זוכה')
  assert.equal(cupRun(end.fixtures, 'euro', 'isr-9'), null)
})
