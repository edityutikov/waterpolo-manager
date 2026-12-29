// מחנה אימונים: עלות, שלושת המיקודים, הצוות, והרעננות שיורדת בסוף השבוע וחוזרת בשבוע שאחריו
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CAMP_LEVELS } from '../src/data/prep.js'
import { campCost, campEffect, campRivals } from '../src/world/camp.js'
import { bookCamp, breakBlock, cancelPrep, nextGame, playPrepGame, startPrep } from '../src/world/prep.js'
import { prepNow } from '../src/world/squads.js'
import { at, make, mine, playDay, playUntil, rich, valid, withStaff } from './helpers.js'

const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length
const avg = (c, key) => mean(mine(c).map((p) => p[key]))
const cash = (c) => c.clubs[c.clubId].budget
const finish = (c) => {
  let next = startPrep(c)
  while (!prepNow(next).done) next = playPrepGame(next, nextGame(next).id)
  return next
}
const camp = (c, level, focus, drills = [], week = 0) => finish(bookCamp(c, week, level, focus, drills))

test('העלות לפי המועדון, נרשמת ביומן, ופעם אחת בכל פגרה', () => {
  for (const clubId of ['isr-8', 'isr-1', 'hun-1']) {
    const c = make({ clubId })
    const costs = CAMP_LEVELS.map((l) => campCost(c, l.id))
    assert.ok(costs[0] < costs[1] && costs[1] < costs[2])
    assert.ok(costs[0] / cash(c) < 0.1 && costs[2] / cash(c) < 0.5, `${clubId}: ${costs}`)
    const booked = bookCamp(c, 0, 'elite', 'bonding')
    assert.equal(cash(booked), cash(c) - costs[2])
    assert.deepEqual(booked.finance.ledger.at(-1), { date: c.date, type: 'camp', amount: -costs[2], note: 'מחנה עלית' })
    valid(booked)
    assert.ok(breakBlock(booked, 1, 'camp'))
    assert.equal(bookCamp(booked, 1, 'local', 'bonding'), booked)
    assert.equal(breakBlock(booked, 17, 'camp'), null) // בפגרת החורף מותר עוד אחד
    assert.equal(bookCamp(booked, 17, 'local', 'bonding').prep.length, 2)
  }
  const c = make()
  assert.ok(breakBlock(c, 11, 'camp'))
  const poor = { ...c, clubs: { ...c.clubs, [c.clubId]: { ...c.clubs[c.clubId], budget: 5000 } } }
  assert.equal(bookCamp(poor, 0, 'local', 'fitness'), poor)
  assert.equal(bookCamp(c, 0, 'local', 'tactics', ['attack']), c)
  assert.equal(bookCamp(c, 0, 'local', 'tactics', ['attack', 'nope']), c)
})

test('המשחקים הכלולים: 0, 1 ו-2, מול יריבות מחו"ל', () => {
  const c = make()
  assert.deepEqual(CAMP_LEVELS.map((l) => campRivals(c, 0, l.id).length), [0, 1, 2])
  for (const level of ['abroad', 'elite']) for (const id of campRivals(c, 0, level)) assert.notEqual(c.clubs[id].leagueId, 'isr')
  assert.ok(campRivals(c, 0, 'elite').every((id) => c.clubs[id].prestige >= 85))
  const done = camp(c, 'elite', 'fitness')
  assert.deepEqual(prepNow(done).games.map((g) => Boolean(g.result)), [true, true])
  assert.deepEqual(done.fixtures, c.fixtures)
  valid(done)
})

test('כושר ושחייה: כושר המשחק והיכולות הפיזיות עולים, ויותר במחנה יקר יותר', () => {
  const c = withStaff(rich())
  const gains = CAMP_LEVELS.map(({ id }) => {
    const next = startPrep(bookCamp(c, 0, id, 'fitness'))
    const physical = (x) => mean(mine(x).filter((p) => p.position !== 'GK').map((p) => p.attrs.speed + p.attrs.strength + p.attrs.endurance))
    return [avg(next, 'sharpness') - avg(c, 'sharpness'), physical(next) - physical(c)]
  })
  assert.ok(gains[0][0] > 4 && gains[0][0] < gains[1][0] && gains[1][0] < gains[2][0] && gains[2][0] < 13)
  assert.ok(gains[0][1] > 0 && gains[0][1] < gains[1][1] && gains[1][1] < gains[2][1])
})

test('הרעננות: לא יורדת ביציאה למחנה, מורגשת בפתיחת השבוע שאחריו, וחוזרת עד השבוע הבא', () => {
  for (const [level, drain] of [['local', 15], ['abroad', 20], ['elite', 25]]) {
    // בלי פיזיותרפיסט הירידה גדולה ב-10%
    const c = withStaff(make(), {})
    const out = startPrep(bookCamp(c, 0, level, 'fitness'))
    if (!mine(out).some((p) => p.injury)) assert.ok(Math.abs(avg(out, 'stamina') - avg(c, 'stamina')) < 0.01)
    const done = finish(bookCamp(c, 0, level, 'fitness'))
    const after = playDay(done)
    const rested = playDay({ ...done, prep: done.prep.map((e) => ({ ...e, camp: { ...e.camp, drain: 0 } })) })
    const fit = mine(after).filter((p) => !p.injury && !done.players[p.id].injury)
    for (const p of fit) assert.equal(p.stamina, Math.max(20, rested.players[p.id].stamina - Math.round(drain * 1.1)))
    assert.ok(mean(fit.map((p) => p.stamina)) <= 100 - drain, `${level}: ${mean(fit.map((p) => p.stamina))}`)
    const week2 = playDay(after)
    assert.ok(mean(mine(week2).filter((p) => !p.injury).map((p) => p.stamina)) > 97, 'שבוע רגיל מחזיר הכול')
    valid(week2)
  }
})

test('מחנה כושר ערב הליגה: עולים למחזור הראשון עייפים, ובתחילת הפגרה: רעננים', () => {
  const league = at(make(), 'league', 0)
  const early = playUntil(camp(make(), 'elite', 'fitness'), league)
  const late = playUntil(camp(playUntil(make(), at(make(), 'preseason', 2)), 'elite', 'fitness', [], 2), league)
  assert.ok(avg(early, 'stamina') > 96)
  assert.ok(avg(late, 'stamina') < 82 && avg(late, 'stamina') > 55, avg(late, 'stamina'))
})

test('טקטיקה: רק המדים שנבחרו קופצים, ופחות ככל שהמד גבוה', () => {
  const c = withStaff(make(), { assistant: 1 })
  const next = startPrep(bookCamp(c, 0, 'local', 'tactics', ['powerplay', 'zonal']))
  assert.equal(prepNow(next).done, true) // אין משחקים, ולכן האירוע נגמר מיד
  const { drill } = campEffect(c, 'local', 'tactics')
  assert.ok(Math.abs(next.training.powerplay - 50 - drill) < 1e-9 && Math.abs(next.training.zonal - 50 - drill) < 1e-9)
  assert.equal(next.training.attack, 50)
  const high = { ...c, training: { ...c.training, powerplay: 80 } }
  const raised = startPrep(bookCamp(high, 0, 'elite', 'tactics', ['powerplay', 'zonal'])).training
  assert.ok(raised.powerplay - 80 < (raised.zonal - 50) / 2 && raised.powerplay < 90)
  // בלי אימון המשך המד דועך לאט
  const later = playDay(playDay(next))
  assert.ok(later.training.powerplay < next.training.powerplay && later.training.powerplay > next.training.powerplay - 2)
})

test('גיבוש: המורל עולה, ופציעות מתקצרות או נגמרות', () => {
  const base = withStaff(make(), { assistant: 3, physio: 3 })
  const [a, b] = mine(base).filter((p) => p.position !== 'GK')
  const c = { ...base, players: { ...base.players, [a.id]: { ...a, injury: { type: 'thigh', days: 20 } }, [b.id]: { ...b, injury: { type: 'finger', days: 2 } } } }
  const next = startPrep(bookCamp(c, 0, 'elite', 'bonding'))
  assert.equal(next.players[a.id].injury.days, 20 - campEffect(c, 'elite', 'bonding').heal)
  assert.equal(next.players[b.id].injury, null)
  assert.ok(avg(next, 'morale') > avg(c, 'morale') + 6)
  assert.equal(avg(next, 'sharpness'), avg(c, 'sharpness'))
})

test('הצוות: מאמן כושר, עוזר מאמן ופיזיותרפיסט משפרים את המחנה', () => {
  const [none, top] = [withStaff(make(), {}), withStaff(make(), { fitness: 5, assistant: 5, physio: 5 })]
  const of = (focus) => [none, top].map((c) => campEffect(c, 'abroad', focus))
  const [f0, f5] = of('fitness')
  assert.ok(f5.sharpness > f0.sharpness * 1.4 && f5.weeks > f0.weeks * 1.4 && f5.drain < f0.drain * 0.75)
  const [t0, t5] = of('tactics')
  assert.ok(t5.drill > t0.drill * 1.4)
  const [b0, b5] = of('bonding')
  assert.ok(b5.morale > b0.morale && b5.heal >= b0.heal)
  // סיכון הפציעה במחנה נמוך: פחות מפציעה אחת בכל 8 מחנות
  let hurt = 0
  for (let seed = 1; seed <= 60; seed++) hurt += mine(startPrep(bookCamp(make({ seed }), 0, 'elite', 'fitness'))).filter((p) => p.injury).length
  assert.ok(hurt / 60 < 0.2, hurt)
})

test('ביטול לפני היציאה מחזיר את הכסף, ואחריה אי אפשר', () => {
  const c = make()
  const booked = bookCamp(c, 1, 'abroad', 'fitness')
  assert.equal(cash(cancelPrep(booked, 1)), cash(c))
  valid(cancelPrep(booked, 1))
  const out = startPrep(bookCamp(c, 0, 'abroad', 'fitness'))
  assert.equal(cancelPrep(out, 0), out)
})
