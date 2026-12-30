import { settleCaptains } from './captain.js'
import { addDays, isBosmanOpen, isWindowOpen } from './calendar.js'
import { lockFaces } from './faces.js'
import { committedWages, pay, spendable } from './finance.js'
import { notify } from './inbox.js'
import { repairLineup } from './lineup.js'
import { AUTO_YEARS, createProspect, freeNumber, levelOf, priceOf } from './players.js'
import { createRng, hashSeed } from './rng.js'
import { effect } from './staff.js'
import { MIN_FIELD, MIN_KEEPERS, SQUAD_SIZE, futureSquadOf, futureSquads, hasEnoughFit, hasForeignRoom, isFit, leaveBlock, roomBlock, squadOf } from './squads.js'

export const MAX_ATTEMPTS = 3
const COOLDOWN = 28 // ימים עד שאפשר לחזור לשולחן
const OFFER_LIFE = 21 // ימים
// סיכוי שבועי להצעה: על שחקן ברשימת המכירה, ועל מי שלא ברשימה
const BID = { listed: 0.25, other: 0.04 }
const AI_SQUAD_MAX = 19
const COUNTER_FROM = 0.6 // מתחת לזה מהמחיר המבוקש: דחייה
const round500 = (v) => Math.round(v / 500) * 500

// talks = מו"מ על רכישה, contracts = מו"מ על חוזה (contracts.js), approaches = קבוצות שפנו לשחקנים שלי,
// approachFrom = מאיזה תאריך מותר להן לפנות
export const emptyMarket = (approachFrom, listed = []) => ({ listed, offers: [], talks: {}, pending: [], contracts: {}, approaches: [], approachFrom })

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

// המחיר שהמוכרת רוצה: שווי, חשיבות השחקן אצלה, פער יוקרה ויריבות באותה ליגה
export function askingPrice(career, player) {
  const seller = career.clubs[player.clubId]
  const buyer = career.clubs[career.clubId]
  const isKey = !squadOf(career, seller.id).some((p) => p.position === player.position && p.overall > player.overall)
  const mood = createRng(hashSeed(career.seed, career.year, 'ask', player.id)).range(0.95, 1.12)
  const factor =
    (isKey ? 1.2 : 1) *
    (1 + Math.max(0, seller.prestige - buyer.prestige) / 170) *
    (seller.leagueId === buyer.leagueId ? 1.1 : 1)
  return round500(marketValue(career, player) * factor * mood)
}

// טווח הדרישה הצפויה לפי האנליסט. תמיד כולל את הדרישה האמיתית, ומצטמצם עם הרמה. null = אין אנליסט.
export function askingEstimate(career, player) {
  const error = effect(career, 'analyst', 'price', career.clubId)
  if (error === null) return null
  const ask = askingPrice(career, player)
  const center = ask * (1 + createRng(hashSeed(career.seed, career.year, 'estimate', player.id)).range(-1, 1) * error)
  return [Math.min(ask, round500(center - ask * error)), Math.max(ask, round500(center + ask * error))]
}

// שחקן חזק בהרבה מרמת הקבוצה לא יבוא. בסוף הקריירה מתפשרים קצת יותר.
export const isInterested = (career, player) =>
  player.overall <= levelOf(career.clubs[career.clubId].prestige) + (player.age >= 33 ? 13 : 10)

// למה אי אפשר להגיש הצעה. null = אפשר.
export function offerBlock(career, player) {
  if (player.clubId === career.clubId) return 'השחקן כבר בסגל שלך'
  const deal = pendingDeal(career, player.id)
  if (deal) return deal.to === career.clubId ? 'העסקה כבר סוכמה: הוא יצטרף בחלון הבא' : 'השחקן כבר סיכם עם קבוצה אחרת'
  if (!isInterested(career, player)) return 'השחקן לא מעוניין: הקבוצה שלך חלשה מדי בשבילו כרגע'
  const club = career.clubs[career.clubId]
  const full = roomBlock(career, player)
  if (full) return full
  const talk = career.market.talks[player.id]
  if (talk?.closedUntil > career.date) return 'המועדון הפסיק את המשא ומתן. אפשר לנסות שוב בעוד כמה שבועות'
  if (committedWages(career) + moveTerms(player).salary > career.finance.wageCap) return 'השכר שלו לא נכנס בתקרת השכר. אפשר להעביר כסף לתקרה במסך הכספים'
  if (club.budget <= 0) return 'אין כסף בקופה'
  if (career.finance.transferBudget <= 0) return 'תקציב ההעברות נגמר. אפשר להעביר אליו כסף במסך הכספים'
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
})

// עסקה סוכמה: הקונה משלמת מיד. כשהחלון פתוח השחקן עובר עכשיו, אחרת העסקה ממתינה.
function agree(career, player, to, fee) {
  const deal = { playerId: player.id, from: player.clubId, to, fee }
  const next = pay({ ...career, market: forgetPlayer(career.market, player.id) }, to, 'buy', -fee, player.name)
  if (isWindowOpen(career)) return deliver(next, [deal])
  const waiting = { ...next, market: { ...next.market, pending: [...next.market.pending, deal] } }
  const text =
    to === career.clubId
      ? `סוכם: ${player.name} יגיע מ${career.clubs[deal.from].name} בחלון ההעברות הבא.`
      : `סוכם: ${player.name} יעבור ל${career.clubs[to].name} בחלון ההעברות הבא.`
  return notify(waiting, 'transfer', text)
}

// השחקנים עוברים למועדון החדש, עם מספר כובע פנוי ועם החוזה שלהם שם
export function movePlayers(players, deals) {
  const next = { ...players }
  for (const { playerId, to, free, salary, years } of deals) {
    const player = next[playerId]
    next[playerId] = { ...player, clubId: to, ...(free ? { salary, contract: years } : moveTerms(player)), number: freeNumber(squadOf({ players: next }, to), player.position) }
  }
  return next
}

// המוכרת מקבלת את הכסף כשהשחקן עוזב
export function collectSales(career, deals) {
  let next = career
  for (const { playerId, from, to, fee, free } of deals) {
    const player = next.players[playerId]
    next = pay(next, from, 'sell', fee, player.name)
    if (to === next.clubId) next = notify(next, 'transfer', `${player.name} הגיע מ${next.clubs[from].name}${free ? ' בסיום החוזה, בלי דמי העברה' : ''}.`)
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

function deliver(career, deals) {
  let next = collectSales({ ...career, players: movePlayers(career.players, deals) }, deals)
  for (const { playerId, from } of deals) if (from !== next.clubId) next = refill(next, from, next.players[playerId].position)
  next = settleCaptains(career, lockFaces(next, deals.map((d) => d.playerId)))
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
  if (pendingDeal(career, player.id)) return 'כבר סוכמה העברה של השחקן'
  return leaveBlock(futureSquadOf(career, career.clubId), player)
}

function clubBlock(career, buyer, squad, player, amount) {
  if (buyer.budget < amount) return `ל${buyer.name} אין כרגע את הסכום`
  if (squad.length >= AI_SQUAD_MAX) return `הסגל של ${buyer.name} מלא`
  return hasForeignRoom(career, buyer, player) ? null : `מכסת הזרים של ${buyer.name} מלאה`
}

// למה הקונה לא יכולה להשלים את ההצעה. null = יכולה.
export const buyerBlock = (career, offer) =>
  clubBlock(career, career.clubs[offer.clubId], futureSquadOf(career, offer.clubId), career.players[offer.playerId], offer.amount)

export function toggleListed(career, playerId) {
  if (career.players[playerId]?.clubId !== career.clubId || pendingDeal(career, playerId)) return career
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
  const squad = squadOf(career, clubId).filter((p) => !pendingDeal(career, p.id))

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

// pool: '' = שחקני כל הקבוצות, 'bosman' = רק בעונתם האחרונה, 'free' = בלי קבוצה (הליגה שלהם היא לפי הלאום, ואין מחיר)
export function searchPlayers(career, { pool = '', leagueId, position, maxAge, minOverall, maxValue, onlyInterested, sort = 'overall' }) {
  const free = pool === 'free'
  const list = Object.values(free ? career.freeAgents : career.players).filter(
    (p) =>
      p.clubId !== career.clubId &&
      (pool !== 'bosman' || (p.contract === 1 && !pendingDeal(career, p.id))) &&
      (!leagueId || (free ? p.nationality : career.clubs[p.clubId].leagueId) === leagueId) &&
      (!position || p.position === position) &&
      (!maxAge || p.age <= maxAge) &&
      (!minOverall || p.overall >= minOverall) &&
      (!maxValue || free || marketValue(career, p) <= maxValue) &&
      (!onlyInterested || isInterested(career, p)),
  )
  const key = { overall: (p) => -p.overall, potential: (p) => -p.potential, age: (p) => p.age, value: (p) => marketValue(career, p) }[sort]
  return list.sort((a, b) => key(a) - key(b) || b.overall - a.overall || a.id.localeCompare(b.id))
}
