import assert from 'node:assert/strict'
import test from 'node:test'
import { BROKEN, CAMP_DISCOUNT, COMPANIES, CUT, FAVOURITE, GOALS, KIT_BASE, MAX_ROUNDS, PERK_GAME, PROFILES, SLOTS } from '../src/data/sponsors.js'
import { SEASON_WEEKS } from '../src/world/calendar.js'
import { weeklySponsor } from '../src/world/finance.js'
import {
  SPONSOR_WEEK, autoSignSponsors, campDiscount, defaultOffer, findOffer, legacySponsors, negotiate, offerTerms, openOffers,
  openSponsors, payWeek, perkText, renewSponsors, settleSponsors, signSponsor, sponsorDeadline, sponsorStatus, sponsorsOf,
  talkBlock, vacantSlots, yearsRange,
} from '../src/world/sponsors.js'
import { fresh, make } from './helpers.js'

const bare = (extra) => ({ ...make(extra), sponsors: undefined })
const open = (extra) => openSponsors(bare(extra))
const W = (c) => weeklySponsor(c.clubs[c.clubId])
const inEurope = (c) => c.fixtures.some((f) => f.comp === 'euro' && [f.home, f.away].includes(c.clubId))
const offers = (c, slot) => c.sponsors.offers.filter((o) => o.slot === slot)
const main = (c, profile) => offers(c, 'main').find((o) => o.profile === profile)
const bid = (c, id, base, years, goal = 1) => negotiate(c, id, { base, years: years ?? findOffer(c, id).years, goal })
const paidBy = (after, before) => after.finance.ledger.slice(before.finance.ledger.length)
const sum = (list) => list.reduce((s, e) => s + e.amount, 0)
const inWeek = (c, week) => ({ ...c, date: c.calendar.find((e) => e.week === week).date })
const up10 = (v) => Math.ceil(v / 10) * 10
const outrageous = (offer) => Math.floor((offer.base * 1.45) / 10) * 10

const contract = (extra) => ({
  slot: 'main', company: 'בדיקה', profile: 'ambitious', base: 1000, years: 2, goal: 1, place: 3, floor: 6,
  bonuses: { place: 100, playoff: 200, cup: 300, title: 400, euro: 500 }, perk: null, strikes: 0, ...extra,
})
const signed = (c, mainContract, kit = null) => ({ ...c, sponsors: { main: mainContract, kit, offers: [], broken: false } })
const entry = (extra) => ({ position: 3, playoff: 'חצי גמר', cup: 'גמר', euro: 'שלב הבתים', titles: [], ...extra })

test('פתיחת עונה: ארבע הצעות ראשיות ושלוש משניות, שמות שונים והודעה אחת', () => {
  const c = bare()
  const next = openSponsors(c)
  assert.equal(offers(next, 'main').length, 4)
  assert.equal(offers(next, 'kit').length, 3)
  assert.equal(fresh(next, c).length, 1)
  assert.equal(new Set(next.sponsors.offers.map((o) => o.company)).size, 7)
  const profiles = offers(next, 'main').map((o) => o.profile)
  assert.deepEqual(profiles.slice(0, 3), ['solid', 'ambitious', 'bridge'])
  assert.ok(['solid', 'ambitious'].includes(profiles[3]))
  assert.deepEqual(openSponsors(c).sponsors, next.sponsors)
  assert.notDeepEqual(open({ seed: 7 }).sponsors, next.sponsors)
})

test('ההצעות הראשיות לפי הפרופיל, והסכומים בגודל של המועדון', () => {
  for (const clubId of ['isr-1', 'isr-10', 'hun-1', 'hun-8', 'cro-4']) {
    const c = open({ clubId })
    for (const o of offers(c, 'main')) {
      const profile = PROFILES[o.profile]
      assert.equal(o.base % 10, 0)
      assert.ok(Math.abs(o.base / W(c) - profile.base) < 0.03, `${clubId} ${o.profile}`)
      assert.ok(o.years >= profile.years[0] && o.years <= profile.years[1])
      assert.ok(o.place >= 1 && o.place <= o.teams - 1)
      if (profile.floor === null) assert.equal(o.floor, null)
      else assert.ok(o.floor >= o.place && o.floor <= o.teams - 1)
      // תואר של המועמדת לזכות בו שווה פחות
      for (const [key, share] of Object.entries(profile.bonuses)) {
        if (key === 'euro' && !inEurope(c)) {
          assert.equal(o.bonuses.euro, undefined) // בלי בונוס מת
          continue
        }
        const factor = FAVOURITE.keys.includes(key) ? (FAVOURITE.share[o.expected] ?? 1) : 1
        assert.equal(o.bonuses[key], Math.round((share * SEASON_WEEKS * W(c) * factor) / 100) * 100, `${clubId} ${key}`)
      }
      assert.ok([...COMPANIES.local, ...COMPANIES.global].includes(o.company))
    }
    for (const o of offers(c, 'kit')) {
      assert.ok(Math.abs(o.base / W(c) - KIT_BASE[o.perk ? 'perk' : 'plain']) < 0.02)
      assert.ok(COMPANIES.kit.includes(o.company))
      assert.deepEqual([o.bonuses, o.place, o.floor, o.goal], [{}, null, null, 1])
    }
  }
})

test('ההטבה רלוונטית: בלי בונוס אירופה למי שלא משחק שם, ובאירופה רק לעונה אחת', () => {
  const home = open({ clubId: 'isr-10' })
  const away = open({ clubId: 'hun-1' })
  assert.equal(inEurope(home), false)
  assert.equal(inEurope(away), true)
  assert.deepEqual(offers(home, 'kit').map((o) => o.perk?.type).sort(), ['camp', 'cup', undefined])
  assert.deepEqual(offers(away, 'kit').map((o) => o.perk?.type).sort(), ['camp', 'euro', undefined])
  const euro = offers(away, 'kit').find((o) => o.perk?.type === 'euro')
  assert.deepEqual([euro.years, euro.profile, yearsRange(euro)], [1, 'bridge', [1, 1]])
  assert.equal(euro.perk.value, Math.round((W(away) * PERK_GAME.euro) / 10) * 10)
  const camp = offers(home, 'kit').find((o) => o.perk?.type === 'camp')
  assert.ok(CAMP_DISCOUNT.includes(camp.perk.value))
  assert.equal(campDiscount(home), 0)
  assert.equal(campDiscount(signSponsor(home, camp.id)), camp.perk.value)
  assert.match(perkText(camp.perk), /מחנה/)
  assert.equal(perkText(null), '')
})

test('אורך ויעד משנים את התנאים, ויעד שאפתני מוסיף רף', () => {
  const offer = main(open(), 'solid')
  const normal = offerTerms(offer, offer.years, 1)
  assert.equal(normal.base, offer.base)
  assert.equal(normal.floor, null)
  assert.ok(offerTerms(offer, 1, 1).base < normal.base)
  const bold = offerTerms(offer, offer.years, 2)
  const mild = offerTerms(offer, offer.years, 0)
  assert.ok(bold.base > normal.base && mild.base < normal.base)
  assert.ok(bold.bonuses.title > normal.bonuses.title && mild.bonuses.title < normal.bonuses.title)
  assert.ok(bold.place <= normal.place && mild.place >= normal.place)
  assert.equal(bold.floor, Math.min(offer.teams - 1, Math.max(bold.place + 1, offer.expected + 2)))
  assert.equal(mild.floor, null)
})

test('מו"מ: דרישה סבירה נחתמת מיד בתנאים שהוצעו', () => {
  const c = open()
  const offer = main(c, 'solid')
  const base = up10(offer.base * 1.02)
  const next = bid(c, offer.id, base, 2, 2)
  assert.equal(next.sponsors.main.base, base)
  assert.equal(next.sponsors.main.years, 2)
  assert.equal(next.sponsors.main.goal, 2)
  assert.equal(next.sponsors.main.strikes, 0)
  assert.equal('patience' in next.sponsors.main, false)
  assert.equal(offers(next, 'main').length, 0)
  assert.equal(offers(next, 'kit').length, 3)
  assert.deepEqual(vacantSlots(next), ['kit'])
  assert.equal(fresh(next, c).length, 1)
  assert.match(talkBlock(next, offers(next, 'kit')[0].id) ?? 'open', /open/)
  assert.equal(signSponsor(next, offer.id), next)
})

test('מו"מ: דרישה גבוהה מקבלת הצעה נגדית, והמוגזמת מבריחה את החברה', () => {
  const c = open()
  const offer = main(c, 'solid')
  // בטוח מעל התקרה (לכל היותר 1.12), ובחריגה קטנה
  const counter = bid(c, offer.id, up10(offer.base * 1.14))
  const talk = findOffer(counter, offer.id)
  assert.equal(counter.sponsors.main, null)
  assert.equal(talk.rounds, 1)
  assert.ok(talk.patience < 100 && talk.base > offer.base && talk.base <= offer.base * 1.12)
  assert.equal(talk.first, offer.first)

  let next = bid(c, offer.id, outrageous(offer))
  assert.equal(findOffer(next, offer.id).base, offer.base)
  next = bid(next, offer.id, outrageous(offer))
  assert.equal(findOffer(next, offer.id).closed, true)
  assert.equal(findOffer(next, offer.id).patience, 0)
  assert.match(next.inbox[0].text, /פרשה/)
  assert.ok(talkBlock(next, offer.id))
  assert.equal(openOffers(next, 'main').length, 3)
})

test('מו"מ: אחרי הסיבוב האחרון אפשר רק לקבל את ההצעה', () => {
  let c = open()
  const offer = main(c, 'solid')
  for (let i = 0; i < MAX_ROUNDS; i++) c = bid(c, offer.id, up10(findOffer(c, offer.id).first * 1.13))
  const talk = findOffer(c, offer.id)
  assert.equal(talk.rounds, MAX_ROUNDS)
  assert.equal(talk.closed, false)
  const terms = { base: talk.base + 10, years: talk.years, goal: 1 }
  assert.match(talkBlock(c, offer.id, terms), /סופית/)
  assert.equal(negotiate(c, offer.id, terms), c)
  assert.equal(bid(c, offer.id, talk.base).sponsors.main.base, talk.base)
})

test('מו"מ: קלט לא חוקי לא משנה כלום', () => {
  const c = open()
  const offer = main(c, 'solid')
  for (const terms of [
    { base: offer.base + 5, years: 2, goal: 1 },
    { base: 0, years: 2, goal: 1 },
    { base: offer.base * 2, years: 2, goal: 1 },
    { base: offer.base, years: 4, goal: 1 },
    { base: offer.base, years: 2, goal: 3 },
  ]) {
    assert.ok(talkBlock(c, offer.id, terms))
    assert.equal(negotiate(c, offer.id, terms), c)
  }
})

test('ברירת המחדל מופיעה כשכל ההצעות נסגרו, ואין עליה מו"מ', () => {
  const c = open()
  const closed = { ...c, sponsors: { ...c.sponsors, offers: c.sponsors.offers.map((o) => ({ ...o, closed: true })) } }
  for (const slot of SLOTS) {
    const [offer, ...rest] = openOffers(closed, slot)
    assert.equal(rest.length, 0)
    assert.equal(offer.profile, 'basic')
    assert.deepEqual(offer, defaultOffer(closed, slot))
    assert.deepEqual(yearsRange(offer), [1, 1])
    assert.ok(!closed.sponsors.offers.some((o) => o.company === offer.company))
    assert.ok(talkBlock(closed, offer.id, { base: offer.base + 10, years: 1, goal: 1 }))
    const next = signSponsor(closed, offer.id)
    assert.equal(next.sponsors[slot].base, offer.base)
    assert.deepEqual(openOffers(next, slot), [])
  }
})

test('מועד אחרון: לפני השבוע האחרון כלום, ואחריו ברירת מחדל והודעה', () => {
  const c = open()
  assert.equal(sponsorDeadline(c), c)
  const late = inWeek(c, SPONSOR_WEEK(c))
  const next = sponsorDeadline(late)
  assert.deepEqual(vacantSlots(next), [])
  assert.equal(next.sponsors.main.profile, 'basic')
  assert.deepEqual(next.sponsors.offers, [])
  const messages = fresh(next, late)
  assert.equal(messages.length, 2)
  assert.ok(messages.every((m) => m.text.includes('ברירת מחדל') && m.text.length <= 200))
  assert.equal(sponsorDeadline(next), next)
})

test('חתימה מאוחרת משלימה את השבועות שעברו, וסך העונה הוא 38 שבועות', () => {
  const c = open()
  const offer = main(c, 'solid')
  const late = inWeek(c, 2)
  let next = signSponsor(late, offer.id)
  const back = paidBy(next, late)
  assert.equal(back.length, 1)
  assert.equal(back[0].type, 'sponsor')
  assert.equal(back[0].amount, 2 * offer.base)
  for (let week = 2; week < SEASON_WEEKS; week++) next = payWeek(next)
  assert.equal(sum(paidBy(next, late)), SEASON_WEEKS * offer.base)
  assert.equal(next.clubs[next.clubId].budget - late.clubs[late.clubId].budget, SEASON_WEEKS * offer.base)
})

test('בונוסים משולמים לפי סיום העונה', () => {
  const c = signed(bare(), contract())
  assert.deepEqual(paidBy(settleSponsors(c, entry()), c).map((e) => e.amount), [100, 200])
  const all = settleSponsors(c, entry({ position: 1, cup: 'זוכה', euro: 'רבע גמר', titles: ['league', 'cup'] }))
  assert.equal(sum(paidBy(all, c)), 1500)
  assert.ok(paidBy(all, c).every((e) => e.type === 'sponsorBonus'))
  assert.match(fresh(all, c)[0].text, /1,500/)
  const none = settleSponsors(c, entry({ position: 5, playoff: null, euro: null }))
  assert.equal(paidBy(none, c).length, 0)
  assert.equal(fresh(none, c).length, 0)
})

test('הטבת המשחקים משלמת לפי המשחקים ששוחקו', () => {
  const c = bare()
  const played = c.fixtures.filter((f) => f.comp === 'cup').map((f) => ({ ...f, home: c.clubId, result: { home: 9, away: 5 } })).slice(0, 2)
  const perk = { type: 'cup', value: 50 }
  const state = signed({ ...c, fixtures: played }, null, contract({ slot: 'kit', floor: null, bonuses: {}, perk }))
  assert.equal(sum(paidBy(settleSponsors(state, entry()), state)), 100)
})

test('מתחת לרף: קיצוץ, ופספוס שני מסיים את החוזה', () => {
  const c = signed(bare(), contract({ bonuses: {}, years: 3 }))
  const first = settleSponsors(c, entry({ position: 7 }))
  assert.deepEqual([first.sponsors.main.base, first.sponsors.main.strikes, first.sponsors.main.years], [1000 * CUT, 1, 3])
  assert.equal(first.sponsors.broken, true)
  assert.match(fresh(first, c)[0].text, /קיצצה/)
  const renewed = renewSponsors(first)
  assert.equal(renewed.sponsors.main.years, 2)
  const second = settleSponsors(renewed, entry({ position: 8 }))
  assert.deepEqual([second.sponsors.main.strikes, second.sponsors.main.years], [2, 1])
  assert.equal(renewSponsors(second).sponsors.main, null)
  assert.equal(settleSponsors(first, entry({ position: 6 })).sponsors.broken, false)
})

test('חוזה שנשבר מוריד את ההצעות, ועונה טובה מעלה אותן', () => {
  const c = bare()
  const plain = openSponsors(c).sponsors.offers
  const broken = openSponsors({ ...c, sponsors: { main: null, kit: null, offers: [], broken: true } }).sponsors.offers
  const champions = openSponsors({ ...c, history: [{ year: c.year - 1, clubId: c.clubId, position: 1, titles: ['league', 'cup'] }] }).sponsors.offers
  plain.forEach((o, i) => {
    assert.ok(Math.abs(broken[i].base / o.base - BROKEN) < 0.02)
    assert.ok(champions[i].base > o.base && champions[i].base <= o.base * 1.09)
  })
})

test('הצעות נבנות רק למשבצות פנויות, והחידוש מוריד עונה', () => {
  const c = open()
  const held = signSponsor(c, main(c, 'solid').id)
  const next = openSponsors(renewSponsors(held))
  assert.equal(next.sponsors.main.years, held.sponsors.main.years - 1)
  assert.equal(offers(next, 'main').length, 0)
  assert.equal(offers(next, 'kit').length, 3)
  const full = autoSignSponsors(next)
  assert.equal(openSponsors(full).inbox, full.inbox)
})

test('חתימה אוטומטית ממלאת את כל המשבצות בהצעה טובה מברירת המחדל', () => {
  for (const clubId of ['isr-1', 'isr-10', 'hun-1']) {
    const c = open({ clubId })
    const next = autoSignSponsors(c)
    assert.deepEqual(vacantSlots(next), [])
    assert.notEqual(next.sponsors.main.profile, 'basic')
    assert.deepEqual(next.sponsors.offers, [])
    assert.ok(next.sponsors.main.base + next.sponsors.kit.base < W(c) * 1.1)
    assert.equal(autoSignSponsors(next), next)
  }
})

test('שמירה ישנה: שני החוזים יחד שווים בדיוק לחסות הקודמת, בכל רמות היוקרה', () => {
  const c = bare()
  for (let prestige = 1; prestige <= 100; prestige++) {
    const state = { ...c, clubs: { ...c.clubs, [c.clubId]: { ...c.clubs[c.clubId], prestige } } }
    const legacy = legacySponsors(state)
    assert.equal(legacy.main.base + legacy.kit.base, W(state))
    assert.equal(legacy.main.base % 10, 0)
    assert.equal(legacy.kit.base % 10, 0)
    assert.deepEqual([legacy.main.years, legacy.main.profile, legacy.main.bonuses, legacy.kit.perk], [1, 'legacy', {}, null])
    const made = openSponsors(state).sponsors.offers
    assert.ok(made.every((o) => o.base > 0 && Object.values(o.bonuses).every((v) => v >= 0)))
    assert.ok(GOALS.every((g) => made.every((o) => offerTerms(o, o.years, g.id).base > 0)))
  }
  assert.deepEqual(sponsorsOf(bare()), { main: null, kit: null, offers: [], broken: false })
})

test('מצב חי: לפני המשחק הראשון הכול פתוח, ובסוף הליגה נקבע', () => {
  const c = bare()
  const deal = contract()
  const before = sponsorStatus(c, deal)
  assert.equal(before.now, null)
  assert.ok(before.bonuses.every((b) => b.state === 'open'))
  assert.deepEqual(before.floor, { position: 6, now: null, ok: true })
  const league = c.clubs[c.clubId].leagueId
  const lose = (f) => {
    const mine = f.home === c.clubId ? { home: 0, away: 9 } : f.away === c.clubId ? { home: 9, away: 0 } : { home: 5, away: 5 }
    return f.comp === 'league' && f.leagueId === league ? { ...f, result: mine } : f
  }
  const after = sponsorStatus({ ...c, fixtures: c.fixtures.map(lose) }, deal)
  const state = Object.fromEntries(after.bonuses.map((b) => [b.key, b.state]))
  assert.deepEqual([state.place, state.playoff, state.title, state.cup], ['missed', 'missed', 'missed', 'open'])
  assert.equal(after.floor.ok, false)
})
