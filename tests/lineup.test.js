// ניקוי ההרכב ושיבוץ מחדש
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SLOTS } from '../src/data/positions.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { emptySlots, fullLineup, healthyLineup, isLegalLineup, isValidLineup, lineupIds, placePlayer, repairLineup, swapPlayers } from '../src/world/lineup.js'
import { clubReport } from '../src/world/scouting.js'
import { make, mine, valid, withStaff } from './helpers.js'

const act = (career, action) => gameReducer({ slot: 1, career }, action).career
const base = make()
const old = base.lineup.starters
const cleared = act(base, { type: 'CLEAR_LINEUP' })
const place = (c, slot, playerId) => act(c, { type: 'PLACE_PLAYER', slot, playerId })

test('ניקוי: 7 המשבצות ריקות, הספסל נשאר, והשמירה תקינה', () => {
  assert.deepEqual(emptySlots(cleared.lineup), SLOTS)
  assert.deepEqual(cleared.lineup.bench, base.lineup.bench)
  assert.ok(isLegalLineup(cleared.lineup, mine(cleared)) && !isValidLineup(cleared.lineup, mine(cleared)))
  assert.deepEqual(valid(cleared).lineup, cleared.lineup)
  assert.deepEqual(emptySlots(base.lineup), [])
  assert.deepEqual(act(cleared, { type: 'CLEAR_LINEUP' }).lineup, cleared.lineup)
})

test('שיבוץ אחד-אחד: כל שלב נשמר, ואחרי השביעי ההרכב מלא וחוקי', () => {
  let c = cleared
  for (const [i, slot] of SLOTS.entries()) {
    c = place(c, slot, old[slot])
    assert.equal(emptySlots(c.lineup).length, SLOTS.length - 1 - i)
    valid(c)
  }
  assert.deepEqual(c.lineup.starters, old)
  assert.ok(isValidLineup(c.lineup, mine(c)))
  assert.deepEqual([...c.lineup.bench].sort(), [...base.lineup.bench].sort())
})

test('שחקן מהספסל שעלה לפתוח: הספסל מושלם מהטובים שנותרו', () => {
  const sub = mine(base).find((p) => base.lineup.bench.includes(p.id) && p.position === 'LW') ?? mine(base).find((p) => base.lineup.bench.includes(p.id) && p.position !== 'GK')
  let c = place(cleared, 'LW', sub.id)
  assert.equal(c.lineup.starters.LW, sub.id)
  assert.equal(c.lineup.bench.length, 7)
  for (const slot of SLOTS.filter((s) => s !== 'LW')) c = place(c, slot, old[slot])
  assert.ok(isValidLineup(c.lineup, mine(c)))
  assert.equal(c.lineup.bench.length, 8)
  assert.ok(c.lineup.bench.includes(old.LW))
})

test('שיבוץ לא חוקי לא משנה דבר', () => {
  const field = old.CF
  for (const [slot, id] of [['GK', field], ['CF', old.GK], ['CF', 'nope'], ['XX', field], ['__proto__', field], ['CF', 'hun-1-p2']]) assert.equal(place(cleared, slot, id), cleared, `${slot} ${id}`)
  assert.equal(place(base, 'CF', base.lineup.bench[0]), base) // המשבצת תפוסה
  const squad = mine(base).map((p) => (p.id === field ? { ...p, injury: { type: 'sprain', days: 20 } } : p))
  assert.equal(placePlayer(cleared.lineup, 'CF', field, squad), null)
})

test('שחקן שכבר משובץ עובר למשבצת אחרת, והקודמת מתרוקנת', () => {
  const c = place(place(cleared, 'LW', old.LW), 'LD', old.LW)
  assert.equal(c.lineup.starters.LD, old.LW)
  assert.equal(c.lineup.starters.LW, null)
  valid(c)
})

test('הרכב לא גמור: מכירה או פציעה מפנות משבצת, ושום משבצת לא מתמלאת לבד', () => {
  const c = place(place(cleared, 'GK', old.GK), 'CF', old.CF)
  const gone = mine(c).filter((p) => p.id !== old.CF)
  const after = repairLineup(c.lineup, gone)
  assert.equal(after.starters.GK, old.GK)
  assert.equal(emptySlots(after).length, 6)
  assert.ok(!lineupIds(after).includes(old.CF))
  const hurt = mine(c).map((p) => (p.id === old.GK ? { ...p, injury: { type: 'sprain', days: 10 } } : p))
  assert.deepEqual(emptySlots(healthyLineup(c.lineup, hurt)).length, 6)
  assert.ok(isLegalLineup(healthyLineup(c.lineup, hurt), hurt))
  assert.deepEqual(repairLineup(c.lineup, mine(c)), c.lineup)
  // הרכב מלא, לעומת זאת, מתוקן לבד כמו תמיד
  assert.ok(isValidLineup(repairLineup(base.lineup, mine(base).filter((p) => p.id !== old.CF)), gone))
})

test('החלפה בהרכב לא גמור, ותצוגות שמשלימות אותו רק לחישוב', () => {
  const c = place(cleared, 'CF', old.CF)
  const [a] = c.lineup.bench.filter((id) => base.players[id].position !== 'GK')
  const swapped = swapPlayers(c.lineup, old.CF, a, mine(c))
  assert.equal(swapped.starters.CF, a)
  assert.equal(emptySlots(swapped).length, 6)
  const full = fullLineup(c.lineup, mine(c))
  assert.ok(isValidLineup(full, mine(c)))
  assert.equal(full.starters.CF, old.CF)
  assert.equal(fullLineup(base.lineup, mine(base)), base.lineup)
  assert.equal(clubReport(cleared, base.clubId).starters.length, 0)
  const staffed = withStaff(cleared, { analyst: 5 })
  assert.ok(clubReport(staffed, 'isr-2').insights.length >= 1)
})
