import { settleCaptains } from './captain.js'
import { addDays, isBosmanOpen, isWindowOpen } from './calendar.js'
import { lockFaces } from './faces.js'
import { committedWages, pay, spendable } from './finance.js'
import { notify } from './inbox.js'
import { repairLineup } from './lineup.js'
import { AUTO_YEARS, createProspect, freeNumber, levelOf, priceOf } from './players.js'
import { createRng, hashSeed } from './rng.js'
import { effect } from './staff.js'
import { loanAvailable, wantsLoan } from './loans.js'
import { potentialGuess, reportOf } from './scoutReports.js'
import { MIN_FIELD, MIN_KEEPERS, SQUAD_SIZE, futureSquadOf, futureSquads, hasEnoughFit, hasForeignRoom, hostWage, isFit, leaveBlock, ownerOf, roomBlock, squadOf } from './squads.js'

export const MAX_ATTEMPTS = 3
export const COOLDOWN = 28 // ימים עד שאפשר לחזור לשולחן
const OFFER_LIFE = 21 // ימים
// סיכוי שבועי להצעה: על שחקן ברשימת המכירה, ועל מי שלא ברשימה
const BID = { listed: 0.25, other: 0.04 }
export const AI_SQUAD_MAX = 19
export const COUNTER_FROM = 0.6 // מתחת לזה מהמחיר המבוקש: דחייה
const REPORT_PRICE = 0.02 // אי הדיוק במחיר אחרי דוח סקאוט
export const round500 = (v) => Math.round(v / 500) * 500

// talks = מו"מ על רכישה, contracts = מו"מ על חוזה (contracts.js), approaches = קבוצות שפנו לשחקנים שלי,
// approachFrom = מאיזה תאריך מותר להן לפנות.
// השאלות (loans.js): loanListed = מי שסימנתי להשאלה, loanOffers = הצעות של קולטות, loanTalks = מו"מ שלי על השאלה.
// rivalBids = הצעות של מועדונים אחרים על שחקנים שבמעקב שלי (rivalBids.js)
export const emptyMarket = (approachFrom, listed = [], loanListed = []) => ({
  listed, offers: [], talks: {}, pending: [], contracts: {}, approaches: [], approachFrom, loanListed, loanOffers: [], loanTalks: {}, rivalBids: [],
})

// ---------- השפעת החוזה ----------

// השווי בשוק לפי כמה עונות נשארו בחוזה. בעונה האחרונה, ובמיוחד מפתיחת בוסמן, המוכרת מתפשרת.
export function contractFactor({ contract }, bosman) {
  if (contract === 1) return bosman ? 0.55 : 0.7
  return { 3: 1.15, 4: 1.25 }[contract] ?? 1
}
export const marketValue = (career, player) => round500(player.value * contractFactor(player, isBosmanOpen(career)))

// בהעברה השחקן חותם לפחות עד סוף העונה הבאה, והשכר עולה אם הדירוג שלו כבר שווה יותר
export const moveTerms = (p) => ({ salary: Math.max(p.salary, priceOf(p).salary), contract: Math.max(p.contract, AUTO_YEARS) })

// עסקה שסוכמה כשהחלון היה סגור: { playerId, from, to, fee }. הקונה כבר שילמה.
// קדם-חוזה: { free: true, fee: 0, salary, years, bonus }. מתבצע רק בפתיחת העונה הבאה.
export const pendingDeal = (career, playerId) => career.market.pending.find((d) => d.playerId === playerId)


// ---------- קנייה ----------

// המחיר שהמוכרת רוצה: שווי, חשיבות השחקן אצלה, פער יוקרה ויריבות באותה ליגה. כשיש הצעה של מועדון אחר היא לא תמכור בפחות ממנה.
export function askingPrice(career, player) {
  const seller = career.clubs[ownerOf(player)]
  const buyer = career.clubs[career.clubId]
  const isKey = !squadOf(career, seller.id).some((p) => p.position === player.position && p.overall > player.overall)
  const mood = createRng(hashSeed(career.seed, career.year, 'ask', player.id)).range(0.95, 1.12)
  const factor =
    (isKey ? 1.2 : 1) *
    (1 + Math.max(0, seller.prestige - buyer.prestige) / 170) *
    (seller.leagueId === buyer.leagueId ? 1.1 : 1)
  const rival = career.market.rivalBids.find((b) => b.playerId === player.id)?.amount ?? 0
  return Math.max(rival, round500(marketValue(career, player) * factor * mood))
}

// טווח הדרישה הצפויה לפי האנליסט, או לפי דוח סקאוט. תמיד כולל את הדרישה האמיתית, ומצטמצם עם הרמה. null = אין אנליסט.
export function askingEstimate(career, player) {
  const error = reportOf(career, player.id) ? REPORT_PRICE : effect(career, 'analyst', 'price', career.clubId)
  if (error === null) return null
  const ask = askingPrice(career, player)
  const center = ask * (1 + createRng(hashSeed(career.seed, career.year, 'estimate', player.id)).range(-1, 1) * error)
  return [Math.min(ask, round500(center - ask * error)), Math.max(ask, round500(center + ask * error))]
}

// שחקן חזק בהרבה מרמת הקבוצה לא יבוא. בסוף הקריירה מתפשרים קצת יותר.
export const isInterested = (career, player) =>
  player.overall <= levelOf(career.clubs[career.clubId].prestige) + (player.age >= 33 ? 13 : 10)

const moreMoney = (career, action) => (career.mode === 'manager' ? 'אפשר לבקש מההנהלה במסך הכספים' : `אפשר ${action} במסך הכספים`)

// למה אי אפשר להגיש הצעה. null = אפשר.
export function offerBlock(career, player) {
  const here = player.clubId === career.clubId
  if (ownerOf(player) === career.clubId) return here ? 'השחקן כבר בסגל שלך' : 'השחקן שלך, והוא מושאל עד סוף העונה'
  const deal = pendingDeal(career, player.id)
  if (deal) return deal.to === career.clubId ? 'העסקה כבר סוכמה: הוא יצטרף בחלון הבא' : 'השחקן כבר סיכם עם קבוצה אחרת'
  if (player.loan && !here) return 'הוא מושאל עד סוף העונה. אפשר להגיש הצעה אחרי שיחזור למועדון שלו'
  if (!isInterested(career, player)) return 'השחקן לא מעוניין: הקבוצה שלך חלשה מדי בשבילו כרגע'
  const club = career.clubs[career.clubId]
  const full = roomBlock(career, player, { nextOnly: here }) // מושאל שאצלי כבר תופס מקום העונה
  if (full) return full
  const talk = career.market.talks[player.id]
  if (talk?.closedUntil > career.date) return 'המועדון הפסיק את המשא ומתן. אפשר לנסות שוב בעוד כמה שבועות'
  if (committedWages(career) - (here ? hostWage(player) : 0) + moveTerms(player).salary > career.finance.wageCap) return `השכר שלו לא נכנס בתקרת השכר. ${moreMoney(career, 'להעביר כסף לתקרה')}`
  if (club.budget <= 0) return 'אין כסף בקופה'
  if (career.finance.transferBudget <= 0) return `תקציב ההעברות נגמר. ${moreMoney(career, 'להעביר אליו כסף')}`
  return null
}

export function makeOffer(career, playerId, amount) {
  const player = career.players[playerId]
  if (!player || offerBlock(career, player)) return career
  if (!Number.isInteger(amount) || amount <= 0 || amount > spendable(career)) return career

  const old = career.market.talks[playerId]
  const talk = old?.closedUntil ? undefined : old
  const ask = talk?.counter ?? askingPrice(career, player)
  if (amount >= ask) return agree(career, player, career.clubId, amount)

  const attempts = (talk?.attempts ?? 0) + 1
  const next = { attempts, lastOffer: amount, counter: talk?.counter ?? null }
  if (attempts >= MAX_ATTEMPTS) next.closedUntil = addDays(career.date, COOLDOWN)
  else if (amount >= ask * COUNTER_FROM) next.counter = round500(ask - (ask - amount) * 0.35)
  return { ...career, market: { ...career.market, talks: { ...career.market.talks, [playerId]: next } } }
}

// ---------- ביצוע עסקאות ----------

const without = (map, playerId) => Object.fromEntries(Object.entries(map).filter(([id]) => id !== playerId))
export const forgetPlayer = (market, playerId) => ({
  ...market,
  listed: market.listed.filter((id) => id !== playerId),
  offers: market.offers.filter((o) => o.playerId !== playerId),
  approaches: market.approaches.filter((a) => a.playerId !== playerId),
  talks: without(market.talks, playerId),
  contracts: without(market.contracts, playerId),
  loanListed: market.loanListed.filter((id) => id !== playerId),
  loanOffers: market.loanOffers.filter((o) => o.playerId !== playerId),
  loanTalks: without(market.loanTalks, playerId),
  rivalBids: market.rivalBids.filter((b) => b.playerId !== playerId),
})

// עסקה סוכמה: הקונה משלמת מיד. כשהחלון פתוח השחקן עובר עכשיו, אחרת העסקה ממתינה.
function agree(career, player, to, fee) {
  const deal = { playerId: player.id, from: ownerOf(player), to, fee }
  const next = pay({ ...career, market: forgetPlayer(career.market, player.id) }, to, 'buy', -fee, player.name)
  if (isWindowOpen(career)) return deliver(next, [deal])
  const waiting = { ...next, market: { ...next.market, pending: [...next.market.pending, deal] } }
  const text =
    to === career.clubId
      ? `סוכם: ${player.name} ${player.loan ? 'ייקנה' : 'יגיע'} מ${career.clubs[deal.from].name} בחלון ההעברות הבא.`
      : `סוכם: ${player.name} יעבור ל${career.clubs[to].name} בחלון ההעברות הבא.`
  return notify(waiting, 'transfer', text)
}

// השחקנים עוברים למועדון החדש, עם מספר כובע פנוי ועם החוזה שלהם שם. מושאל שנקנה על ידי הקולטת נשאר בה עם אותו מספר.
export function movePlayers(players, deals) {
  const next = { ...players }
  for (const { playerId, to, free, salary, years } of deals) {
    const { loan: _, ...player } = next[playerId]
    const number = player.clubId === to ? player.number : freeNumber(squadOf({ players: next }, to), player.position)
    next[playerId] = { ...player, clubId: to, ...(free ? { salary, contract: years } : moveTerms(player)), number }
  }
  return next
}

// המוכרת מקבלת את הכסף כשהשחקן עוזב. stayed = מזהים של מושאלים שכבר היו אצלי כשנקנו
export function collectSales(career, deals, stayed = new Set()) {
  let next = career
  for (const { playerId, from, to, fee, free } of deals) {
    const player = next.players[playerId]
    next = pay(next, from, 'sell', fee, player.name)
    if (stayed.has(playerId)) next = notify(next, 'transfer', `${player.name} כבר לא מושאל: הוא נקנה מ${next.clubs[from].name} ונשאר אצלך.`)
    else if (to === next.clubId) next = notify(next, 'transfer', `${player.name} הגיע מ${next.clubs[from].name}${free ? ' בסיום החוזה, בלי דמי העברה' : ''}.`)
    if (from === next.clubId) next = notify(next, 'transfer', free ? `החוזה של ${player.name} הסתיים והוא עבר ל${next.clubs[to].name}.` : `${player.name} נמכר ל${next.clubs[to].name}.`)
  }
  return next
}

// קבוצת מחשב שמכרה ממלאת את המקום בצעיר מקומי באותה עמדה
function refill(career, clubId, position) {
  const squad = squadOf(career, clubId)
  const keepers = squad.filter((p) => p.position === 'GK').length
  if (squad.length >= SQUAD_SIZE && keepers >= MIN_KEEPERS && squad.length - keepers >= MIN_FIELD && hasEnoughFit(squad.filter(isFit))) return career
  const id = `n${career.nextId}`
  const rng = createRng(hashSeed(career.seed, 'prospect', id))
  const prospect = createProspect(rng, { id, club: career.clubs[clubId], position, squad, age: rng.int(19, 23) })
  return { ...career, players: { ...career.players, [id]: prospect }, nextId: career.nextId + 1 }
}

export function deliver(career, deals) {
  const stayed = new Set(deals.filter((d) => career.players[d.playerId].clubId === d.to).map((d) => d.playerId))
  let next = collectSales({ ...career, players: movePlayers(career.players, deals) }, deals, stayed)
  for (const { playerId, from } of deals) if (from !== next.clubId) next = refill(next, from, next.players[playerId].position)
  next = settleCaptains(career, lockFaces(next, deals.map((d) => d.playerId).filter((id) => !stayed.has(id))))
  return { ...next, lineup: repairLineup(next.lineup, squadOf(next, next.clubId)) }
}

// מבצע את ההעברות הממתינות, אם החלון פתוח במועד הנוכחי. קדם-חוזים נשארים עד העונה הבאה.
export function executeTransfers(career) {
  const now = career.market.pending.filter((d) => !d.free)
  if (!now.length || !isWindowOpen(career)) return career
  return deliver({ ...career, market: { ...career.market, pending: career.market.pending.filter((d) => d.free) } }, now)
}

// ---------- מכירה ----------

// למה אי אפשר למכור. null = אפשר. נבדק על הסגל אחרי ההעברות הממתינות.
export function sellBlock(career, player) {
  if (player.loan) return 'הוא מושאל, ואפשר למכור אותו רק אחרי שההשאלה תיגמר'
  if (pendingDeal(career, player.id)) return 'כבר סוכמה העברה של השחקן'
  return leaveBlock(futureSquadOf(career, career.clubId), player)
}

export function clubBlock(career, buyer, squad, player, amount) {
  if (buyer.budget < amount) return `ל${buyer.name} אין כרגע את הסכום`
  if (squad.length >= AI_SQUAD_MAX) return `הסגל של ${buyer.name} מלא`
  return hasForeignRoom(career, buyer, player) ? null : `מכסת הזרים של ${buyer.name} מלאה`
}

// למה הקונה לא יכולה להשלים את ההצעה. null = יכולה.
export const buyerBlock = (career, offer) =>
  clubBlock(career, career.clubs[offer.clubId], futureSquadOf(career, offer.clubId), career.players[offer.playerId], offer.amount)

export function toggleListed(career, playerId) {
  const player = career.players[playerId]
  if (player?.clubId !== career.clubId || player.loan || pendingDeal(career, playerId)) return career
  const { listed } = career.market
  const next = listed.includes(playerId) ? listed.filter((id) => id !== playerId) : [...listed, playerId]
  return { ...career, market: { ...career.market, listed: next } }
}

export function answerOffer(career, offerId, accept) {
  const offer = career.market.offers.find((o) => o.id === offerId)
  if (!offer) return career
  if (!accept) return { ...career, market: { ...career.market, offers: career.market.offers.filter((o) => o !== offer) } }
  const player = career.players[offer.playerId]
  if (sellBlock(career, player) || buyerBlock(career, offer)) return career
  return agree(career, player, offer.clubId, offer.amount)
}

// פעם בשבוע: הצעות על שחקנים ברשימת המכירה, ולפעמים גם על מי שלא ברשימה
export function weeklyOffers(career) {
  const rng = createRng(hashSeed(career.seed, career.year, career.date, 'offers'))
  const { market, clubs, clubId } = career
  const offers = market.offers.filter((o) => o.expires > career.date && clubs[o.clubId].budget >= o.amount)
  const offered = new Set(offers.map((o) => o.playerId))
  const squad = squadOf(career, clubId).filter((p) => !p.loan && !pendingDeal(career, p.id))

  const bids = squad.filter((p) => market.listed.includes(p.id) && !offered.has(p.id) && rng.chance(BID.listed)).map((p) => [p, rng.range(0.8, 1.12)])
  if (rng.chance(BID.other) && squad.length) {
    const star = rng.pick(squad)
    if (!offered.has(star.id) && !market.listed.includes(star.id)) bids.push([star, rng.range(1.15, 1.5)])
  }
  const squads = futureSquads(career)
  let next = career
  for (const [player, factor] of bids) {
    const amount = round500(marketValue(career, player) * factor)
    const buyers = Object.values(clubs).filter((c) => {
      const gap = player.overall - levelOf(c.prestige)
      return c.id !== clubId && gap >= -5 && gap <= 10 && !clubBlock(career, c, squads[c.id], player, amount)
    })
    if (!buyers.length || amount <= 0) continue
    const buyer = rng.pick(buyers)
    offers.push({ id: `${career.date}-${player.id}`, playerId: player.id, clubId: buyer.id, amount, expires: addDays(career.date, OFFER_LIFE) })
    next = notify(next, 'offer', `${buyer.name} מציעה לרכוש את ${player.name}.`)
  }
  return { ...next, market: { ...market, offers } }
}

// ---------- חיפוש ----------

// pool: '' = שחקני כל הקבוצות, 'bosman' = רק בעונתם האחרונה, 'free' = בלי קבוצה (הליגה שלהם היא לפי הלאום, ואין מחיר), 'loan' = זמינים להשאלה
// המיון לפי פוטנציאל הוא לפי ההערכה שלי, ולא לפי הערך האמיתי
export function searchPlayers(career, { pool = '', leagueId, position, maxAge, minOverall, maxValue, onlyInterested, sort = 'overall' }) {
  const free = pool === 'free'
  const list = Object.values(free ? career.freeAgents : career.players).filter(
    (p) =>
      p.clubId !== career.clubId && ownerOf(p) !== career.clubId &&
      (pool !== 'loan' || loanAvailable(career, p)) &&
      (pool !== 'bosman' || (p.contract === 1 && !pendingDeal(career, p.id))) &&
      (!leagueId || (free ? p.nationality : career.clubs[p.clubId].leagueId) === leagueId) &&
      (!position || p.position === position) &&
      (!maxAge || p.age <= maxAge) &&
      (!minOverall || p.overall >= minOverall) &&
      (!maxValue || free || marketValue(career, p) <= maxValue) &&
      (!onlyInterested || (pool === 'loan' ? wantsLoan : isInterested)(career, p)),
  )
  const key = { overall: (p) => -p.overall, potential: (p) => -potentialGuess(career, p), age: (p) => p.age, value: (p) => marketValue(career, p) }[sort]
  return list.sort((a, b) => key(a) - key(b) || b.overall - a.overall || a.id.localeCompare(b.id))
}
