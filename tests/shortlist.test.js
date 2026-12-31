import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isBosmanOpen, isWindowOpen } from '../src/world/calendar.js'
import { loanAvailable } from '../src/world/loans.js'
import { rivalWeek } from '../src/world/rivalBids.js'
import { SHORTLIST_MAX, isShortlisted, shortlistBlock, shortlistWeek, statusesOf, toggleShortlist } from '../src/world/shortlist.js'
import { askingPrice, makeOffer } from '../src/world/transfers.js'
import { fresh, make, mine, rich, valid } from './helpers.js'

const base = make()
const rivals = Object.values(base.players).filter((p) => p.clubId !== base.clubId)
const bosmanDate = base.calendar.find((e) => isBosmanOpen({ ...base, date: e.date })).date
const closedDate = base.calendar.find((e) => !isWindowOpen({ ...base, date: e.date })).date
const patch = (c, id, change) => ({ ...c, players: { ...c.players, [id]: { ...c.players[id], ...change } } })
// ברשימה בלי שום מצב מדווח, כדי שכל מצב ייחשב חדש
const listed = (c, ids, told = []) => ({ ...c, shortlist: Object.fromEntries(ids.map((id) => [id, told])) })
const quiet = rivals.filter((p) => p.contract >= 2 && !loanAvailable(base, p))
const lendable = rivals.filter((p) => loanAvailable(base, p))

test('הוספה, הסרה, חסימות ותקרה של 30', () => {
  const [a] = quiet
  const c = toggleShortlist(base, a.id)
  assert.ok(isShortlisted(c, a.id) && valid(c))
  assert.deepEqual(toggleShortlist(c, a.id).shortlist, {})
  assert.match(shortlistBlock(c, a), /כבר ברשימת המעקב/)
  assert.match(shortlistBlock(base, mine(base)[0]), /שלך/)
  assert.equal(toggleShortlist(base, mine(base)[0].id), base)
  assert.equal(toggleShortlist(base, 'אין'), base)
  // מושאל אצלי ששייך למועדון אחר: מותר
  assert.equal(shortlistBlock(base, { ...a, clubId: base.clubId, loan: { from: a.clubId } }), null)

  const full = listed(base, quiet.slice(0, SHORTLIST_MAX).map((p) => p.id))
  const extra = quiet[SHORTLIST_MAX]
  assert.match(shortlistBlock(full, extra), /מלאה/)
  assert.equal(toggleShortlist(full, extra.id), full)
  assert.equal(isShortlisted(toggleShortlist(full, quiet[0].id), quiet[0].id), false)
})

test('מצב שכבר היה בזמן ההוספה לא מדווח, וחדש מדווח פעם אחת', () => {
  const [a] = quiet
  const winter = patch({ ...base, date: bosmanDate }, a.id, { contract: 1 })
  assert.deepEqual(statusesOf(winter, a.id), ['bosman'])
  const before = toggleShortlist(winter, a.id)
  assert.deepEqual(before.shortlist[a.id], ['bosman'])
  assert.equal(shortlistWeek(before), before)

  const added = toggleShortlist(base, a.id)
  assert.equal(shortlistWeek(added), added)
  const later = patch({ ...added, date: bosmanDate }, a.id, { contract: 1 })
  const told = shortlistWeek(later)
  const [message, ...rest] = fresh(told, later)
  assert.equal(rest.length, 0)
  assert.equal(message.kind, 'shortlist')
  assert.ok(message.text.startsWith('במעקב: ') && message.text.includes(a.name))
  assert.equal(shortlistWeek(told), told)
  // קדם-חוזה שכבר סוכם מבטל את המצב
  const pending = { ...told, market: { ...told.market, pending: [{ playerId: a.id, from: a.clubId, to: base.clubId, fee: 0, free: true, salary: 500, years: 2, bonus: 0 }] } }
  assert.deepEqual(statusesOf(pending, a.id), [])
  assert.ok(valid({ ...told, date: base.date })) // התאריך הוזז ידנית, בלי לשחק את המשחקים
})

test('שחקן חופשי מדווח כשהוא משתחרר', () => {
  const [a] = quiet
  const added = toggleShortlist(base, a.id)
  const players = { ...added.players }
  delete players[a.id]
  const released = { ...added, players, freeAgents: { ...added.freeAgents, [a.id]: { ...a, clubId: null, contract: 0 } } }
  assert.deepEqual(statusesOf(released, a.id), ['free'])
  const next = shortlistWeek(released)
  assert.equal(next.inbox[0].text, `במעקב: ${a.name} חופשי.`)
  assert.deepEqual(next.shortlist[a.id], ['free'])
})

test('זמינות להשאלה לא מוכרזת פעמיים באותו חלון', () => {
  const a = lendable.find((p) => p.contract >= 2)
  assert.ok(a, 'אין בעולם שחקן זמין להשאלה')
  const first = shortlistWeek(listed(base, [a.id]))
  assert.match(first.inbox[0].text, /זמין להשאלה/)
  // לשבוע אחד הוא לא זמין, ואז שוב זמין
  const gap = shortlistWeek(patch(first, a.id, { contract: 1 }))
  assert.deepEqual(gap.shortlist[a.id], ['loan'])
  const back = patch(gap, a.id, { contract: a.contract })
  assert.equal(fresh(shortlistWeek(back), back).length, 0)
  // כשהחלון נסגר המצב נשכח
  assert.deepEqual(shortlistWeek({ ...first, date: closedDate }).shortlist[a.id], [])
})

test('מי שהצטרף אליי יוצא בשקט, ומי שעזב את המשחק יוצא עם הודעה', () => {
  const [a, b, c, d] = quiet
  const start = listed(base, [a.id, b.id, c.id, d.id])
  const players = { ...start.players, [a.id]: { ...a, clubId: start.clubId } }
  const joined = shortlistWeek({ ...start, players })
  assert.equal(isShortlisted(joined, a.id), false)
  assert.equal(fresh(joined, start).length, 0)

  delete players[b.id]
  const one = shortlistWeek({ ...start, players })
  assert.equal(one.inbox[0].text, 'שחקן אחד מהמעקב פרש או עזב את המשחק.')
  delete players[c.id]
  players[d.id] = { ...d, contract: 1 }
  const both = shortlistWeek({ ...start, date: bosmanDate, players })
  const [message, ...rest] = fresh(both, start)
  assert.equal(rest.length, 0)
  assert.ok(message.text.includes(d.name) && message.text.endsWith('2 שחקנים מהמעקב פרשו או עזבו את המשחק.'))
  assert.deepEqual(Object.keys(both.shortlist), [d.id])
})

test('הודעה ארוכה נחתכת ל-199 תווים עם "ועוד"', () => {
  const ids = quiet.filter((p) => p.position !== 'GK').slice(0, SHORTLIST_MAX).map((p) => p.id) // בלי שוערים, כדי שמחיקה לא תשבור סגל
  let c = listed({ ...base, date: bosmanDate }, ids)
  for (const id of ids.slice(1)) c = patch(c, id, { contract: 1 })
  const players = { ...c.players }
  delete players[ids[0]]
  const next = shortlistWeek({ ...c, players })
  const { text } = next.inbox[0]
  assert.ok(text.length <= 199, text)
  assert.match(text, /ועוד \d+\./)
  assert.ok(text.endsWith('שחקן אחד מהמעקב פרש או עזב את המשחק.'))
  assert.equal(shortlistWeek(next), next)
  assert.ok(valid({ ...next, date: base.date }))
})

// הצעה מתחרה שנבנית ביד, ומוכרעת בתאריך שלה
function bidOn(c, p) {
  const buyer = Object.values(c.clubs).find((x) => x.id !== c.clubId && x.id !== p.clubId && x.budget > p.value * 2)
  const bid = { playerId: p.id, clubId: buyer.id, amount: p.value * 2, until: c.date }
  return { buyer, bid, c: { ...c, market: { ...c.market, rivalBids: [bid] } } }
}

test('הצעה ממועדון אחר: מדווחת, ומייקרת את המחיר', () => {
  const [a] = quiet
  const added = toggleShortlist(rich(), a.id)
  const { c, buyer, bid } = bidOn(added, added.players[a.id])
  assert.deepEqual(statusesOf(c, a.id), ['bid'])
  const told = shortlistWeek(c)
  assert.equal(told.inbox[0].text, `במעקב: ${a.name} קיבל הצעה מ${buyer.name}.`)
  assert.ok(askingPrice(told, a) >= bid.amount)
  assert.equal(shortlistWeek(told), told)
  // אפשר להקדים אותם
  const bought = makeOffer(told, a.id, askingPrice(told, a))
  assert.equal(bought.players[a.id].clubId, bought.clubId)
  assert.deepEqual(bought.market.rivalBids, [])
  assert.equal(isShortlisted(shortlistWeek(bought), a.id), false)
})

test('הצעה ממועדון אחר שמתקבלת: השחקן עובר והמוכרת מקבלת את הכסף', () => {
  let moved = 0
  for (const p of quiet.slice(0, 20)) {
    const { c, bid, buyer } = bidOn(toggleShortlist(base, p.id), p)
    const next = rivalWeek(c)
    if (next.players[p.id].clubId !== buyer.id) continue
    moved++
    assert.equal(next.clubs[p.clubId].budget, c.clubs[p.clubId].budget + bid.amount)
    assert.equal(next.clubs[buyer.id].budget, c.clubs[buyer.id].budget - bid.amount)
    assert.ok(!next.market.rivalBids.includes(bid))
    assert.ok(valid(shortlistWeek(next)))
  }
  assert.ok(moved > 0)
})
