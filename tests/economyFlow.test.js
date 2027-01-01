// הספונסרים והמתקנים בתוך המשחק: שמירות v10 ישנות, פעולות המסך, עצירה לפני מחזור 1 והודעות
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gameReducer } from '../src/state/gameReducer.js'
import { SEASON_WEEKS, weekOf } from '../src/world/calendar.js'
import { campCost } from '../src/world/camp.js'
import { startUpgrade } from '../src/world/facilities.js'
import { totalsByType, weeklySponsor } from '../src/world/finance.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { SPONSOR_WEEK, autoSignSponsors, openOffers, vacantSlots } from '../src/world/sponsors.js'
import { graduates, releaseGraduates } from '../src/world/youth.js'
import { at, before11, fresh, make, playDay, playSeason, playUntil, rich, valid } from './helpers.js'

const act = (career, action) => gameReducer({ slot: 1, career, stop: null }, action).career
const next = (c) => startNextSeason(releaseGraduates(c, graduates(c).map((p) => p.id)))
const without = ({ sponsors, facilities, ...c }) => (assert.ok(sponsors && facilities), c)
// הודעה במקום זו של ההמרה, ובלי השאלות שמועדוני מחשב כבר עשו: ב-v10 הן לא היו
const asOld = (c) => ({
  ...c,
  inbox: [{ date: c.date, kind: 'season', text: 'השאלות' }, ...c.inbox],
  unread: c.unread + 1,
  players: Object.fromEntries(Object.entries(c.players).map(([id, p]) => {
    const { loan: _, ...rest } = p
    return [id, rest]
  })),
})

test('שמירת v10 בלי השדות: חוזים בגובה החסות שהייתה, מתקנים לפי היוקרה, ותמיד אותה תוצאה', () => {
  for (const clubId of ['isr-10', 'isr-1', 'hun-5', 'ita-1']) {
    const old = { ...before11(asOld(without(playUntil(make({ clubId }), at(make(), 'cup'))))), version: 10 }
    const source = structuredClone(old)
    const c = valid(old)
    assert.deepEqual(old, source)
    assert.deepEqual(valid(old), c)
    assert.deepEqual({ ...before11(without(c)), version: 10 }, old) // שום דבר אחר לא זז
    assert.equal(c.version, 12)
    assert.equal(c.sponsors.main.base + c.sponsors.kit.base, weeklySponsor(c.clubs[clubId]))
    assert.deepEqual(c.facilities, make({ clubId }).facilities)
    const paid = (x) => (totalsByType(x.finance.ledger).sponsor ?? 0) + (totalsByType(x.finance.ledger).kit ?? 0)
    assert.equal(paid(playDay(c)) - paid(c), weeklySponsor(c.clubs[clubId]))
  }
})

test('שמירה עם ספונסרים או מתקנים פגומים נדחית', () => {
  const signed = autoSignSponsors(make())
  const breaks = [
    [signed, (c) => (c.sponsors = null)],
    [signed, (c) => delete c.sponsors.broken],
    [signed, (c) => (c.sponsors.main.base = -5)],
    [signed, (c) => (c.sponsors.main.years = 9)],
    [signed, (c) => (c.sponsors.main.profile = 'toString')],
    [signed, (c) => (c.sponsors.main.bonuses = { magic: 5 })],
    [signed, (c) => (c.sponsors.kit.perk = { type: 'camp', value: 1 })],
    [signed, (c) => (c.sponsors.kit.slot = 'main')],
    [make(), (c) => (c.sponsors.offers[0].patience = 400)],
    [make(), (c) => (c.sponsors.offers[1].id = c.sponsors.offers[0].id)],
    [signed, (c) => (c.sponsors.offers = make().sponsors.offers)], // הצעה למשבצת תפוסה
    [signed, (c) => (c.facilities.training.level = 6)],
    [signed, (c) => (c.facilities.academy.weeksLeft = 99)],
    [signed, (c) => delete c.facilities.academy],
  ]
  for (const [base, fn] of breaks) {
    const c = structuredClone(base)
    fn(c)
    assert.throws(() => valid(c), /אינו שמירה תקינה/, `${fn}`)
  }
  valid(signed)
  valid(make())
})

test('פעולות המסך: חתימה, מו"מ ושדרוג', () => {
  const start = rich()
  const [offer] = openOffers(start, 'main')
  const signed = act(start, { type: 'SIGN_SPONSOR', offerId: offer.id })
  assert.equal(signed.sponsors.main.company, offer.company)
  assert.equal(act(signed, { type: 'SIGN_SPONSOR', offerId: offer.id }), signed)
  const asked = act(start, { type: 'NEGOTIATE_SPONSOR', offerId: offer.id, base: Math.floor((offer.base * 1.4) / 10) * 10, years: offer.years, goal: 1 })
  assert.equal(asked.sponsors.main, null)
  assert.ok(openOffers(asked, 'main').find((o) => o.id === offer.id).patience < 100)
  valid(asked)
  const built = act(signed, { type: 'UPGRADE_FACILITY', track: 'academy' })
  assert.ok(built.facilities.academy.weeksLeft > 0 && built.clubs['isr-1'].budget < signed.clubs['isr-1'].budget)
  assert.equal(built.finance.transferBudget, signed.finance.transferBudget)
  assert.equal(act(built, { type: 'UPGRADE_FACILITY', track: 'academy' }), built)
  assert.equal(act(signed, { type: 'UPGRADE_FACILITY', track: 'toString' }), signed)
  valid(built)
})

test('משבצת פנויה: הדילוג עוצר פעם אחת לפני מחזור 1, ואז נחתמת ברירת מחדל עם הודעה', () => {
  const quiet = (c) => ({ ...c, players: Object.fromEntries(Object.entries(c.players).map(([id, p]) => [id, p.clubId === c.clubId ? { ...p, contract: 4 } : p])) })
  const run = (career) => {
    const stops = []
    let state = { career, stop: null }
    while (state.stop !== 'match') {
      state = gameReducer({ slot: 1, ...state }, { type: 'NEXT_EVENT', date: state.career.date })
      stops.push([state.stop, weekOf(state.career)])
    }
    return { stops, career: state.career }
  }
  const lazy = run(quiet(make()))
  assert.equal(lazy.stops.filter(([stop, week]) => stop === 'sponsor' && week === SPONSOR_WEEK(lazy.career)).length, 1)
  assert.deepEqual([vacantSlots(lazy.career), lazy.career.sponsors.offers], [[], []])
  assert.equal(lazy.career.inbox.filter((m) => m.kind === 'finance' && m.text.includes('ברירת מחדל עם')).length, 2)
  valid(lazy.career)
  const ready = run(autoSignSponsors(quiet(make())))
  assert.ok(ready.stops.every(([stop]) => stop !== 'sponsor'))
  assert.ok(!ready.career.inbox.some((m) => m.text.includes('ברירת מחדל עם')))
})

test('עונה שלמה: 38 תשלומים, אחזקה, בנייה שמסתיימת בפגרה עם הודעה, והצעות חדשות', () => {
  let c = autoSignSponsors(make({ clubId: 'hun-5' }))
  const terms = c.sponsors
  c = playSeason(c)
  const totals = totalsByType(c.finance.ledger)
  assert.deepEqual([totals.sponsor, totals.kit], [terms.main.base * SEASON_WEEKS, terms.kit.base * SEASON_WEEKS])
  assert.equal(totals.upkeep, -900 * SEASON_WEEKS)
  assert.equal(c.finance.opening + c.finance.ledger.reduce((s, e) => s + e.amount, 0), c.clubs['hun-5'].budget)
  const building = startUpgrade({ ...c, facilities: { ...c.facilities, academy: { level: 2, weeksLeft: 0 } } }, 'academy')
  assert.equal(building.facilities.academy.weeksLeft, 12)
  const after = next(building)
  assert.deepEqual(after.facilities.academy, { level: 3, weeksLeft: 0 })
  assert.ok(fresh(after, building).some((m) => m.kind === 'finance' && m.text.includes('השדרוג הסתיים')))
  for (const slot of ['main', 'kit']) {
    if (terms[slot].years > 1) assert.equal(after.sponsors[slot].years, terms[slot].years - 1)
    else assert.ok(after.sponsors[slot] === null && after.sponsors.offers.some((o) => o.slot === slot))
  }
  valid(after)
})

test('הנחת מחנה מהספונסר המשני יורדת מהמחיר', () => {
  const c = autoSignSponsors(make())
  const perk = (value) => ({ ...c, sponsors: { ...c.sponsors, kit: { ...c.sponsors.kit, perk: value && { type: 'camp', value } } } })
  const full = campCost(perk(null), 'elite')
  assert.ok(Math.abs(campCost(perk(0.15), 'elite') - full * 0.85) <= 100)
})
