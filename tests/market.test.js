import assert from 'node:assert/strict'
import { test } from 'node:test'
import { homeGate, totalsByType, wageBill, weeklySponsor } from '../src/world/finance.js'
import { isValidLineup, lineupIds, swapPlayers } from '../src/world/lineup.js'
import { createRng } from '../src/world/rng.js'
import { SQUAD_MAX, squadOf } from '../src/world/squads.js'
import { ageRate, trainPlayer, trainWeek } from '../src/world/training.js'
import { MAX_ATTEMPTS, answerOffer, askingPrice, buyerBlock, isInterested, makeOffer, offerBlock, searchPlayers, sellBlock, toggleListed, weeklyOffers } from '../src/world/transfers.js'
import { YOUTH_PROMOTIONS, promoteBlock, promoteYouth } from '../src/world/youth.js'
import { make, mine, playDay, rich, target, valid } from './helpers.js'

// הצעת רכש מוכנה על שחקן שלי, מקבוצה שיכולה לקלוט אותו
const withOffer = (c, player, amount = player.value) => {
  const buyer = Object.values(c.clubs).find((x) => x.id !== c.clubId && !buyerBlock(c, { clubId: x.id, playerId: player.id, amount }))
  const offer = { id: `t-${player.id}`, playerId: player.id, clubId: buyer.id, amount, expires: c.day + 4 }
  return { ...c, market: { ...c.market, offers: [...c.market.offers, offer] } }
}

test('קנייה: מחיר מלא מתקבל, הכסף והסגלים מתעדכנים', () => {
  const c = rich()
  const p = target(c, { position: 'CF' })
  const ask = askingPrice(c, p)
  const next = makeOffer(c, p.id, ask)
  assert.equal(next.players[p.id].clubId, 'isr-1')
  assert.equal(next.clubs['isr-1'].budget, 5e6 - ask)
  assert.equal(next.finance.transferBudget, 5e6 - ask)
  assert.equal(next.clubs[p.clubId].budget, c.clubs[p.clubId].budget + ask)
  assert.equal(squadOf(next, p.clubId).length, 17) // המוכרת השלימה את הסגל
  assert.equal(mine(next).length, 18)
  assert.equal(new Set(mine(next).map((x) => x.number)).size, 18)
  assert.deepEqual(next.lineup, c.lineup) // הנרכש מתחיל מחוץ לטופס
  valid(next)
})

test('משא ומתן: הצעה נגדית, קבלתה, דחייה, וסגירה אחרי 3 ניסיונות', () => {
  const c = rich()
  const p = target(c, { position: 'LW' })
  const ask = askingPrice(c, p)
  const low = Math.round(ask * 0.85)
  const countered = makeOffer(c, p.id, low)
  const { counter } = countered.market.talks[p.id]
  assert.ok(counter > low && counter < ask)
  assert.equal(makeOffer(countered, p.id, counter).players[p.id].clubId, 'isr-1')

  let insulted = c
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    assert.equal(offerBlock(insulted, p), null)
    insulted = makeOffer(insulted, p.id, 500)
    assert.equal(insulted.market.talks[p.id].counter, null)
  }
  assert.ok(offerBlock(insulted, p))
  assert.equal(makeOffer(insulted, p.id, ask * 2), insulted)
  valid(insulted)
  const later = { ...insulted, day: insulted.market.talks[p.id].closedUntil }
  assert.equal(offerBlock(later, p), null)
  assert.equal(makeOffer(later, p.id, 500).market.talks[p.id].attempts, 1)
})

test('חסימות קנייה: תקציב, תקרת שכר, סגל מלא, כוכב שלא מעוניין', () => {
  const poor = rich(1000)
  const p = target(poor, { position: 'CB' })
  assert.equal(makeOffer(poor, p.id, 5000), poor)
  const star = squadOf(poor, 'hun-1').sort((a, b) => b.overall - a.overall).find((x) => x.age < 33)
  assert.equal(isInterested(poor, star), false)
  assert.ok(offerBlock(rich(), star))
  assert.equal(offerBlock(rich(0), p), 'אין כסף בקופה')
  const c = rich()
  assert.match(offerBlock({ ...c, finance: { ...c.finance, transferBudget: 0 } }, p), /תקציב ההעברות/)
  assert.match(offerBlock({ ...c, finance: { ...c.finance, wageCap: wageBill(mine(c)) } }, p), /תקרת השכר/)

  let full = rich(5e7)
  while (mine(full).length < SQUAD_MAX) {
    const next = target(full)
    full = makeOffer(full, next.id, askingPrice(full, next))
  }
  assert.match(offerBlock(full, searchPlayers(full, { onlyInterested: true })[0]), /הסגל מלא/)
  valid(full)
})

test('חיפוש: הסינונים מצטברים והשחקנים שלי לא מופיעים', () => {
  const c = rich()
  const list = searchPlayers(c, { leagueId: 'ita', position: 'GK', maxAge: 30, minOverall: 70, maxValue: 400000, sort: 'value' })
  assert.ok(list.length > 0)
  assert.ok(list.every((p) => c.clubs[p.clubId].leagueId === 'ita' && p.position === 'GK' && p.age <= 30 && p.overall >= 70 && p.value <= 400000))
  assert.ok(list.every((p, i) => i === 0 || p.value >= list[i - 1].value))
  assert.ok(searchPlayers(c, {}).every((p) => p.clubId !== 'isr-1'))
})

test('מכירה: אסור לרדת מ-13 שחקני שדה ו-2 שוערים', () => {
  let c = rich()
  for (const keeper of mine(c).filter((p) => p.position === 'GK')) assert.match(sellBlock(c, keeper), /2 שוערים/)
  const field = () => mine(c).filter((p) => p.position !== 'GK')
  for (let i = 0; i < 2; i++) {
    const player = field()[0]
    c = withOffer(c, player)
    const before = c.clubs['isr-1'].budget
    const transfer = c.finance.transferBudget
    c = answerOffer(c, `t-${player.id}`, true)
    assert.notEqual(c.players[player.id].clubId, 'isr-1')
    assert.equal(c.clubs['isr-1'].budget, before + player.value)
    assert.equal(c.finance.transferBudget, transfer + player.value) // 100% חוזרים לתקציב ההעברות
    assert.ok(isValidLineup(c.lineup, mine(c)))
    assert.ok(!lineupIds(c.lineup).includes(player.id))
  }
  assert.equal(field().length, 13)
  const last = field()[0]
  assert.match(sellBlock(c, last), /13 שחקני שדה/)
  c = withOffer(c, last)
  assert.equal(answerOffer(c, `t-${last.id}`, true), c)
  assert.equal(answerOffer(c, `t-${last.id}`, false).market.offers.length, 0)
  valid(c)
})

test('הצעות שבועיות: שחקן ברשימה מקבל הצעה מקבוצה שהמכסה והסגל שלה מאפשרים', () => {
  let c = rich()
  const starter = c.players[c.lineup.starters.CF]
  c = toggleListed(c, starter.id)
  for (let day = 0; day < 40 && !c.market.offers.length; day++) c = { ...weeklyOffers({ ...c, day: day % 28 }), day: 0 }
  const offer = c.market.offers.find((o) => o.playerId === starter.id)
  assert.equal(buyerBlock(c, offer), null)
  const sold = answerOffer(c, offer.id, true)
  assert.equal(sold.players[starter.id].clubId, offer.clubId)
  assert.ok(!sold.market.listed.includes(starter.id))
  valid(sold)
})

test('נוער: עד שתי העלאות בעונה, השחקנים מקומיים ויכולים להיכנס להרכב', () => {
  let c = make()
  assert.equal(c.youth.candidates.length, 4)
  assert.ok(c.youth.candidates.every((p) => p.age <= 18 && p.potential > p.overall && p.nationality === 'isr'))
  const [a, b, d] = c.youth.candidates
  c = promoteYouth(promoteYouth(c, a.id), b.id)
  assert.equal(mine(c).length, 17 + YOUTH_PROMOTIONS)
  assert.ok(promoteBlock(c))
  assert.equal(promoteYouth(c, d.id), c)
  const field = [a, b].find((p) => p.position !== 'GK')
  const benchId = c.lineup.bench.find((id) => c.players[id].position !== 'GK')
  const lineup = swapPlayers(c.lineup, benchId, field.id, mine(c))
  assert.ok(lineupIds(lineup).includes(field.id) && !lineupIds(lineup).includes(benchId))
  valid(c)
})

test('אימונים: המיקוד קובע מה משתפר, וצעירים מתקדמים מהר יותר', () => {
  const p = { ...squadOf(make(), 'isr-1')[3], overall: 60, potential: 80 }
  const season = (player, focus) => {
    const rng = createRng(1)
    let x = player
    for (let i = 0; i < 18; i++) x = trainPlayer(x, focus, rng)
    return x
  }
  const young = season({ ...p, age: 18 }, 'shooting')
  const old = season({ ...p, age: 32 }, 'shooting')
  assert.ok(young.attrs.power - p.attrs.power > 3)
  assert.equal(young.attrs.speed, p.attrs.speed)
  assert.ok(old.attrs.power - p.attrs.power < 0.5)
  assert.ok(ageRate(18) > ageRate(24) && ageRate(24) > ageRate(30))
  assert.ok(season({ ...p, age: 18 }, 'swimming').attrs.speed > p.attrs.speed)

  const c = trainWeek({ ...make(), training: { focus: 'powerplay', sessions: 6, powerplay: 50, mandown: 90, cohesion: 80 } })
  assert.equal(c.training.powerplay, 56)
  assert.equal(c.training.mandown, 88.5)
  assert.equal(c.training.cohesion, 78.5)
})

test('כספים: שבוע רגיל רושם חסות ומשכורות, משחק בית מכניס, והיומן מסתכם לקופה', () => {
  const start = make()
  const c = playDay(start)
  const totals = totalsByType(c.finance.ledger)
  assert.equal(totals.sponsor, weeklySponsor(start.clubs['isr-1']))
  assert.ok(Math.abs(totals.wages + wageBill(squadOf(c, 'isr-1'))) < 1)
  const f = start.fixtures.find((x) => x.day === 0 && [x.home, x.away].includes('isr-1'))
  assert.equal(totals.gate ?? 0, f.home === 'isr-1' ? homeGate(start.clubs[f.home], start.clubs[f.away], 'league').income : 0)
  assert.equal(c.finance.opening + c.finance.ledger.reduce((s, e) => s + e.amount, 0), c.clubs['isr-1'].budget)
  assert.ok(homeGate(start.clubs['hun-1'], start.clubs['hun-2'], 'euro').income > homeGate(start.clubs['isr-1'], start.clubs['isr-2'], 'league').income)
})
