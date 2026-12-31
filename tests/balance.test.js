// איזון לאורך ארבע עונות של 38 שבועות: כסף, התקדמות, פציעות, כושר, תרגול ונוער.
// הטווחים נמדדו מול v1.4.0 (עונה של 18 שבועות), והמטרה היא שהסך העונתי יישאר דומה.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WEEK_SHARE, isSeasonOver, isWindowOpen, weekOf } from '../src/world/calendar.js'
import { payroll, totalsByType } from '../src/world/finance.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { squadOf } from '../src/world/squads.js'
import { graduates, releaseGraduates } from '../src/world/youth.js'
import { at, fresh, kickoff, make, mine, playDay, playUntil, valid } from './helpers.js'

const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length
const sum = (list) => list.reduce((s, v) => s + v, 0)

// ארבע עונות עם מאמן פסיבי. מחזיר מדידות לכל עונה.
function fourSeasons(clubId, seed) {
  let c = make({ clubId, seed })
  return Array.from({ length: 4 }, () => {
    const start = c
    let hurt = 0
    const winter = []
    while (!isSeasonOver(c)) {
      const before = c
      c = playDay(c)
      for (const p of Object.values(c.players)) if (p.injury && before.players[p.id] && !before.players[p.id].injury) hurt++
      if (isWindowOpen(c) && weekOf(c) > 10) winter.push(c)
    }
    const end = c
    valid(end)
    c = startNextSeason(graduates(end).length ? releaseGraduates(end, graduates(end).map((p) => p.id)) : end)
    valid(c)
    const next = c
    const gains = (lo, hi) => Object.values(start.players).filter((p) => p.age >= lo && p.age <= hi && next.players[p.id]).map((p) => next.players[p.id].overall - p.overall)
    const singlesOf = (test) => Object.values(start.players).filter((p) => next.players[p.id] && test(end.players[p.id])).map((p) => Math.max(...Object.keys(p.attrs).map((k) => next.players[p.id].attrs[k] - p.attrs[k]))).sort((a, b) => b - a)
    return { start, end, next, winter, hurt: hurt / 64, gains, singles: singlesOf((p) => !p?.loan), loaned: singlesOf((p) => p?.loan), totals: totalsByType(end.finance.ledger) }
  })
}

for (const [clubId, seed] of [['isr-9', 42], ['hun-7', 7]]) {
  test(`ארבע עונות (${clubId}): כסף, התקדמות, פציעות ותרגול בטווח`, () => {
    const years = fourSeasons(clubId, seed)
    const elite = (c, level) => Object.values(c.players).filter((p) => p.overall >= level).length
    const cash = (c) => mean(Object.values(c.clubs).filter((x) => x.id !== clubId).map((x) => x.budget))
    years.forEach((y, i) => {
      const [young, prime, old] = [mean(y.gains(16, 21)), mean(y.gains(22, 25)), mean(y.gains(30, 45))]
      assert.ok(young >= 1.8 && young <= 4, `צעירים, עונה ${i + 1}: ${young}`)
      assert.ok(prime > 0 && prime <= 1.5 && old < young, `בשלים: ${prime}, ותיקים: ${old}`)
      assert.ok(y.singles[0] < 10.5 && y.singles[Math.floor(y.singles.length / 100)] <= 8, `תכונה בודדת: ${y.singles[0]}`)
      // מושאל שמשחק מתקדם מהר יותר, ולכן התקרה שלו גבוהה יותר. נמדד: עד 11.9.
      assert.ok(y.loaned[0] < 12.5, `תכונה בודדת של מושאל: ${y.loaned[0]}`)
      assert.ok(y.hurt > 2.5 && y.hurt < 7, `פציעות: ${y.hurt}`)
      assert.ok(elite(y.end, 85) >= 30 && elite(y.end, 85) <= 65, `85+: ${elite(y.end, 85)}`)
      assert.ok(y.end.training.cohesion > 65 && y.end.training.powerplay === 50)
      for (const layer of ['u18', 'u16']) assert.ok(mean(y.end.youth[layer].map((p) => p.season.apps)) > 5)
    })
    assert.ok(mean(years.map((y) => mean(y.gains(16, 21)))) >= 2, 'ממוצע הצעירים על פני ארבע עונות')
    // קבוצות המחשב: בלי קריסה ובלי הצפת מזומנים
    const [first, last] = [cash(years[0].start), cash(years[3].end)]
    assert.ok(last > first * 0.8 && last < first * 1.6, `${first} ${last}`)
    assert.ok(years.every((y) => Object.values(y.end.clubs).every((x) => x.id === clubId || x.budget > -1e5)))
    // העונה הראשונה, לפני שהסגל הפסיבי מתרוקן: הכנסות והוצאות קרובות
    const { totals } = years[0]
    const income = sum(Object.values(totals).filter((v) => v > 0))
    const spent = -sum(Object.values(totals).filter((v) => v < 0))
    assert.ok(income / spent > 0.8 && income / spent < 1.5, `${income} ${spent}`)
    assert.ok(Math.abs(-totals.wages / (payroll(years[0].start) * 38) - 1) < 0.1)
  })
}

test('פגרת החורף: הרעננות חוזרת במלואה, וכושר המשחק יורד מעט אבל לא מתחת לרצפת האימונים', () => {
  const start = playUntil(make({ seed: 9 }), at(make(), 'winter'))
  const end = playUntil(start, at(start, 'league', 9))
  const fit = (c) => mine(c).filter((p) => !start.players[p.id].injury && !end.players[p.id].injury).map((p) => c.players[p.id])
  const drop = mean(fit(start).map((p) => p.sharpness)) - mean(fit(end).map((p) => p.sharpness))
  assert.ok(mean(fit(end).map((p) => p.stamina)) > 97)
  assert.ok(drop > 2 && drop < 15, `${drop}`)
  assert.ok(fit(end).every((p) => p.sharpness >= 58), 'אף אחד לא נמחץ')
  const rate = (c) => Object.values(c.players).filter((p) => p.injury).length
  assert.ok(rate(end) < rate(start) * 1.1)
})

test('הסך העונתי נשאר: שכר, הצעות רכש ופניות לפי 38 שבועות', () => {
  assert.equal(WEEK_SHARE, 18 / 38)
  // הצעות על שחקן ברשימה ועל מי שלא ברשימה, לאורך עונה
  let offers = 0
  let approaches = 0
  for (const seed of [1, 2, 3, 4]) {
    let c = make({ seed })
    const listed = mine(c).filter((p) => p.position !== 'GK').slice(0, 2).map((p) => p.id)
    for (const p of mine(c).slice(-5)) c = { ...c, players: { ...c.players, [p.id]: { ...p, contract: 1 } } }
    c = { ...c, market: { ...c.market, listed } }
    while (!isSeasonOver(c)) {
      const before = c
      c = playDay(c)
      offers += c.market.offers.filter((o) => !before.market.offers.some((x) => x.id === o.id)).length
      approaches += fresh(c, before).filter((m) => m.text.includes('רוצה להחתים')).length
    }
  }
  assert.ok(offers / 4 >= 6 && offers / 4 <= 25, `הצעות: ${offers / 4}`)
  assert.ok(approaches / 4 >= 0.5 && approaches / 4 <= 5, `פניות: ${approaches / 4}`)
  assert.ok(squadOf(kickoff(make()), 'isr-1').length === 17)
})
