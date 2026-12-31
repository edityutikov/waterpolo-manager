// מתקנים: רמות פתיחה, שדרוג, בנייה והשפעה על אימון ונוער
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BUILD_WEEKS, FACILITY_COST, MAX_FACILITY, SUMMER_WEEKS, TRACK_IDS, UPKEEP } from '../src/data/facilities.js'
import { buildWeeks, facilityBill, facilityEffect, facilityLevel, startFacilities, startLevel, startUpgrade, upgradeBlock, upgradePlan, upgradeReserve, upkeepOf } from '../src/world/facilities.js'
import { payroll } from '../src/world/finance.js'
import { createRng } from '../src/world/rng.js'
import { staffBill } from '../src/world/staff.js'
import { conditionOf, trainWeek } from '../src/world/training.js'
import { intakeBonus, rollYouth, youthPlayers, youthWeek } from '../src/world/youth.js'
import { fresh, make, mine, rich, withStaff } from './helpers.js'

const at = (c, training, academy = training) => ({ ...c, facilities: { training: { level: training, weeksLeft: 0 }, academy: { level: academy, weeksLeft: 0 } } })
const budgetOf = (c) => c.clubs[c.clubId].budget
const withBudget = (c, budget) => ({ ...c, clubs: { ...c.clubs, [c.clubId]: { ...c.clubs[c.clubId], budget } } })
const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length
const base = at(rich(), 2)

test('רמות פתיחה לפי יוקרה: בישראל 1-2, אירופה החזקה 3-4, והענקיות עד 5', () => {
  const c = make()
  const levels = (filter) => Object.values(c.clubs).filter(filter).flatMap((club) => TRACK_IDS.map((id) => startLevel(club.prestige, id)))
  assert.ok(levels((x) => x.leagueId === 'isr').every((l) => l >= 1 && l <= 2))
  const strong = levels((x) => x.leagueId !== 'isr' && x.prestige >= 70 && x.prestige < 96)
  assert.ok(strong.length && strong.every((l) => l === 3 || l === 4))
  assert.deepEqual([startLevel(96, 'training'), startLevel(100, 'academy')], [5, 4])
  assert.deepEqual(startFacilities({ prestige: 56 }), { training: { level: 2, weeksLeft: 0 }, academy: { level: 2, weeksLeft: 0 } })
})

test('העולם נשאר ניטרלי: ממוצע קצב האימון של כל המועדונים הוא 1', () => {
  const c = { ...make(), facilities: undefined }
  const ids = Object.keys(c.clubs)
  assert.equal(ids.length, 64)
  const value = mean(ids.map((id) => facilityEffect(c, 'training', 'progress', id)))
  assert.ok(value >= 0.99 && value <= 1.01, `${value}`)
})

test('הרמה שלי נשמרת, ושל האחרים נגזרת מהיוקרה', () => {
  const c = at(make(), 5, 4)
  const other = Object.keys(c.clubs).find((id) => id !== c.clubId)
  assert.deepEqual([facilityLevel(c, 'training'), facilityLevel(c, 'academy')], [5, 4])
  assert.equal(facilityLevel(c, 'training', other), startLevel(c.clubs[other].prestige, 'training'))
  assert.equal(facilityLevel({ ...c, facilities: undefined }, 'training'), startLevel(c.clubs[c.clubId].prestige, 'training'))
})

test('שדרוג: עלות מהקופה הכללית, בלי לגעת בתקציב ההעברות', () => {
  assert.deepEqual(upgradePlan(base, 'training'), { from: 2, to: 3, cost: FACILITY_COST[3], weeks: BUILD_WEEKS[3], upkeep: UPKEEP[3], more: UPKEEP[3] - UPKEEP[2] })
  const next = startUpgrade(base, 'training')
  assert.equal(budgetOf(next), budgetOf(base) - FACILITY_COST[3])
  assert.equal(next.finance.transferBudget, base.finance.transferBudget)
  assert.deepEqual(next.finance.ledger.at(-1), { date: base.date, type: 'facility', amount: -FACILITY_COST[3], note: 'מתקני אימון, רמה 3' })
  assert.deepEqual(next.facilities.training, { level: 2, weeksLeft: BUILD_WEEKS[3] })
})

test('רזרבה: הקופה לא יורדת מתחת להוצאות של 4 שבועות', () => {
  const reserve = upgradeReserve(base)
  assert.equal(reserve, 4 * (payroll(base) + staffBill(base) + facilityBill(base)))
  const short = withBudget(base, FACILITY_COST[3] + reserve - 100)
  assert.match(upgradeBlock(short, 'training'), /חסרים \u2066€100\u2069/)
  assert.equal(startUpgrade(short, 'training'), short)
  const exact = withBudget(base, FACILITY_COST[3] + reserve)
  assert.equal(upgradeBlock(exact, 'training'), null)
  assert.equal(budgetOf(startUpgrade(exact, 'training')), reserve)
})

test('שני מסלולים יכולים להיבנות יחד, אבל רק שדרוג אחד בכל מסלול', () => {
  const one = startUpgrade(base, 'training')
  assert.match(upgradeBlock(one, 'training'), /בבנייה/)
  assert.equal(startUpgrade(one, 'training'), one)
  assert.equal(upgradeBlock(one, 'academy'), null)
  const both = startUpgrade(one, 'academy')
  assert.ok(TRACK_IDS.every((id) => both.facilities[id].weeksLeft === BUILD_WEEKS[3]))
})

test('בנייה לפי שבועות: הרמה והאחזקה עולות רק בסוף, ונשלחת הודעה', () => {
  const start = startUpgrade(base, 'training')
  let c = start
  for (let week = 1; week < BUILD_WEEKS[3]; week++) c = buildWeeks(c)
  assert.deepEqual(c.facilities.training, { level: 2, weeksLeft: 1 })
  assert.equal(upkeepOf(c, 'training'), UPKEEP[2])
  assert.equal(facilityEffect(c, 'training', 'progress'), facilityEffect(base, 'training', 'progress'))
  assert.equal(fresh(c, start).length, 0)
  const done = buildWeeks(c)
  assert.deepEqual(done.facilities.training, { level: 3, weeksLeft: 0 })
  assert.equal(facilityBill(done), UPKEEP[3] + UPKEEP[2])
  const [message] = fresh(done, c)
  assert.equal(message.kind, 'finance')
  assert.equal(message.text, 'השדרוג הסתיים: מתקני אימון ברמה 3. האחזקה: \u2066€450\u2069 לשבוע.')
  assert.equal(buildWeeks(done), done)
})

test('בפגרה הבנייה מתקדמת בבת אחת, ובלי career.facilities לא קורה כלום', () => {
  const long = startUpgrade(startUpgrade(at(rich(), 4, 2), 'training'), 'academy')
  const after = buildWeeks(long, SUMMER_WEEKS)
  assert.deepEqual(after.facilities.training, { level: 4, weeksLeft: BUILD_WEEKS[5] - SUMMER_WEEKS })
  assert.deepEqual(after.facilities.academy, { level: 3, weeksLeft: 0 })
  assert.equal(fresh(after, long).length, 1)
  const none = { ...make(), facilities: undefined }
  assert.equal(buildWeeks(none, SUMMER_WEEKS), none)
})

test('ברמה המרבית אין שדרוג', () => {
  const top = at(rich(), MAX_FACILITY)
  assert.equal(upgradePlan(top, 'training'), null)
  assert.ok(upgradeBlock(top, 'academy'))
  assert.equal(startUpgrade(top, 'academy'), top)
})

test('שבוע אימונים: ברמה 5 מתקדמים ומתאוששים יותר מאשר ברמה 1', () => {
  const c = withStaff(make())
  const [low, high] = [at(c, 1), at(c, 5)]
  const sum = (x) => mine(trainWeek(x)).reduce((s, p) => s + Object.values(p.attrs).reduce((a, v) => a + v, 0), 0)
  assert.ok(sum(high) > sum(low), `${sum(low)} ${sum(high)}`)
  assert.ok(conditionOf(high).recovery > conditionOf(low).recovery)
  assert.equal(conditionOf(high).floor, conditionOf(low).floor)
})

test('נוער: האקדמיה משפיעה על קצב ההתפתחות ועל הדור החדש', () => {
  const c = withStaff(make())
  const [low, high] = [at(c, 3, 1), at(c, 3, 5)]
  const level = (x) => mean(youthPlayers(youthWeek(x)).map((p) => Object.values(p.attrs).reduce((a, v) => a + v, 0)))
  assert.ok(level(high) > level(low))
  const potential = (x) => mean(rollYouth(x, createRng(7)).finish(x.nextId).fresh.map((p) => p.potential))
  assert.ok(potential(high) > potential(low) + 2, `${potential(low)} ${potential(high)}`)
  // מועדוני המחשב לא מושפעים מהאקדמיה שלי
  const other = Object.keys(c.clubs).find((id) => id !== c.clubId)
  assert.equal(intakeBonus(high, other), intakeBonus(low, other))
  assert.ok(intakeBonus(high, c.clubId) > intakeBonus(low, c.clubId))
})
