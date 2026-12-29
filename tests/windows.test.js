// חלונות העברות, העברות ממתינות, מכסת זרים ושלושת התקציבים
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LEAGUE_BY_ID, LEAGUES } from '../src/data/leagues.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { addDays, endDate, isWindowOpen, windowStatus } from '../src/world/calendar.js'
import { WAGE_RATE, committedWages, seasonBudgets, setWageCap, spendable, wageBill, wageCapRange } from '../src/world/finance.js'
import { createRng } from '../src/world/rng.js'
import { isSeasonOver, startNextSeason } from '../src/world/seasonEnd.js'
import { MIN_FIELD, MIN_KEEPERS, SQUAD_MAX, foreignCap, foreignCount, futureSquadOf, futureSquads, isLegalSquad, squadOf } from '../src/world/squads.js'
import { answerOffer, askingPrice, buyerBlock, makeOffer, offerBlock, pendingDeal, searchPlayers, sellBlock, toggleListed, weeklyOffers } from '../src/world/transfers.js'
import { promoteBlock, promoteYouth } from '../src/world/youth.js'
import { at, make, mine, playDay, playSeason, playUntil, target, valid } from './helpers.js'

const CLOSED = at(make(), 'league', 4) // אחרי חלון פתיחת העונה
const MID = at(make(), 'winter') // פתיחת חלון החורף
const LATE = at(make(), 'league', 12) // אחרי החלון האחרון

// קריירה עשירה במועד נתון, אחרי שהמשחקים שלפניו שוחקו
const richAt = (date, budget = 5e6) => {
  const c = playUntil(make(), date)
  return {
    ...c,
    clubs: { ...c.clubs, [c.clubId]: { ...c.clubs[c.clubId], budget } },
    finance: { ...c.finance, transferBudget: budget, wageCap: 1e6 },
    market: { ...c.market, offers: [] },
  }
}
const buy = (c, filters) => {
  const p = target(c, filters)
  return [makeOffer(c, p.id, askingPrice(c, p)), p, askingPrice(c, p)]
}
const offerFor = (c, player, amount = player.value) => {
  const buyer = Object.values(c.clubs).find((x) => x.id !== c.clubId && !buyerBlock(c, { clubId: x.id, playerId: player.id, amount }))
  const offer = { id: `t-${player.id}`, playerId: player.id, clubId: buyer.id, amount, expires: addDays(c.date, 21) }
  return { ...c, market: { ...c.market, offers: [...c.market.offers, offer] } }
}
const sell = (c, player) => answerOffer(offerFor(c, player), `t-${player.id}`, true)

test('חלונות: טרום-העונה ופגרת החורף, ושום שבוע אחר', () => {
  const c = make()
  const status = (date) => windowStatus({ ...c, date })
  for (const e of c.calendar) assert.equal(isWindowOpen({ ...c, date: e.date }), ['preseason', 'winter'].includes(e.type), e.date)
  assert.deepEqual(status(c.date), { open: true, weeks: 3 })
  assert.deepEqual(status(at(c, 'preseason', 2)), { open: true, weeks: 1 })
  assert.deepEqual(status(CLOSED), { open: false, opens: MID })
  assert.deepEqual(status(MID), { open: true, weeks: 6 })
  assert.deepEqual(status(LATE), { open: false, opens: null })
  assert.deepEqual(status(endDate(c.calendar)), { open: false, opens: null })
})

test('מכסת זרים: בכל עולם חדש ואחרי מעבר עונה אף מועדון לא עובר אותה', () => {
  const caps = Object.fromEntries(LEAGUES.map((l) => [l.id, l.foreignCap]))
  assert.deepEqual(caps, { isr: 2, gre: 2, ita: 3, cro: 3, mne: 3, hun: 4, esp: 4, srb: 4 })
  const within = (c) => {
    for (const club of Object.values(c.clubs)) {
      const count = foreignCount(squadOf(c, club.id), club)
      assert.ok(count <= LEAGUE_BY_ID[club.leagueId].foreignCap, `${club.id}: ${count}`)
    }
  }
  for (const seed of [1, 2, 3, 42]) within(make({ seed }))
  within(startNextSeason(playSeason(make({ clubId: 'gre-1' }))))
})

test('חלון פתוח: ההעברה מיידית. חלון סגור: ממתינה, הכסף ננעל, והשחקן עובר כשהחלון נפתח', () => {
  const [now, a] = buy(richAt(''), { position: 'CF' })
  assert.equal(now.players[a.id].clubId, 'isr-1')
  assert.equal(now.market.pending.length, 0)

  const c = richAt(CLOSED)
  const [signed, p, fee] = buy(c, { position: 'CF' })
  assert.equal(signed.players[p.id].clubId, p.clubId)
  assert.deepEqual(signed.market.pending, [{ playerId: p.id, from: p.clubId, to: 'isr-1', fee }])
  assert.equal(signed.clubs['isr-1'].budget, c.clubs['isr-1'].budget - fee)
  assert.equal(signed.finance.transferBudget, c.finance.transferBudget - fee)
  assert.equal(signed.clubs[p.clubId].budget, c.clubs[p.clubId].budget) // המוכרת מקבלת כשהשחקן עוזב
  assert.equal(committedWages(signed), wageBill(mine(signed)) + p.salary)
  assert.match(offerBlock(signed, signed.players[p.id]), /כבר סוכמה/)
  assert.equal(makeOffer(signed, p.id, fee), signed)
  valid(signed)

  const before = playUntil(signed, at(c, 'league', 8))
  assert.equal(before.players[p.id].clubId, p.clubId)
  const after = playDay(before)
  assert.equal(after.date, MID)
  assert.equal(after.players[p.id].clubId, 'isr-1')
  assert.equal(after.market.pending.length, 0)
  assert.equal(squadOf(after, p.clubId).length, 17)
  assert.ok(after.inbox.some((m) => m.text.includes(`${p.name} הגיע`)))
  valid(after)
})

test('מכירה ממתינה: השחקן נשאר, הכסף נכנס רק כשעוזב, ואי אפשר למכור אותו פעמיים', () => {
  const c = richAt(CLOSED)
  const player = mine(c).find((p) => p.position === 'LW')
  const sold = sell(c, player)
  assert.equal(sold.players[player.id].clubId, 'isr-1')
  assert.equal(sold.clubs['isr-1'].budget, c.clubs['isr-1'].budget)
  assert.equal(sold.finance.transferBudget, c.finance.transferBudget)
  assert.equal(pendingDeal(sold, player.id).from, 'isr-1')
  assert.match(sellBlock(sold, player), /כבר סוכמה/)
  assert.equal(toggleListed(sold, player.id), sold)
  let weeks = sold
  for (let day = 0; day < 28; day++) weeks = { ...weeklyOffers({ ...weeks, date: addDays(CLOSED, day) }), date: CLOSED }
  assert.ok(weeks.market.offers.every((o) => o.playerId !== player.id))
  valid(sold)

  const after = playUntil(sold, MID)
  assert.notEqual(after.players[player.id].clubId, 'isr-1')
  assert.ok(after.finance.ledger.some((e) => e.type === 'sell' && e.note === player.name && e.date === MID))
  assert.equal(after.finance.transferBudget, sold.finance.transferBudget + player.value)
  valid(after)
})

test('העברות ממתינות נספרות בסגל, במינימום, במקסימום, בשכר ובזרים', () => {
  let c = richAt(CLOSED, 5e7)
  // מינימום: אחרי שתי מכירות ממתינות נשארים 13 שחקני שדה בסגל העתידי
  for (let i = 0; i < 2; i++) c = sell(c, futureSquadOf(c, 'isr-1').find((p) => p.position !== 'GK'))
  assert.equal(mine(c).length, 17)
  assert.equal(futureSquadOf(c, 'isr-1').length, 15)
  assert.match(sellBlock(c, futureSquadOf(c, 'isr-1').find((p) => p.position !== 'GK')), /13 שחקני שדה/)
  // מקסימום: 15 + 5 נכנסים
  while (futureSquadOf(c, 'isr-1').length < SQUAD_MAX) [c] = buy(c)
  assert.match(offerBlock(c, searchPlayers(c, { onlyInterested: true }).find((p) => !pendingDeal(c, p.id))), /הסגל מלא/)
  assert.equal(mine(c).length, 17)
  valid(c)
  const after = playUntil(c, MID)
  assert.equal(mine(after).length, SQUAD_MAX)
  assert.ok(isLegalSquad(mine(after)))
  valid(after)
})

test('זרים: החתמה מעבר למכסה חסומה, ומכירה ממתינה של זר מפנה מקום', () => {
  let c = richAt('', 5e7)
  const club = c.clubs['isr-1']
  const abroad = () => searchPlayers(c, { onlyInterested: true }).find((p) => p.nationality !== 'isr' && !pendingDeal(c, p.id))
  while (foreignCount(mine(c), club) < foreignCap(club)) {
    const p = abroad()
    c = makeOffer(c, p.id, askingPrice(c, p))
  }
  c = playUntil(c, CLOSED)
  c = { ...c, market: { ...c.market, offers: [] } }
  assert.match(offerBlock(c, abroad()), /מכסת הזרים/)
  c = sell(c, mine(c).find((p) => p.nationality !== 'isr' && p.position !== 'GK'))
  assert.equal(foreignCount(mine(c), club), 2) // עדיין בסגל
  assert.equal(foreignCount(futureSquadOf(c, 'isr-1'), club), 1)
  const p = abroad()
  assert.equal(offerBlock(c, p), null)
  c = makeOffer(c, p.id, askingPrice(c, p))
  assert.match(offerBlock(c, abroad()), /מכסת הזרים/)
  valid(c)
  const after = playUntil(c, MID)
  assert.equal(foreignCount(mine(after), after.clubs['isr-1']), 2)
})

test('קבוצת מחשב לא קונה זר מעבר למכסה שלה', () => {
  const c = richAt('')
  const player = mine(c).find((p) => p.nationality !== 'isr' && p.position !== 'GK')
  for (const club of Object.values(c.clubs)) {
    const full = club.leagueId !== player.nationality && foreignCount(squadOf(c, club.id), club) >= foreignCap(club)
    if (full && club.id !== 'isr-1') assert.ok(buyerBlock(c, { clubId: club.id, playerId: player.id, amount: 1 }), club.id)
  }
})

test('העלאת נוער מיידית גם כשהחלון סגור', () => {
  const c = richAt(CLOSED)
  assert.equal(promoteBlock(c), null)
  const next = promoteYouth(c, c.youth.u18[0].id)
  assert.equal(mine(next).length, 18)
  valid(next)
})

test('עסקה שסוכמה אחרי החלון האחרון מתבצעת בפתיחת העונה הבאה', () => {
  let c = richAt(LATE)
  const out = mine(c).find((p) => p.position === 'LD' && p.age < 30)
  c = sell(c, out)
  const incoming = searchPlayers(c, { onlyInterested: true }).find((p) => p.age < 30 && !offerBlock(c, p))
  c = makeOffer(c, incoming.id, askingPrice(c, incoming))
  const end = playSeason(c)
  assert.equal(end.market.pending.filter((d) => !d.free).length, 2)
  const next = startNextSeason(end)
  assert.equal(next.market.pending.length, 0)
  assert.equal(next.players[incoming.id].clubId, 'isr-1')
  assert.notEqual(next.players[out.id]?.clubId, 'isr-1')
  assert.ok(next.finance.ledger.some((e) => e.type === 'sell' && e.note === out.name))
  // תקציב ההעברות: 60% מהקופה של פתיחת העונה, ועוד כל כספי המכירה
  const cash = next.finance.opening + next.finance.ledger.filter((e) => e.type !== 'sell').reduce((s, e) => s + e.amount, 0)
  assert.equal(next.finance.transferBudget, Math.floor((cash * 0.6) / 100) * 100 + out.value)
  valid(next)
})

test('שחקן שפרש לפני שעבר: העסקה מתבטלת ודמי ההעברה חוזרים', () => {
  let c = richAt(LATE)
  const [signed, p, fee] = buy(c, { position: 'CF' })
  const end = playSeason(signed)
  end.players[p.id] = { ...end.players[p.id], age: 41 }
  const next = startNextSeason(end)
  const same = startNextSeason({ ...end, market: { ...end.market, pending: [] } })
  assert.equal(next.players[p.id], undefined)
  assert.equal(next.market.pending.length, 0)
  assert.equal(next.clubs['isr-1'].budget, same.clubs['isr-1'].budget + fee)
  assert.ok(next.inbox.some((m) => m.text.includes('בוטלה')))
  valid(next)
})

test('תקציבי פתיחה: 60% להעברות, ומרווח שכר שהקופה מכסה', () => {
  assert.deepEqual(seasonBudgets(280000, 20000), { transferBudget: 168000, wageCap: 20000 + Math.floor(280000 * 0.25 / WAGE_RATE / 10) * 10 })
  assert.deepEqual(seasonBudgets(1e7, 40000), { transferBudget: 6e6, wageCap: 50000 })
  assert.deepEqual(seasonBudgets(-5000, 20000), { transferBudget: 0, wageCap: 20000 })
  const c = make()
  assert.deepEqual([c.finance.transferBudget, c.finance.wageCap], Object.values(seasonBudgets(c.clubs['isr-1'].budget, wageBill(mine(c)))))
  assert.ok(c.finance.transferBudget + (c.finance.wageCap - wageBill(mine(c))) * WAGE_RATE <= c.clubs['isr-1'].budget)
})

test('סליידר ההמרה: שער קבוע, בגבולות הקופה וההתחייבויות', () => {
  const c = make()
  const range = wageCapRange(c)
  const { wageCap, transferBudget } = c.finance
  assert.ok(range.min === committedWages(c) && range.max > wageCap)
  const up = setWageCap(c, range.max)
  assert.equal(up.finance.transferBudget, transferBudget - (range.max - wageCap) * WAGE_RATE)
  assert.ok(up.finance.transferBudget >= 0 && up.clubs['isr-1'].budget === c.clubs['isr-1'].budget)
  assert.deepEqual(wageCapRange(up), range) // הגבולות לא זזים תוך כדי גרירה
  const down = setWageCap(up, range.min)
  assert.equal(down.finance.transferBudget, transferBudget + (wageCap - range.min) * WAGE_RATE)
  assert.ok(down.finance.transferBudget <= down.clubs['isr-1'].budget)
  for (const bad of [range.min - 10, range.max + 10, wageCap + 0.5, NaN]) assert.equal(setWageCap(c, bad), c)
  assert.equal(gameReducer({ slot: 1, career: c }, { type: 'SET_WAGE_CAP', wageCap: range.max }).career.finance.wageCap, range.max)
  valid(down)
  // אין כסף: אי אפשר ליצור תקרה או תקציב מהאוויר
  const broke = { ...c, clubs: { ...c.clubs, 'isr-1': { ...c.clubs['isr-1'], budget: -1000 } } }
  assert.deepEqual(wageCapRange(broke), { min: wageCap, max: wageCap })
  assert.equal(spendable(broke), 0)
})

// משתמש אקראי: קונה, מוכר, מעלה נוער ומזיז את הסליידר. אחרי כל מועד הכללים חייבים להתקיים.
function randomDay(c, rng) {
  let next = c
  const interested = searchPlayers(next, { onlyInterested: true, maxValue: Math.max(1, spendable(next)) })
  for (let i = 0; i < 6 && interested.length; i++) {
    const p = rng.pick(interested)
    if (!offerBlock(next, p)) next = makeOffer(next, p.id, Math.min(askingPrice(next, p), spendable(next)))
  }
  const own = mine(next)
  if (own.length && rng.chance(0.5)) next = toggleListed(next, rng.pick(own).id)
  for (const offer of next.market.offers) if (rng.chance(0.6)) next = answerOffer(next, offer.id, true)
  if (rng.chance(0.1)) next = promoteYouth(next, rng.pick(next.youth.u18)?.id)
  if (rng.chance(0.3)) {
    const { min, max } = wageCapRange(next)
    next = setWageCap(next, min + rng.int(0, (max - min) / 10) * 10)
  }
  return next
}

function invariants(c) {
  const [now, future] = [futureSquads({ ...c, market: undefined }), futureSquads(c)] // סגלים היום, ואחרי ההעברות הממתינות
  for (const club of Object.values(c.clubs)) {
    for (const squad of [now[club.id], future[club.id]]) assert.ok(foreignCount(squad, club) <= foreignCap(club), `${club.id} זרים`)
    assert.ok(isLegalSquad(now[club.id]), `${club.id}: ${now[club.id].length}`)
    assert.ok(now[club.id].filter((p) => p.position === 'GK').length >= MIN_KEEPERS, `${club.id} שוערים`)
    assert.ok(now[club.id].filter((p) => p.position !== 'GK').length >= MIN_FIELD, `${club.id} שדה`)
  }
  assert.ok(isLegalSquad(futureSquadOf(c, c.clubId)))
  assert.ok(c.finance.transferBudget >= 0 && c.finance.wageCap >= 0)
  if (isWindowOpen(c)) assert.equal(c.market.pending.filter((d) => !d.free).length, 0, 'בחלון פתוח לא נשארות עסקאות ממתינות')
}

for (const clubId of ['isr-10', 'mne-6', 'hun-1']) {
  test(`שלוש עונות עם מסחר פעיל (${clubId}): בלי תקיעות ובלי חריגות`, () => {
    const rng = createRng(clubId.length * 101 + clubId.charCodeAt(0))
    let c = make({ clubId })
    const seen = { bought: 0, sold: 0, waited: 0 }
    for (let season = 0; season < 3; season++) {
      while (!isSeasonOver(c)) {
        c = randomDay(c, rng)
        seen.waited += c.market.pending.length
        invariants(c)
        if (rng.chance(0.12)) valid(c)
        c = playDay(c)
        invariants(c)
      }
      seen.bought += c.finance.ledger.filter((e) => e.type === 'buy').length
      seen.sold += c.finance.ledger.filter((e) => e.type === 'sell').length
      c = startNextSeason(c)
      invariants(c)
      valid(c)
    }
    assert.ok(seen.bought > 0 && seen.sold > 0 && seen.waited > 0, JSON.stringify(seen))
  })
}
