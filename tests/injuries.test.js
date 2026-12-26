import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MAX_SESSIONS, MIN_SESSIONS, loadLevel, loadOf } from '../src/data/training.js'
import { createUserMatch } from '../src/engine/createMatch.js'
import { runHeadless } from '../src/engine/matchEngine.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { healWeek, rollInjuries, weeksText } from '../src/world/injuries.js'
import { autoLineup, isValidLineup, lineupIds, matchSquad, repairLineup, swapPlayers } from '../src/world/lineup.js'
import { quickSim } from '../src/world/quickSim.js'
import { createRng } from '../src/world/rng.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { MIN_FIT, hasEnoughFit, isFit, squadOf } from '../src/world/squads.js'
import { trainPlayer, trainWeek } from '../src/world/training.js'
import { sellBlock } from '../src/world/transfers.js'
import { make, mine, playDay, playSeason, valid } from './helpers.js'

const hurt = (c, ids, weeks = 2) => {
  const players = { ...c.players }
  for (const id of ids) players[id] = { ...players[id], injury: { type: 'finger', weeks } }
  const next = { ...c, players }
  return { ...next, lineup: repairLineup(c.lineup, squadOf(next, c.clubId)) }
}
const act = (career, action) => gameReducer({ slot: 1, career }, action).career

test('עומס: יותר אימונים = יותר התקדמות וסיכון, פחות התאוששות ומורל', () => {
  for (let n = MIN_SESSIONS; n < MAX_SESSIONS; n++) {
    const [a, b] = [loadOf(n), loadOf(n + 1)]
    assert.ok(b.progress > a.progress && b.risk > a.risk && b.recovery < a.recovery && b.morale <= a.morale)
  }
  assert.deepEqual([3, 4, 5, 6, 7, 8, 9, 10].map((n) => loadLevel(n).name), ['קל', 'קל', 'רגיל', 'רגיל', 'אינטנסיבי', 'אינטנסיבי', 'קיצוני', 'קיצוני'])

  const c = make()
  assert.equal(act(c, { type: 'SET_SESSIONS', sessions: 9 }).training.sessions, 9)
  for (const bad of [2, 11, 5.5, '6', undefined]) assert.equal(act(c, { type: 'SET_SESSIONS', sessions: bad }), c)

  const at = (sessions) => {
    const next = playDay(act(c, { type: 'SET_SESSIONS', sessions }))
    const starter = next.players[c.lineup.starters.LW]
    return { ...starter, drill: trainWeek({ ...c, training: { ...c.training, focus: 'mandown', sessions } }).training.mandown }
  }
  const [low, high] = [at(3), at(10)]
  assert.ok(low.stamina > high.stamina && low.morale > high.morale && low.drill < high.drill)
  const young = { ...mine(c).find((p) => p.position === 'LW'), age: 18, potential: 95 }
  const power = (progress) => trainPlayer(young, 'shooting', createRng(1), progress).attrs.power
  assert.ok(power(1.42) > power(0.6))
})

test('פציעות: גם בסיכון מרבי נשארים 13 כשירים ושוער כשיר בכל קבוצה', () => {
  const start = make()
  const c = rollInjuries(start, 'x', () => 1)
  let total = 0
  for (const id of Object.keys(c.clubs)) {
    const squad = squadOf(c, id)
    const fit = squad.filter(isFit)
    total += squad.length - fit.length
    assert.ok(hasEnoughFit(fit), id)
    assert.ok(squad.filter((p) => p.injury).every((p) => p.injury.weeks >= 1 && p.injury.weeks <= 3))
  }
  assert.ok(total > 200, `${total}`)
  assert.ok(c.inbox.some((m) => m.kind === 'injury'))
  // סיבוב נוסף לא עובר את הרצפה
  const twice = rollInjuries({ ...c, day: 3 }, 'x', () => 1)
  for (const id of Object.keys(twice.clubs)) assert.ok(squadOf(twice, id).filter(isFit).length >= MIN_FIT)
})

test('פצוע יוצא מהטופס, לא ניתן לשיבוץ, והספסל מתקצר בלי שוער מחליף', () => {
  const c = make()
  const { CF, GK } = c.lineup.starters
  const outside = mine(c).filter((p) => !lineupIds(c.lineup).includes(p.id)).map((p) => p.id)
  const now = hurt(c, [CF, GK, ...outside])
  assert.ok(isValidLineup(now.lineup, mine(now)))
  assert.equal(lineupIds(now.lineup).length, 13)
  assert.equal(now.lineup.bench.length, 6)
  assert.notEqual(now.lineup.starters.GK, GK)
  for (const id of [CF, GK, ...outside]) assert.ok(!lineupIds(now.lineup).includes(id))
  assert.equal(swapPlayers(now.lineup, now.lineup.starters.CF, CF, mine(now)), null)
  valid(now)

  const m = createUserMatch(now)
  assert.equal(m.teams[m.userTeam].roster.length, 13)
  const squad = mine(now)
  const side = { club: c.clubs[c.clubId], players: matchSquad(squad, now.lineup), lineup: now.lineup, tactics: c.tactics }
  assert.equal(runHeadless({ home: side, away: side, seed: 4 }).phase, 'finished')
  assert.ok(quickSim(squad, squadOf(now, 'isr-2'), 1).home >= 0)
})

test('החלמה: שבוע יורד בכל סוף שבוע, והמחלים חוזר רק למקום פנוי', () => {
  assert.deepEqual([1, 2, 3].map(weeksText), ['שבוע', 'שבועיים', '3 שבועות'])
  const c = make()
  const { CF } = c.lineup.starters
  const now = hurt(c, [CF], 2)
  const one = healWeek(now)
  assert.equal(one.players[CF].injury.weeks, 1)
  const done = healWeek(one)
  assert.equal(done.players[CF].injury, null)
  assert.match(done.inbox[0].text, /החלים/)
  // הספסל כבר מלא: ההרכב נשאר כמו שהוא
  assert.deepEqual(repairLineup(done.lineup, mine(done)), done.lineup)
  // ספסל קצר: המחלים ממלא את המקום
  const outside = mine(c).filter((p) => !lineupIds(c.lineup).includes(p.id)).map((p) => p.id)
  const short = hurt(c, [CF, ...outside], 1)
  assert.equal(short.lineup.bench.length, 7)
  const healed = healWeek(short)
  const lineup = repairLineup(short.lineup, mine(healed))
  assert.equal(lineup.bench.length, 8)
  assert.deepEqual(lineup.starters, short.lineup.starters)
})

test('מכירה נחסמת כשהיא תשאיר פחות מ-13 כשירים או בלי שוער כשיר', () => {
  const c = make()
  const field = mine(c).filter((p) => p.position !== 'GK')
  const now = hurt(c, field.slice(0, 4).map((p) => p.id))
  assert.match(sellBlock(now, now.players[field[6].id]), /13 כשירים/)
  assert.equal(sellBlock(now, now.players[field[0].id]), null) // פצוע אפשר למכור
})

test('עונה בעומס קיצוני: השמירה תקינה בכל מועד, יש יותר פציעות, והפגרה מרפאת', () => {
  const season = (sessions) => {
    let count = 0
    const end = playSeason(act(make({ seed: 5 }), { type: 'SET_SESSIONS', sessions }), (c) => {
      assert.ok(isValidLineup(c.lineup, mine(c)))
      assert.ok(hasEnoughFit(mine(c).filter(isFit)))
      count += mine(c).filter((p) => p.injury).length
      if (sessions === 10) valid(c)
    })
    return { end, count }
  }
  const extreme = season(10)
  assert.ok(extreme.count > season(3).count)
  const next = startNextSeason(extreme.end)
  assert.ok(Object.values(next.players).every(isFit))
  assert.equal(next.lineup.bench.length, 8)
  assert.deepEqual(Object.keys(autoLineup(mine(next)).starters).length, 7)
  valid(next)
})
