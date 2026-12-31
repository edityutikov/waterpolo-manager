// כלי כיול ידני להשאלות, וגם המנוע של balanceLoans.test.js: 4 עונות עם מאמן שמשאיל לשני הכיוונים, קונה מושאלים ושולח סקאוטים.
// כל שבוע נבדק: אף שחקן לא נעלם או מוכפל, סגלים ומכסות חוקיים, והמשכורות מדויקות עד היורו.
// node tests/calibrateLoans.js <club> [seed] [none = בלי השאלות | dev = התקדמות של מושאל מול מי שנשאר]
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { gameReducer } from '../src/state/gameReducer.js'
import { isSeasonOver, isWindowOpen, weekOf } from '../src/world/calendar.js'
import { askingTerms, expiring, offerContract, talkBlock } from '../src/world/contracts.js'
import { answerLoan, loanAsk, loanInBlock, loanOfferBlock, loanOutBlock, loanTermsBlock } from '../src/world/loans.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { scoutBlock } from '../src/world/scoutReports.js'
import { autoSignSponsors } from '../src/world/sponsors.js'
import { foreignCap, foreignCount, loanedIn, loanedOut, ownerOf, squadOf } from '../src/world/squads.js'
import { askingPrice, offerBlock, searchPlayers } from '../src/world/transfers.js'
import { graduates, promoteBlock, promoteYouth, releaseGraduates, youthPlayers } from '../src/world/youth.js'
import { make, mine, playDay, valid } from './helpers.js'

export const mean = (list) => list.reduce((s, v) => s + v, 0) / (list.length || 1)
const act = (career, type, rest) => gameReducer({ slot: 1, career, stop: null }, { type, ...rest }).career
const youngest = (a, b) => a.age - b.age || a.id.localeCompare(b.id)

// מאמן סביר. loans = false: אותו מאמן בלי השאלות, להשוואה.
function manage(c, loans) {
  if (weekOf(c) === 0) c = autoSignSponsors(c)
  if (weekOf(c) === 10 || weekOf(c) === 30) {
    for (const p of expiring(c)) {
      if (talkBlock(c, p)) continue
      const { years, salaryFor } = askingTerms(c, p)
      c = offerContract(c, p.id, salaryFor(years), years)
    }
  }
  // סגל של 19 מהנוער, כדי שיהיה את מי להשאיל. רובם בלי חוזה.
  if (weekOf(c) === 0) {
    for (const p of youthPlayers(c).filter((x) => x.age >= 16 && x.position !== 'GK').sort((a, b) => b.overall - a.overall)) if (mine(c).length < 19 && !promoteBlock(c, p)) c = promoteYouth(c, p.id)
  }
  if (!loans) return c
  // מעקב וסקאוטינג: תמיד יש על מי להסתכל
  for (const p of searchPlayers(c, { onlyInterested: true, maxAge: 24, sort: 'potential' }).slice(0, 25)) {
    if (!Object.hasOwn(c.shortlist, p.id) && Object.keys(c.shortlist).length < 25) c = act(c, 'TOGGLE_SHORTLIST', { playerId: p.id })
    if (!scoutBlock(c, p)) c = act(c, 'SEND_SCOUT', { playerId: p.id })
  }
  if (isWindowOpen(c)) {
    for (const o of c.market.loanOffers) if (c.market.loanOffers.includes(o) && !loanOfferBlock(c, o)) c = act(c, 'ANSWER_LOAN', { offerId: o.id, accept: true })
    for (const p of [...mine(c)].sort(youngest).slice(0, 6)) if (!c.market.loanListed.includes(p.id) && !loanOutBlock(c, p)) c = act(c, 'TOGGLE_LOAN_LISTED', { playerId: p.id })
    const wanted = searchPlayers(c, { pool: 'loan' }).find((p) => !loanInBlock(c, p) && !loanTermsBlock(c, p, 50, loanAsk(c, p, 50)))
    if (wanted) c = act(c, 'REQUEST_LOAN', { playerId: wanted.id, share: 50, fee: loanAsk(c, wanted, 50) })
  } else if (weekOf(c) === 8 || weekOf(c) === 25) {
    // רכישת מושאל שאצלי כשהחלון סגור: פעם אחת לפני החורף ופעם אחת לפני סוף העונה
    const p = loanedIn(c).find((x) => !offerBlock(c, x) && askingPrice(c, x) <= c.finance.transferBudget)
    if (p) c = act(c, 'MAKE_OFFER', { playerId: p.id, amount: askingPrice(c, p) })
  }
  return c
}

// חישוב עצמאי של המשכורות, לא דרך finance.js
function wagesOf(c) {
  let sum = 0
  for (const p of Object.values(c.players)) {
    const host = p.loan ? Math.round((p.salary * p.loan.share) / 100) : p.salary
    if (p.clubId === c.clubId) sum += host
    if (p.loan?.from === c.clubId) sum += p.salary - host
  }
  return sum + [...c.youth.u18, ...c.youth.u16].reduce((s, p) => s + (p.contract > 0 ? p.salary : 0), 0)
}

export function checkWorld(c) {
  const places = [Object.keys(c.players), Object.keys(c.freeAgents), [...c.youth.u18, ...c.youth.u16].map((p) => p.id)]
  assert.equal(new Set(places.flat()).size, places.flat().length, 'שחקן בשני מקומות')
  for (const club of Object.values(c.clubs)) {
    const squad = squadOf(c, club.id)
    const keepers = squad.filter((p) => p.position === 'GK').length
    assert.ok(squad.length >= 15 && squad.length <= 20 && keepers >= 2 && squad.length - keepers >= 13, `${club.id}: ${squad.length}, ${keepers}`)
    assert.ok(foreignCount(squad, club) <= foreignCap(club), `זרים ב-${club.id}`)
    const owned = Object.values(c.players).filter((p) => ownerOf(p) === club.id)
    // אצלי מי שבעונתו האחרונה עוזב לפני שהמושאלים חוזרים, ולכן שם נבדק הסגל אחרי המעבר
    assert.ok(club.id === c.clubId || foreignCount(owned, club) <= foreignCap(club), `זרים בבעלות ${club.id}`)
    assert.ok(club.id === c.clubId || (loanedOut(c, club.id).length <= 1 && loanedIn(c, club.id).length <= 1), `השאלות ב-${club.id}`)
  }
  assert.ok(loanedOut(c).length <= 3 && loanedIn(c).length <= 3)
}

export function loanSeasons(clubId, seed, { seasons = 4, loans = true } = {}) {
  let c = make({ clubId, seed })
  c = { ...c, clubs: { ...c.clubs, [clubId]: { ...c.clubs[clubId], budget: 3e6 } }, finance: { ...c.finance, transferBudget: 1.5e6, wageCap: c.finance.wageCap * 1.5 } } // כסף לרכישת מושאלים
  return Array.from({ length: seasons }, () => {
    const start = c
    const seen = new Map() // כל ההשאלות של העונה
    const deals = new Set()
    let unsigned = 0
    while (!isSeasonOver(c)) {
      const before = manage(c, loans)
      c = playDay(before)
      const paid = c.finance.ledger.slice(before.finance.ledger.length).filter((e) => e.type === 'wages').reduce((s, e) => s - e.amount, 0)
      assert.ok(paid === 0 || paid === wagesOf(before), `שכר ${before.date}: ${paid} מול ${wagesOf(before)}`)
      for (const p of Object.values(c.players)) {
        if (!p.loan) continue
        if (!seen.has(p.id) && p.loan.from === clubId && !p.contract) unsigned++
        seen.set(p.id, { from: p.loan.from, to: p.clubId })
      }
      for (const d of before.market.pending) if (before.players[d.playerId]?.loan) deals.add(d.playerId)
      if (weekOf(c) !== weekOf(before)) checkWorld(c)
      if (weekOf(c) === 21) valid(c)
    }
    valid(c)
    const away = Object.values(c.players).filter((p) => p.loan)
    const end = c
    c = valid(startNextSeason(releaseGraduates(end, graduates(end).map((p) => p.id))))
    checkWorld(c)
    // כולם חזרו לאם, או נקנו, או פרשו. מתחת לגיל 33 אף אחד לא פורש.
    let retired = 0
    for (const { id, loan, age, name } of away) {
      const p = c.players[id]
      const deal = end.market.pending.find((d) => d.playerId === id)
      if (!p) {
        assert.ok(age >= 32, `${name} נעלם`)
        retired++
        continue
      }
      assert.equal(ownerOf(p), deal?.to ?? loan.from, `${name} לא חזר`)
      assert.ok(!p.loan || p.loan.since === c.date, `${name} תקוע בהשאלה`)
    }
    const ids = [...seen].filter(([, l]) => l.from === clubId || l.to === clubId)
    return {
      start, end, next: c, retired, bought: deals.size, unsigned,
      out: ids.filter(([, l]) => l.from === clubId).length, in: ids.filter(([, l]) => l.to === clubId).length, ai: seen.size - ids.length,
      fees: end.finance.ledger.filter((e) => e.type === 'loan').reduce((s, e) => s - e.amount, 0),
      position: end.history.at(-1).position,
      level: mean(Object.values(c.players).map((p) => p.overall)),
      kb: JSON.stringify(end).length / 1024,
      extra: JSON.stringify([end.shortlist, end.scouting, ...away.map((p) => p.loan), end.market.loanListed, end.market.loanOffers, end.market.loanTalks, end.market.rivalBids]).length / 1024,
    }
  })
}

// אותו צעיר באותו עולם: עונה בהשאלה מול עונה אצלי. מחזיר כמה עלה ממוצע התכונות בכל מסלול.
export function development(clubId, seed) {
  const home = make({ clubId, seed })
  let away = home
  const ids = []
  for (const p of mine(home).filter((x) => x.position !== 'GK').sort(youngest)) {
    if (ids.length === 2 || loanOutBlock(away, p)) continue
    const offer = Object.values(home.clubs).map((club) => ({ id: 'dev', playerId: p.id, clubId: club.id, share: 75, role: 'starter' })).find((o) => o.clubId !== clubId && !loanOfferBlock(away, o))
    if (!offer) continue
    away = answerLoan({ ...away, market: { ...away.market, loanOffers: [offer] } }, 'dev', true)
    ids.push(p.id)
  }
  const level = (c, id) => mean(Object.values(c.players[id].attrs))
  const [a, b] = [away, home].map((c) => {
    while (!isSeasonOver(c)) c = playDay(c)
    return c
  })
  return ids.map((id) => ({ age: home.players[id].age, loan: level(a, id) - level(home, id), home: level(b, id) - level(home, id) }))
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [clubId, seed = 42, mode] = process.argv.slice(2)
  if (mode === 'dev') for (const d of development(clubId, Number(seed))) console.log(`${clubId} ${seed} גיל ${d.age}: בהשאלה ${d.loan.toFixed(2)}, אצלי ${d.home.toFixed(2)}, פי ${(d.loan / d.home).toFixed(2)}`)
  else for (const [i, y] of loanSeasons(clubId, Number(seed), { loans: mode !== 'none' }).entries()) {
    console.log(`${clubId} ${seed} ${mode ?? ''} s${i + 1} | מקום ${y.position} | יצאו ${y.out} (בלי חוזה ${y.unsigned}) נכנסו ${y.in} מחשב ${y.ai} | נקנו ${y.bought} פרשו ${y.retired} | דמים ${y.fees} | ליגה ${y.level.toFixed(2)} | ${y.kb.toFixed(0)}KB, תוספת ${y.extra.toFixed(1)}KB`)
  }
}
