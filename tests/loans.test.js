import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays } from '../src/world/calendar.js'
import { captainBlock, leaveBlow, setCaptain } from '../src/world/captain.js'
import { releaseBlock, talkBlock } from '../src/world/contracts.js'
import { committedWages, payroll, youthWages } from '../src/world/finance.js'
import {
  LOAN_MAX, answerLoan, loanAsk, loanAvailable, loanInBlock, loanOfferBlock, loanOutBlock, loanShare, loanStats, loanTermsBlock,
  loanWeek, requestLoan, returnLoans, toggleLoanListed,
} from '../src/world/loans.js'
import { autoLineup } from '../src/world/lineup.js'
import { AUTO_YEARS } from '../src/world/players.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { SQUAD_MAX, foreignCap, foreignCount, hostWage, isForeign, isLegalSquad, leaveBlock, loanedIn, loanedOut, parentWage, squadOf } from '../src/world/squads.js'
import { askingPrice, makeOffer, offerBlock, searchPlayers, sellBlock, toggleListed } from '../src/world/transfers.js'
import { returnBlock } from '../src/world/youth.js'
import { fresh, mine, playDay, playSeason, playUntil, rich, valid } from './helpers.js'

const ME = 'isr-1'
const WEEK4 = '2026-10-01'

// הצעה תקפה על שחקן שלי, מהקולטת הראשונה שמסכימה
function offerFor(career, id, share = 60) {
  for (const club of Object.values(career.clubs)) {
    const offer = { id: `t-${id}`, playerId: id, clubId: club.id, share, role: 'rotation' }
    if (club.id !== career.clubId && !loanOfferBlock(career, offer)) return offer
  }
  return null
}
const withOffers = (c, offers) => ({ ...c, market: { ...c.market, loanOffers: offers } })
const send = (c, id, share) => answerLoan(withOffers(c, [offerFor(c, id, share)]), `t-${id}`, true)
const patch = (c, id, fields) => ({ ...c, players: { ...c.players, [id]: { ...c.players[id], ...fields } } })
const bench = (c) =>
  mine(c).filter((p) => p.position !== 'GK' && c.lineup.bench.includes(p.id) && p.age < 30 && !loanOutBlock(c, p)).sort((a, b) => b.overall - a.overall)
const borrowable = (c, test = () => true) => Object.values(c.players).find((p) => loanAvailable(c, p) && !loanInBlock(c, p) && test(p))
const borrow = (c, p, share = 75) => requestLoan(c, p.id, share, loanAsk(c, p, share))
const count = (c, id) => Object.values(c.players).filter((p) => p.id === id).length
const aiLoaned = (c) => Object.values(c.players).filter((p) => p.loan && p.loan.from !== c.clubId && p.clubId !== c.clubId)

// תקינות העולם: לכל מועדון אחת לכל כיוון, סגל חוקי ומכסת זרים, כולל מי שיחזרו
function checkWorld(c) {
  const ai = aiLoaned(c)
  assert.equal(new Set(ai.map((p) => p.clubId)).size, ai.length)
  assert.equal(new Set(ai.map((p) => p.loan.from)).size, ai.length)
  for (const club of Object.values(c.clubs)) {
    const squad = squadOf(c, club.id)
    assert.ok(isLegalSquad(squad), club.id)
    const all = [...squad, ...loanedOut(c, club.id)]
    assert.ok(foreignCount(all, club) <= foreignCap(club), `זרים ${club.id}`)
  }
}

// ---------- ההכנה: שלושה יוצאים (צעיר בלי חוזה, קפטן ועוד אחד) ואחד נכנס ----------

const base = rich()
// סגל של 17 מאפשר להשאיל רק שני שחקני שדה, ולכן לבדיקות היוצאות יש שניים נוספים
const wide = (() => {
  let c = base
  const spare = mine(base).find((p) => p.position === 'LD')
  for (const [i, id] of ['x1', 'x2'].entries()) c = { ...c, players: { ...c.players, [id]: { ...spare, id, name: `${spare.name} ${id}`, number: 30 + i, nationality: 'isr', season: { ...spare.season } } } }
  return c
})()
const [captain, third, kid] = bench(wide)
let prepared = patch(wide, kid.id, { age: 18, contract: 0, salary: 0 })
prepared = { ...prepared, captains: { ...prepared.captains, [ME]: captain.id } }
const afterKid = send(prepared, kid.id, 60)
const afterCaptain = send(afterKid, captain.id, 70)
const three = send(afterCaptain, third.id, 85)
const incoming = borrowable(three, (p) => p.age >= 22 && p.age <= 27)
const start = borrow(three, incoming)

test('יוצאת: הצעות רק על מי שסומן, לכל היותר 3 לשחקן וממועדונים שונים, והן נמחקות כשהחלון נסגר', () => {
  let c = wide
  for (const p of bench(wide)) c = toggleLoanListed(c, p.id)
  assert.ok(c.market.loanListed.length >= 3)
  for (let week = 0; week < 5; week++) {
    const next = loanWeek({ ...c, date: addDays(wide.date, week) })
    c = { ...next, date: wide.date }
  }
  const offers = c.market.loanOffers
  assert.ok(offers.length >= 3)
  for (const id of c.market.loanListed) {
    const own = offers.filter((o) => o.playerId === id)
    assert.ok(own.length <= 3 && new Set(own.map((o) => o.clubId)).size === own.length)
  }
  assert.ok(offers.every((o) => o.share % 5 === 0 && (o.role === 'starter' ? o.share >= 70 && o.share <= 100 : o.share >= 50 && o.share <= 80)))
  assert.ok(c.inbox.some((m) => m.kind === 'loan' && m.text.length <= 199))
  valid(c)

  const rejected = answerLoan(c, offers[0].id, false)
  assert.equal(rejected.market.loanOffers.length, offers.length - 1)

  // קבלה: המעמד שהוצע הוא המעמד בהרכב של הקולטת
  const offer = offers.find((o) => !loanOfferBlock(c, o))
  const next = answerLoan(c, offer.id, true)
  const player = next.players[offer.playerId]
  assert.equal(player.clubId, offer.clubId)
  assert.deepEqual([player.loan.from, player.loan.share, player.loan.role, player.loan.since], [ME, offer.share, offer.role, wide.date])
  assert.ok(!next.market.loanOffers.some((o) => o.playerId === player.id) && !next.market.loanListed.includes(player.id))
  assert.equal(new Set(squadOf(next, offer.clubId).map((p) => p.number)).size, squadOf(next, offer.clubId).length)
  const lineup = autoLineup(squadOf(next, offer.clubId).map((p) => ({ ...p, injury: null, stamina: 100, sharpness: 100 })))
  assert.equal(Object.values(lineup.starters).includes(player.id) ? 'starter' : 'rotation', offer.role)
  valid(next)

  const closed = loanWeek({ ...c, date: WEEK4 })
  assert.deepEqual([closed.market.loanOffers, closed.market.loanTalks], [[], {}])
  assert.equal(loanWeek(closed), closed)
  assert.equal(answerLoan({ ...c, date: WEEK4 }, offer.id, true).players[offer.playerId].clubId, ME)
})

test('קפטן שיוצא להשאלה: התפקיד מתפנה, המורל יורד, ואפשר לבחור אחר', () => {
  assert.equal(afterCaptain.captains[ME], null)
  const blow = leaveBlow(prepared.players[captain.id])
  for (const p of mine(afterCaptain)) assert.equal(p.morale, Math.max(20, afterKid.players[p.id].morale - blow))
  const message = fresh(afterCaptain, afterKid).find((m) => m.kind === 'captain')
  assert.match(message.text, /דחוף.*יצא להשאלה/)
  assert.equal(captainBlock(afterCaptain), null)
  assert.equal(setCaptain(afterCaptain, captain.id), afterCaptain)
  const chosen = mine(afterCaptain).find((p) => !p.loan)
  assert.equal(setCaptain(afterCaptain, chosen.id).captains[ME], chosen.id)
  valid(afterCaptain)
})

test('מגבלות: 3 לכל כיוון, עונה אחרונה, שוערים, שחקני שדה, סגל מלא, זרים ותקרת שכר', () => {
  assert.equal(loanedOut(three).length, LOAN_MAX)
  const fourth = bench(wide).find((p) => ![kid.id, captain.id, third.id].includes(p.id))
  assert.match(loanOutBlock(three, three.players[fourth.id]), /כבר השאלת/)
  assert.equal(offerFor(three, fourth.id), null)

  assert.match(loanOutBlock(patch(wide, third.id, { contract: 1 }), patch(wide, third.id, { contract: 1 }).players[third.id]), /בעונתו האחרונה/)
  assert.equal(toggleLoanListed(patch(wide, third.id, { contract: 1 }), third.id).market.loanListed.length, 0)
  const keeper = mine(base).find((p) => p.position === 'GK')
  assert.match(loanOutBlock(base, keeper), /2 שוערים/)
  let thin = base
  for (const p of mine(base).filter((x) => x.position !== 'GK').slice(0, 2)) thin = patch(thin, p.id, { clubId: 'isr-2' })
  const last = mine(thin).find((p) => p.position !== 'GK' && p.contract !== 1)
  assert.equal(loanOutBlock(thin, last), leaveBlock(mine(thin), last))
  assert.match(loanOutBlock(thin, last), /13 שחקני שדה/)

  let c = base
  for (let i = 0; i < LOAN_MAX; i++) c = borrow(c, borrowable(c))
  assert.equal(loanedIn(c).length, LOAN_MAX)
  const more = Object.values(c.players).find((p) => loanAvailable(c, p))
  assert.match(loanInBlock(c, more), /מושאלים/)
  assert.equal(requestLoan(c, more.id, 100, 1e6), c)
  valid(c)

  let full = base
  for (let i = 0; mine(full).length < SQUAD_MAX; i++) full = { ...full, players: { ...full.players, [`x${i}`]: { ...third, id: `x${i}`, nationality: 'isr' } } }
  assert.match(loanInBlock(full, borrowable(base)), /הסגל מלא/)

  // בוחרים זר חלש, כדי שהחסימה היחידה תהיה המכסה
  const foreign = Object.values(base.players).filter((p) => loanAvailable(base, p) && isForeign(p, base.clubs[ME])).sort((a, b) => a.overall - b.overall)[0]
  let quota = base
  for (const p of mine(base).slice(0, foreignCap(base.clubs[ME]))) quota = patch(quota, p.id, { nationality: 'hun' })
  assert.match(loanInBlock(quota, quota.players[foreign.id]), /מכסת הזרים/)

  const p = borrowable(base)
  const tight = { ...base, finance: { ...base.finance, wageCap: committedWages(base) + hostWage(p, 50) } }
  assert.equal(loanTermsBlock(tight, p, 50, 0), null)
  assert.match(loanTermsBlock(tight, p, 100, 0), /תקרת השכר/)
  assert.match(loanTermsBlock(base, p, 60, 0), /חלוקת השכר/)
  assert.match(loanTermsBlock(base, p, 50, -100), /הסכום/)
  assert.match(loanTermsBlock(base, p, 50, 6e6), /תקציב/)
  assert.equal(loanTermsBlock({ ...base, finance: { ...base.finance, transferBudget: -100 } }, p, 50, 0), null)
})

test('מאגר ההשאלה: רק זמינים, ו"רק מי שמוכן" לא מציג מי שיסרב להשאלה', () => {
  const all = searchPlayers(base, { pool: 'loan' })
  const willing = searchPlayers(base, { pool: 'loan', onlyInterested: true })
  assert.ok(willing.length > 0 && willing.length < all.length)
  assert.ok(all.every((p) => loanAvailable(base, p)))
  assert.ok(willing.every((p) => !loanInBlock(base, p)?.includes('לא מעוניין')))
})

test('נכנסת: דרישה נגדית, שלושה ניסיונות, 28 ימי המתנה, וביצוע', () => {
  const p = borrowable(base, (x) => x.age >= 25)
  const ask = loanAsk(base, p, 75)
  assert.ok(ask > 0 && loanAsk(base, p, 50) > loanAsk(base, p, 100))
  const low = Math.round(ask * 0.8)
  const countered = requestLoan(base, p.id, 75, low)
  assert.ok(loanAsk(countered, p, 75) < ask && loanAsk(countered, p, 75) > low)
  assert.equal(countered.market.loanTalks[p.id].attempts, 1)
  valid(countered)

  let c = base
  for (let i = 0; i < 3; i++) c = requestLoan(c, p.id, 75, 0)
  assert.equal(c.market.loanTalks[p.id].closedUntil, addDays(base.date, 28))
  assert.match(loanInBlock(c, p), /נכשל/)
  assert.equal(requestLoan(c, p.id, 75, ask), c)
  valid(c)
  const reopened = { ...c, market: { ...c.market, loanTalks: { [p.id]: { ...c.market.loanTalks[p.id], closedUntil: base.date } } } }
  assert.equal(loanInBlock(reopened, p), null)
  assert.equal(requestLoan(reopened, p.id, 75, 0).market.loanTalks[p.id].attempts, 1)

  const done = borrow(countered, p)
  const player = done.players[p.id]
  const paid = loanAsk(countered, p, 75)
  assert.deepEqual([player.clubId, player.loan.from, player.loan.share, player.salary, player.contract], [ME, p.clubId, 75, p.salary, p.contract])
  assert.equal(done.clubs[ME].budget, base.clubs[ME].budget - paid)
  assert.equal(done.finance.transferBudget, base.finance.transferBudget - paid)
  assert.equal(done.clubs[p.clubId].budget, base.clubs[p.clubId].budget + paid)
  assert.equal(done.market.loanTalks[p.id], undefined)
  assert.equal(payroll(done), payroll(base) + hostWage(player))
  valid(done)
})

test('מושאל: אין לו חידוש, מכירה, שחרור, חזרה לנוער, קפטנות או הצעת רכש עליו', () => {
  for (const c of [start]) {
    for (const id of [kid.id, third.id, incoming.id]) {
      const p = c.players[id]
      assert.ok(talkBlock(c, p))
      assert.ok(sellBlock(c, p))
      assert.ok(releaseBlock(c, p))
      assert.ok(returnBlock(c, p))
      assert.equal(toggleListed(c, id), c)
      assert.equal(toggleLoanListed(c, id), c)
      assert.equal(setCaptain(c, id), c)
    }
    assert.match(offerBlock(c, c.players[third.id]), /מושאל/)
  }
})

// ---------- עונה שלמה אחת לכל הבדיקות שאחריה ----------

let weekly = 0
let midWinter
const season = playSeason(start, (after, before) => {
  // תנועת המשכורות ביומן מול חישוב עצמאי, עד היורו
  for (const entry of after.finance.ledger.slice(before.finance.ledger.length).filter((e) => e.type === 'wages')) {
    const own = Object.values(before.players).reduce((s, p) => {
      if (p.loan?.from === ME) return s + p.salary - Math.round((p.salary * p.loan.share) / 100)
      if (p.clubId !== ME) return s
      return s + (p.loan ? Math.round((p.salary * p.loan.share) / 100) : p.salary)
    }, 0)
    assert.equal(-entry.amount, own + youthWages(before))
    weekly++
  }
  // אחרי פגרת החורף, כשהחלון כבר סגור
  if (!midWinter && after.date >= '2027-02-15') midWinter = after
})

test('עונה: מעמד אמיתי, התקדמות במעקב, חלוקת שכר והשאלות בין קבוצות המחשב', () => {
  assert.ok(weekly >= 30)
  assert.ok(parentWage(season.players[third.id]) > 0)
  for (const id of [kid.id, captain.id, third.id]) {
    const p = season.players[id]
    assert.equal(p.loan.from, ME)
    assert.ok(loanShare(season, p) > 0.5, `${p.name} ${loanShare(season, p)}`)
    assert.ok(loanStats(season, p).apps > 5)
  }
  assert.ok([kid.id, captain.id, third.id].reduce((s, id) => s + loanStats(season, season.players[id]).goals, 0) > 0)
  const ai = aiLoaned(season).length
  assert.ok(ai >= 18 && ai <= 30, `${ai} השאלות`)
  checkWorld(season)
  valid(season)
})

const next = startNextSeason(season)

test('סוף עונה: כולם חוזרים, והצעיר בלי חוזה חותם אצלי בגיל 19', () => {
  const { next: returned, ids, home, away } = returnLoans(season)
  assert.ok(Object.values(returned.players).every((p) => !p.loan))
  assert.deepEqual(home.map((p) => p.id).sort(), [kid.id, captain.id, third.id].sort())
  assert.deepEqual(away.map((p) => p.id), [incoming.id])
  assert.equal(ids.length, Object.values(season.players).filter((p) => p.loan).length)
  assert.equal(returnLoans(returned).next, returned)

  for (const id of [kid.id, captain.id, third.id]) {
    const p = next.players[id]
    assert.equal(p.clubId, ME)
    assert.equal(p.loan, undefined)
  }
  const grown = next.players[kid.id]
  assert.deepEqual([grown.age, grown.contract], [19, AUTO_YEARS])
  assert.ok(grown.salary > 0)
  assert.ok(next.inbox.some((m) => m.kind === 'youth' && m.text.startsWith(grown.name) && /חוזה בוגרים ראשון/.test(m.text)))
  const gone = next.players[incoming.id]
  assert.ok(!gone || (gone.clubId === incoming.clubId && !gone.loan))
  assert.ok(next.inbox.some((m) => /חזרו אליך מהשאלה/.test(m.text)))
  assert.ok(next.inbox.some((m) => /ההשאלה הסתיימה/.test(m.text)))
  // הקפטן לשעבר לא מקבל את התפקיד בחזרה מעצמו
  assert.equal(next.captains[ME], season.captains[ME])
  assert.notEqual(next.captains[ME], captain.id)
  // כל מה שמושאל עכשיו הוא השאלה חדשה
  assert.ok(Object.values(next.players).every((p) => !p.loan || p.loan.since === next.date))
  assert.ok(aiLoaned(next).length <= 4)
  checkWorld(next)
  valid(next)
})

// ---------- רכישת מי שמושאל אצלי ----------

const loaned = borrow(base, borrowable(base, (p) => p.age >= 21 && p.age <= 27))
const bought = loanedIn(loaned)[0].id
const parent = loaned.players[bought].loan.from

test('רכישה בחלון פתוח: ההשאלה נמחקת מיד, עם אותו מספר כובע ותשלום אחד', () => {
  const p = loaned.players[bought]
  const ask = askingPrice(loaned, p)
  const c = makeOffer(loaned, bought, ask)
  const now = c.players[bought]
  assert.deepEqual([now.clubId, now.loan, now.number], [ME, undefined, p.number])
  assert.equal(c.clubs[parent].budget, loaned.clubs[parent].budget + ask)
  assert.equal(c.market.pending.length, 0)
  assert.equal(count(c, bought), 1)
  valid(c)
})

test('רכישה בחלון סגור בסתיו: ממתינה, השכר נשאר מחולק, ומתבצעת בחלון החורף', () => {
  const autumn = playUntil(loaned, WEEK4)
  const ask = askingPrice(autumn, autumn.players[bought])
  let c = makeOffer(autumn, bought, ask)
  assert.equal(c.market.pending.length, 1)
  assert.equal(c.players[bought].loan.from, parent)
  assert.equal(payroll(c), payroll(autumn))
  c = valid(c).career ?? c

  let before = c
  while (c.market.pending.length) {
    before = c
    c = playDay(c)
  }
  const now = c.players[bought]
  assert.deepEqual([now.clubId, now.loan, now.number], [ME, undefined, before.players[bought].number])
  assert.equal(c.clubs[parent].budget - before.clubs[parent].budget, ask)
  assert.equal(count(c, bought), 1)
  valid(c)
})

test('רכישה אחרי חלון החורף: חוזר לאם, מזדקן, ואז העסקה מתבצעת. פרישה מחזירה את הכסף', () => {
  assert.ok(midWinter.players[incoming.id].loan)
  const ask = askingPrice(midWinter, midWinter.players[incoming.id])
  const c = makeOffer(midWinter, incoming.id, ask)
  assert.equal(c.market.pending.filter((d) => d.playerId === incoming.id).length, 1)
  valid(c)
  const end = playSeason(c)
  valid(end)

  const moved = startNextSeason(end)
  const now = moved.players[incoming.id]
  assert.deepEqual([now.clubId, now.loan, now.age], [ME, undefined, incoming.age + 1])
  assert.equal(moved.market.pending.length, 0)
  assert.equal(count(moved, incoming.id), 1)
  const without = startNextSeason({ ...end, market: { ...end.market, pending: end.market.pending.filter((d) => d.playerId !== incoming.id) } })
  assert.equal(moved.clubs[incoming.clubId].budget - without.clubs[incoming.clubId].budget, ask)
  valid(moved)

  const retired = startNextSeason(patch(end, incoming.id, { age: 39 }))
  assert.equal(retired.players[incoming.id], undefined)
  assert.equal(retired.finance.opening, end.clubs[ME].budget + ask)
  assert.ok(retired.inbox.some((m) => /בוטלה כי הוא פרש/.test(m.text)))
  valid(retired)
})
