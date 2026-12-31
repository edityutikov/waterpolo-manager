// יחידות אימון וקצב ההתקדמות
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TRAINING_FOCUSES } from '../src/data/labels.js'
import { FOCUS_IDS, MAX_SESSIONS, MIN_SESSIONS, defaultUnits, noUnits, returns, trimUnits, unitsFor, unitsUsed } from '../src/data/training.js'
import { createUserMatch } from '../src/engine/createMatch.js'
import { zonalEdge } from '../src/engine/rules.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { createRng } from '../src/world/rng.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { DRILLS, trainPlayer, trainWeek } from '../src/world/training.js'
import { make, mine, playSeason, valid, kickoff } from './helpers.js'

const act = (career, action) => gameReducer({ slot: 1, career }, action).career
const mean = (list) => list.reduce((s, x) => s + x, 0) / list.length

test('10 נושאים, כולל סנטר (משחק 2 מטר) והגנה אזורית', () => {
  assert.equal(TRAINING_FOCUSES.length, 10)
  assert.deepEqual(TRAINING_FOCUSES.map((f) => f.id), FOCUS_IDS)
  assert.ok(FOCUS_IDS.includes('center') && FOCUS_IDS.includes('zonal'))
  assert.match(TRAINING_FOCUSES.find((f) => f.id === 'center').name, /סנטר/)
  assert.equal(DRILLS.zonal, 'zonal')
})

test('חלוקה: 2 יחידות לאימון, +/- רק עד הסך, ואפשר להשאיר יחידות פנויות', () => {
  assert.deepEqual([unitsFor(MIN_SESSIONS), unitsFor(6), unitsFor(MAX_SESSIONS)], [6, 12, 20])
  const c = make()
  assert.equal(unitsUsed(c.training.units), 12)
  const change = (x, focus, by) => act(x, { type: 'CHANGE_UNITS', focus, by })
  assert.equal(change(c, 'center', 1), c) // הכול כבר שובץ
  const less = change(c, 'shooting', -1)
  assert.equal(unitsUsed(less.training.units), 11)
  valid(less)
  const moved = change(less, 'center', 1)
  assert.deepEqual([moved.training.units.shooting, moved.training.units.center], [1, 1])
  assert.equal(change(c, 'center', -1), c) // לא יורדים מאפס
  for (const [focus, by] of [['x', 1], ['shooting', 2], ['shooting', -3], ['shooting', '1'], ['toString', -1]]) assert.equal(change(less, focus, by), less)
})

test('הפחתת אימונים מורידה את העודף מהנושאים הגדולים, והוספה משאירה יחידות פנויות', () => {
  const c = make()
  const less = act(c, { type: 'SET_SESSIONS', sessions: 3 })
  assert.equal(unitsUsed(less.training.units), 6)
  assert.deepEqual(FOCUS_IDS.filter((id) => less.training.units[id] > 0), FOCUS_IDS.filter((id) => c.training.units[id] > 0))
  valid(less)
  const more = act(less, { type: 'SET_SESSIONS', sessions: 10 })
  assert.deepEqual(more.training.units, less.training.units)
  assert.deepEqual(trimUnits({ ...noUnits(), shooting: 9, center: 3 }, 6), { ...noUnits(), shooting: 3, center: 3 })
  assert.deepEqual(trimUnits(defaultUnits(), 20), defaultUnits())
})

test('היחידות מחלקות את השיפור: יחידה פנויה לא תורמת, ותשואה פוחתת למעלה', () => {
  const p = { ...mine(make()).find((x) => x.position === 'CF'), age: 18, overall: 65, potential: 90 }
  p.attrs = Object.fromEntries(Object.keys(p.attrs).map((k) => [k, 65]))
  const grow = (shares, player = p) => trainPlayer(player, shares, createRng(2), 20).attrs
  const gain = (attrs, from = p) => Object.keys(attrs).reduce((s, k) => s + attrs[k] - from.attrs[k], 0)
  assert.equal(gain(grow({})), 0)
  assert.ok(gain(grow({ shooting: 0.5 })) < gain(grow({ shooting: 1 })))
  // סנטר מתחזק באימון סנטר, ושחקן אחר לומד למסור פנימה
  assert.ok(grow({ center: 1 }).strength > 65)
  const wing = { ...p, position: 'LW' }
  assert.equal(grow({ center: 1 }, wing).strength, 65)
  assert.ok(grow({ center: 1 }, wing).passing > 65)
  assert.ok(grow({ zonal: 1 }).blocking > 65)
  assert.deepEqual([returns(60), returns(80), returns(99)], [1, 1, 0.05])
  assert.ok(returns(84) > returns(88) && returns(88) > returns(94))
})

test('מד "אזורית": עולה באימון, ונותן עד 10% יתרון', () => {
  let c = kickoff(make())
  c = { ...c, training: { ...c.training, units: { ...noUnits(), zonal: 4 } } }
  for (let i = 0; i < 22; i++) c = trainWeek(c)
  assert.ok(c.training.zonal > 72, `${c.training.zonal}`)
  const m = createUserMatch(c)
  assert.equal(m.teams[m.userTeam].zonal, c.training.zonal)
  assert.deepEqual([zonalEdge(50), zonalEdge(100)], [0, 0.1])
})

test('עונה אחת: צעירים 2 עד 4, בשלים עד 1, ותכונה בודדת לא מתנפחת', () => {
  const start = make({ seed: 7 })
  const end = playSeason(start)
  const young = []
  const adult = []
  const best = []
  const loaned = [] // מושאל שמשחק מתאמן בקצב של עד פי 1.75, ולכן יש לו תקרה משלו
  for (const p of Object.values(start.players)) {
    const now = end.players[p.id]
    if (!now) continue
    const gain = now.overall - p.overall
    if (p.age <= 21) young.push(gain)
    else if (p.age <= 27) adult.push(gain)
    ;(now.loan ? loaned : best).push(Math.max(...Object.keys(p.attrs).map((k) => now.attrs[k] - p.attrs[k])))
  }
  assert.ok(mean(young) > 1.2 && mean(young) < 3.5, `${mean(young)}`)
  assert.ok(mean(adult) >= 0 && mean(adult) < 1, `${mean(adult)}`)
  assert.ok(Math.max(...best) <= 8.5, `${Math.max(...best)}`)
  assert.ok(Math.max(...loaned) <= 11, `${Math.max(...loaned)}`)
})

test('ארבע עונות: ממוצע הליגה יציב, ומספר הכוכבים לא מתנפח', () => {
  let c = make({ seed: 11 })
  const league = () => {
    const list = Object.values(c.players).map((p) => p.overall)
    return { mean: mean(list), stars: list.filter((x) => x >= 85).length }
  }
  const first = league()
  for (let y = 0; y < 4; y++) c = startNextSeason(playSeason(c))
  const last = league()
  valid(c)
  assert.ok(Math.abs(last.mean - first.mean) <= 1.2, `${first.mean} ${last.mean}`)
  assert.ok(last.stars >= 25 && last.stars <= 60, `${last.stars}`)
})
