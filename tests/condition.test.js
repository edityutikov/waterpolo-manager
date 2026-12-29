// רעננות וכושר משחק: שני מדדים שמשפיעים על דברים שונים ומתנהגים אחרת לאורך זמן
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { noUnits } from '../src/data/training.js'
import { createUserMatch } from '../src/engine/createMatch.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { PHYSICAL, foulFactor, freshFactor, injuryFactor, playSharpness, restSharpness, sharpFactor, summerSharpness, tiringFactor, trainingFloor } from '../src/world/condition.js'
import { slotScore, teamStrength } from '../src/world/lineup.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { conditionOf } from '../src/world/training.js'
import { make, mine, playDay, playSeason, playUntil, valid, at, kickoff } from './helpers.js'

const mean = (list) => list.reduce((s, x) => s + x, 0) / list.length

test('ההשפעות: מלאות מעל הסף, ונחלשות מתחתיו', () => {
  for (const f of [freshFactor, sharpFactor]) {
    assert.equal(f(100), 1)
    assert.ok(f(0) < f(40) && f(40) < f(60) && f(60) < 1)
  }
  assert.deepEqual([freshFactor(70), sharpFactor(85)], [1, 1])
  assert.equal(tiringFactor(90), 1)
  assert.ok(tiringFactor(50) > 1.1)
  assert.deepEqual([foulFactor(80), injuryFactor(80)], [1, 1])
  assert.ok(foulFactor(20) > 1.3 && injuryFactor(20) > 1.3)
  assert.deepEqual([...PHYSICAL].sort(), ['endurance', 'reach', 'speed', 'strength'])
})

test('משחק מעלה כושר משחק, מנוחה מורידה עד הרצפה, ופציעה מורידה הלאה', () => {
  assert.ok(playSharpness(60, 22 * 60) > playSharpness(60, 8 * 60) && playSharpness(60, 8 * 60) > 60)
  assert.equal(playSharpness(60, 0), 60)
  assert.equal(playSharpness(100, 1920), 100)
  const rest = (sharpness, injury = null, days = 7) => restSharpness({ sharpness, injury }, days, 62)
  assert.equal(rest(90), 87.5)
  assert.equal(rest(63), 62)
  assert.equal(rest(50), 53)
  assert.equal(rest(60), 62)
  assert.equal(rest(60, { days: 20 }), 55)
  assert.equal(rest(21, { days: 20 }), 20)
  assert.equal(rest(12, { days: 20 }), 12) // לא עולה בזכות פציעה
  assert.deepEqual([summerSharpness(100), summerSharpness(50)], [60, 50])
})

test('הרצפה: עולה עם עומס, אימון פיזי ומאמן כושר, ותמיד בין 60 ל-70', () => {
  assert.equal(trainingFloor(6, 0, 0), 62)
  assert.ok(trainingFloor(6, 1, 0) > trainingFloor(6, 0, 0) && trainingFloor(6, 0, 5) > trainingFloor(6, 0, 0))
  assert.deepEqual([trainingFloor(3, 0, 0), trainingFloor(10, 1, 5)], [60.2, 70])
  const c = make()
  const plan = (units) => conditionOf({ ...c, training: { ...c.training, units: { ...noUnits(), ...units } } })
  const [physical, tactical] = [plan({ strength: 6, swimming: 6 }), plan({ tactics: 12 })]
  assert.ok(physical.floor > tactical.floor && physical.recovery < tactical.recovery)
})

test('לאורך עונה: מי שמשחק חד ממי שיושב בחוץ, והערכים תמיד בטווח', () => {
  const start = make()
  assert.ok(Object.values(start.players).every((p) => p.sharpness === 57))
  const c = playUntil(start, at(start, 'winter'))
  valid(c)
  // בכל הקבוצות: מי ששיחק כמעט תמיד מול מי שכמעט לא שיחק
  const of = (test) => mean(Object.values(c.players).filter((p) => !p.injury && test(p.season.apps)).map((p) => p.sharpness))
  const [regular, outside] = [of((apps) => apps >= 9), of((apps) => apps <= 2)]
  assert.ok(regular > outside + 8, `${regular} ${outside}`)
  const end = playSeason(c, (x) => Object.values(x.players).forEach((p) => assert.ok(p.sharpness >= 20 && p.sharpness <= 100 && p.stamina >= 0 && p.stamina <= 100)))
  const next = startNextSeason(end)
  const open = mean(Object.values(next.players).map((p) => p.sharpness))
  assert.ok(open > 50 && open < 60, `${open}`)
  valid(next)
})

test('משחק חי שנגמר: מי ששיחק עולה בכושר משחק ויורד ברעננות, ומי שלא שיחק לא', () => {
  const c = kickoff(make())
  const m = createUserMatch(c)
  for (let i = 0; i < 60000 && m.phase !== 'finished'; i++) {
    if (m.awaiting) m.resume()
    m.step()
  }
  const result = m.result()
  const next = gameReducer({ slot: 1, career: c }, { type: 'FINISH_DAY', date: c.date, result }).career
  assert.ok(next.date > c.date)
  valid(next)
  const field = mine(c).filter((p) => p.position !== 'GK' && result.players[p.id]?.played)
  assert.ok(mean(field.map((p) => result.players[p.id].stamina)) < mean(field.map((p) => p.stamina)) - 10)
  for (const p of mine(next).filter((x) => !x.injury)) {
    const stat = result.players[p.id]
    if (stat?.seconds > 600) assert.ok(p.sharpness > 60, `${p.sharpness}`)
    if (!stat?.played) assert.ok(p.sharpness <= 63, `${p.sharpness}`)
  }
})

test('המשחק החי משתמש בשניהם: רעננות יורדת, וכושר המשחק מתעדכן אחרי המשחק', () => {
  const c = kickoff(make())
  const m = createUserMatch(c)
  const roster = m.teams[m.userTeam].roster
  assert.ok(roster.every((p) => p.sharpness === 57 && p.stamina === c.players[p.id].stamina))
  const after = playDay(c)
  const starter = after.players[c.lineup.starters.CF]
  assert.ok(starter.sharpness > 57)
  // חוזק הקבוצה והבחירה בהרכב
  const [p] = mine(c)
  assert.ok(slotScore({ ...p, sharpness: 90 }, p.position) > slotScore({ ...p, sharpness: 40 }, p.position))
  const strength = (sharpness) => teamStrength(mine(c).map((x) => ({ ...x, sharpness })), c.lineup).overall
  assert.ok(strength(90) > strength(50))
})
