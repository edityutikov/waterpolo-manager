// טורניר ידידות: הזמנות וכסף, שלושת הפורמטים, עייפות צפופה, פנדלים, והפרדה מהרשמי
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FORMATS, REFUSE_GAP, formatOf } from '../src/data/prep.js'
import { weeklySponsor } from '../src/world/finance.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { bookTournament, breakBlock, nextGame, playPrepGame, registeredGuests, simGame, startPrep, toggleGuest, tournamentBlock } from '../src/world/prep.js'
import { prepNow, squadOf } from '../src/world/squads.js'
import { appearanceFee, candidates, forecast, ranking, tournamentTable } from '../src/world/tournament.js'
import { fresh, make, mine, playDay, valid } from './helpers.js'

const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length
const cash = (c) => c.clubs[c.clubId].budget
const pick = (c, format, week = 0) => candidates(c, week).filter((x) => x.fee !== null).slice(0, formatOf(format).teams - 1).map((x) => x.id)
const open = (c, format) => startPrep(bookTournament(c, 0, format, pick(c, format)))
const play = (c) => {
  let next = c
  while (!prepNow(next).done) next = valid(playPrepGame(next, nextGame(next).id))
  return next
}

test('8 מועמדות: 4 מהמדינה ו-4 מאירופה, ובכירה מדי מסרבת', () => {
  for (const clubId of ['isr-1', 'isr-8', 'hun-1', 'mne-3']) {
    const c = make({ clubId })
    const list = candidates(c, 0)
    assert.equal(new Set(list.map((x) => x.id)).size, 8)
    assert.equal(list.filter((x) => c.clubs[x.id].leagueId === c.clubs[clubId].leagueId).length, 4)
    for (const { id, fee } of list) assert.equal(fee === null, c.clubs[id].prestige - c.clubs[clubId].prestige > REFUSE_GAP)
    assert.ok(list.filter((x) => x.fee !== null).length >= 7)
  }
  // מענק ההופעה עולה עם היוקרה, ובפער גדול יש תוספת
  const c = make()
  assert.ok(appearanceFee(c, 'hun-1') === null && appearanceFee(c, 'isr-2') < appearanceFee(c, 'mne-3'))
})

test('כלכלה: הכרטיסים מכסים חלק ניכר, בכירות עולות יותר ומביאות יותר קהל, ואין מכונת כסף', () => {
  for (const clubId of ['isr-8', 'isr-1', 'hun-8', 'hun-1']) {
    const c = make({ clubId })
    const all = Object.values(c.clubs).filter((x) => x.id !== clubId && appearanceFee(c, x.id) !== null).sort((a, b) => a.prestige - b.prestige).map((x) => x.id)
    const unit = weeklySponsor(c.clubs[clubId])
    for (const { id, teams } of FORMATS) {
      const [weak, strong] = [forecast(c, id, all.slice(0, teams - 1)), forecast(c, id, all.slice(1 - teams))]
      assert.ok(strong.cost > weak.cost && strong.income > weak.income)
      for (const f of [weak, strong]) assert.ok(f.net < 0.8 * unit && f.net > -5.5 * unit && f.income > 0.3 * f.cost, `${clubId} ${id} ${JSON.stringify(f)}`)
    }
  }
})

test('הזמנה: מספר הקבוצות, פעם אחת בפגרה, וכסף', () => {
  const c = make()
  assert.ok(tournamentBlock(c, 0, 'group4', pick(c, 'group4').slice(1)))
  assert.ok(tournamentBlock(c, 0, 'group4', ['isr-2', 'isr-2', 'isr-3']))
  assert.ok(tournamentBlock(c, 0, 'nope', []))
  const clubs = pick(c, 'group5')
  const { cost, income } = forecast(c, 'group5', clubs)
  const booked = bookTournament(c, 0, 'group5', clubs)
  valid(booked)
  assert.equal(cash(booked), cash(c) - cost)
  assert.ok(breakBlock(booked, 1, 'tournament') && !breakBlock(booked, 1, 'camp') && !breakBlock(booked, 16, 'tournament'))
  assert.ok(breakBlock(c, 11, 'tournament'))
  const done = play(startPrep(booked))
  const gate = done.finance.ledger.at(-1)
  assert.equal(gate.type, 'tournament')
  assert.ok(Math.abs(gate.amount / income - 1) <= 0.11)
  const poor = { ...c, clubs: { ...c.clubs, [c.clubId]: { ...c.clubs[c.clubId], budget: cost - 1 } } }
  assert.equal(bookTournament(poor, 0, 'group5', clubs), poor)
})

test('בתי ליגה של 4 ו-5: כל קבוצה פוגשת את כולן פעם אחת, והטבלה מתעדכנת', () => {
  for (const [format, games] of [['group4', 3], ['group5', 4]]) {
    const c = open(make(), format)
    let next = c
    let mineCount = 0
    while (!prepNow(next).done) {
      next = valid(playPrepGame(next, nextGame(next).id))
      mineCount++
      assert.equal(tournamentTable(prepNow(next), next.clubId).find((r) => r.clubId === next.clubId).played, mineCount)
    }
    const event = prepNow(next)
    assert.equal(mineCount, games)
    const table = tournamentTable(event, next.clubId)
    assert.ok(table.every((r) => r.played === games) && table.length === games + 1)
    assert.equal(new Set(event.games.map((g) => [g.home, g.away].sort().join())).size, event.games.length)
    assert.ok(event.games.every((g) => g.home !== g.away && (g.away !== next.clubId)))
    // בכל סיבוב קבוצה משחקת לכל היותר פעם אחת
    for (const round of new Set(event.games.map((g) => g.round))) {
      const ids = event.games.filter((g) => g.round === round).flatMap((g) => [g.home, g.away])
      assert.equal(new Set(ids).size, ids.length)
    }
  }
})

test('פיינל-פור: שני משחקים, תיקו הולך לפנדלים, והדירוג לפי הגמר', () => {
  let shootouts = 0
  for (let seed = 1; seed <= 40; seed++) {
    const c = open(make({ seed }), 'final4')
    const next = play(c)
    const event = prepNow(next)
    assert.deepEqual(event.games.map((g) => g.name), ['חצי גמר', 'חצי גמר', 'מקום 3', 'גמר'])
    assert.equal(event.games.filter((g) => [g.home, g.away].includes(next.clubId)).length, 2)
    for (const { result } of event.games) {
      assert.equal(result.shootout !== null, result.home === result.away)
      if (result.shootout) shootouts++
    }
    assert.equal(new Set(ranking(event, next.clubId)).size, 4)
  }
  assert.ok(shootouts > 0, 'לא היו פנדלים ב-160 משחקים')
})

test('עייפות צפופה: הרעננות מצטברת למטה, וחוזרת רק חלקית בין משחקים', () => {
  let c = open(make({ seed: 5 }), 'group5')
  const ids = Object.values(c.lineup.starters)
  const level = (x) => mean(ids.map((id) => x.players[id].stamina))
  const steps = [level(c)]
  const before = c
  while (!prepNow(c).done) {
    c = playPrepGame(c, nextGame(c).id)
    steps.push(level(c))
  }
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i] < steps[i - 1] - 2, steps.join())
  assert.ok(steps.at(-1) < 60 && steps.at(-1) > 20, steps.join())
  assert.ok(mean(mine(c).map((p) => p.sharpness)) > mean(mine(before).map((p) => p.sharpness)) + 12)
  // שבוע אחרי: רוב הרעננות חזרה
  assert.ok(level(playDay(c)) > level(c) + 30)
})

test('רוטציה משתלמת: מי שנח במשחק אחד מגיע רענן יותר, וצעירים אורחים משחקים', () => {
  let c = open(make(), 'group4')
  for (const p of c.youth.u18.filter((x) => x.position !== 'GK').slice(0, 3)) c = toggleGuest(c, p.id)
  assert.equal(registeredGuests(c).length, 3)
  const outside = mine(c).filter((p) => !c.lineup.bench.includes(p.id) && !Object.values(c.lineup.starters).includes(p.id))
  assert.ok(outside.length >= 3)
  const next = playPrepGame(c, nextGame(c).id)
  const down = (p) => c.players[p.id].stamina - next.players[p.id].stamina
  assert.ok(outside.every((p) => down(p) <= 0) && Object.values(c.lineup.starters).every((id) => down({ id }) > 0))
  const done = play(next)
  assert.ok(Object.values(done.lineup.starters).every((id) => done.players[id]) && done.lineup.bench.every((id) => done.players[id]))
})

test('סיכום: הזוכה מקבלת מורל והודעה, ושום תואר או סטטיסטיקה רשמית לא משתנים', () => {
  let won = 0
  for (let seed = 1; seed <= 12; seed++) {
    const c = open(make({ seed, clubId: 'hun-1' }), 'group4')
    const next = play(c)
    const event = prepNow(next)
    const [first] = ranking(event, next.clubId)
    const [told] = fresh(next, c)
    assert.match(told.text, /טורניר ידידות/)
    if (first === next.clubId) {
      won++
      assert.match(told.text, /זכיתם/)
      assert.ok(mean(mine(next).map((p) => p.morale)) > mean(mine(c).map((p) => p.morale)) + 6)
    }
    assert.deepEqual([next.fixtures, next.history], [c.fixtures, c.history])
    for (const p of Object.values(next.players)) assert.deepEqual([p.season, p.ratings], [c.players[p.id].season, c.players[p.id].ratings])
    assert.ok(event.tournament.clubs.every((id) => squadOf(next, id).some((p) => p.sharpness > c.players[p.id].sharpness)))
  }
  assert.ok(won >= 3)
})

test('פציעות בטורניר נדירות, ואותו מצב נותן תמיד אותה תוצאה', () => {
  let hurt = 0
  for (let seed = 1; seed <= 40; seed++) hurt += mine(play(open(make({ seed }), 'group4'))).filter((p) => p.injury).length
  assert.ok(hurt / 40 < 0.25, `${hurt / 40}`) // 3 משחקים רשמיים: כ-0.35
  const c = open(make(), 'group4')
  assert.deepEqual(simGame(c, nextGame(c)), simGame(c, nextGame(c)))
  assert.deepEqual(play(c), play(c))
})

test('עונה חדשה נפתחת בלי אירועים', () => {
  let c = play(open(make(), 'final4'))
  while (c.date < c.calendar.at(-1).date) c = playDay(c)
  valid(c)
  assert.equal(c.prep.length, 1)
  c = { ...c, youth: { ...c.youth, u18: c.youth.u18.filter((p) => p.age < 18) } }
  assert.deepEqual(valid(startNextSeason(c)).prep, [])
})
