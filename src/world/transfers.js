import { pay } from './finance.js'
import { notify } from './inbox.js'
import { repairLineup } from './lineup.js'
import { createProspect, freeNumber, levelOf } from './players.js'
import { createRng, hashSeed } from './rng.js'
import { MIN_FIELD, MIN_KEEPERS, SQUAD_MAX, squadOf } from './squads.js'

export const MAX_ATTEMPTS = 3
const COOLDOWN = 6 // מועדים עד שאפשר לחזור לשולחן
const OFFER_LIFE = 4
const AI_SQUAD_MAX = 16
const COUNTER_FROM = 0.6 // מתחת לזה מהמחיר המבוקש: דחייה
const round500 = (v) => Math.round(v / 500) * 500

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
  return round500(player.value * factor * mood)
}

// שחקן חזק בהרבה מרמת הקבוצה לא יבוא. בסוף הקריירה מתפשרים קצת יותר.
export const isInterested = (career, player) =>
  player.overall <= levelOf(career.clubs[career.clubId].prestige) + (player.age >= 33 ? 13 : 10)

// למה אי אפשר להגיש הצעה. null = אפשר.
export function offerBlock(career, player) {
  if (player.clubId === career.clubId) return 'השחקן כבר בסגל שלך'
  if (!isInterested(career, player)) return 'השחקן לא מעוניין: הקבוצה שלך חלשה מדי בשבילו כרגע'
  if (squadOf(career, career.clubId).length >= SQUAD_MAX) return `הסגל מלא (${SQUAD_MAX} שחקנים)`
  const talk = career.market.talks[player.id]
  if (talk?.closedUntil > career.day) return 'המועדון הפסיק את המשא ומתן. אפשר לנסות שוב בעוד כמה שבועות'
  if (career.clubs[career.clubId].budget <= 0) return 'אין כסף בקופה'
  return null
}

export function makeOffer(career, playerId, amount) {
  const player = career.players[playerId]
  if (!player || offerBlock(career, player)) return career
  if (!Number.isInteger(amount) || amount <= 0 || amount > career.clubs[career.clubId].budget) return career

  const old = career.market.talks[playerId]
  const talk = old?.closedUntil ? undefined : old
  const ask = talk?.counter ?? askingPrice(career, player)
  if (amount >= ask) return completePurchase(career, player, amount)

  const attempts = (talk?.attempts ?? 0) + 1
  const next = { attempts, lastOffer: amount, counter: talk?.counter ?? null }
  if (attempts >= MAX_ATTEMPTS) next.closedUntil = career.day + COOLDOWN
  else if (amount >= ask * COUNTER_FROM) next.counter = round500(ask - (ask - amount) * 0.35)
  return { ...career, market: { ...career.market, talks: { ...career.market.talks, [playerId]: next } } }
}

const forgetPlayer = (market, playerId) => ({
  listed: market.listed.filter((id) => id !== playerId),
  offers: market.offers.filter((o) => o.playerId !== playerId),
  talks: Object.fromEntries(Object.entries(market.talks).filter(([id]) => id !== playerId)),
})

function completePurchase(career, player, fee) {
  const seller = career.clubs[player.clubId]
  const mine = squadOf(career, career.clubId)
  const players = {
    ...career.players,
    [player.id]: { ...player, clubId: career.clubId, number: freeNumber(mine, player.position) },
  }
  // קבוצת המחשב ממלאת את המקום בצעיר באותה עמדה
  const sellerSquad = squadOf({ players }, seller.id)
  let nextId = career.nextId
  if (sellerSquad.length < MIN_KEEPERS + MIN_FIELD) {
    const id = `n${nextId++}`
    const rng = createRng(hashSeed(career.seed, 'prospect', id))
    players[id] = createProspect(rng, { id, club: seller, position: player.position, squad: sellerSquad, age: rng.int(19, 23) })
  }
  let next = { ...career, players, nextId, market: forgetPlayer(career.market, player.id) }
  next = pay(next, career.clubId, 'buy', -fee, player.name)
  next = pay(next, seller.id, 'sell', fee)
  return notify(next, 'transfer', `${player.name} הגיע מ${seller.name}.`)
}

// ---------- מכירה ----------

// למה אי אפשר למכור. null = אפשר.
export function sellBlock(career, player) {
  const squad = squadOf(career, career.clubId)
  const keepers = squad.filter((p) => p.position === 'GK').length
  if (player.position === 'GK') return keepers <= MIN_KEEPERS ? `חייבים להישאר ${MIN_KEEPERS} שוערים בסגל` : null
  return squad.length - keepers <= MIN_FIELD ? `חייבים להישאר ${MIN_FIELD} שחקני שדה בסגל` : null
}

export function toggleListed(career, playerId) {
  if (career.players[playerId]?.clubId !== career.clubId) return career
  const { listed } = career.market
  const next = listed.includes(playerId) ? listed.filter((id) => id !== playerId) : [...listed, playerId]
  return { ...career, market: { ...career.market, listed: next } }
}

export function answerOffer(career, offerId, accept) {
  const offer = career.market.offers.find((o) => o.id === offerId)
  if (!offer) return career
  const without = { ...career, market: { ...career.market, offers: career.market.offers.filter((o) => o !== offer) } }
  if (!accept) return without
  const player = career.players[offer.playerId]
  const buyer = career.clubs[offer.clubId]
  if (sellBlock(career, player) || buyer.budget < offer.amount) return career

  const number = freeNumber(squadOf(career, buyer.id), player.position)
  const players = { ...career.players, [player.id]: { ...player, clubId: buyer.id, number } }
  let next = { ...career, players, market: forgetPlayer(career.market, player.id) }
  next.lineup = repairLineup(career.lineup, squadOf(next, career.clubId))
  next = pay(next, career.clubId, 'sell', offer.amount, player.name)
  next = pay(next, buyer.id, 'buy', -offer.amount)
  return notify(next, 'transfer', `${player.name} נמכר ל${buyer.name}.`)
}

// פעם בשבוע: הצעות על שחקנים ברשימת המכירה, ולפעמים גם על מי שלא ברשימה
export function weeklyOffers(career) {
  const rng = createRng(hashSeed(career.seed, career.year, career.day, 'offers'))
  const { market, clubs, clubId } = career
  const offers = market.offers.filter((o) => o.expires > career.day && clubs[o.clubId].budget >= o.amount)
  const pending = new Set(offers.map((o) => o.playerId))
  const squad = squadOf(career, clubId)
  const sizes = {}
  for (const p of Object.values(career.players)) sizes[p.clubId] = (sizes[p.clubId] ?? 0) + 1

  const bids = squad.filter((p) => market.listed.includes(p.id) && !pending.has(p.id) && rng.chance(0.5)).map((p) => [p, rng.range(0.8, 1.12)])
  if (rng.chance(0.08)) {
    const star = rng.pick(squad)
    if (!pending.has(star.id) && !market.listed.includes(star.id)) bids.push([star, rng.range(1.15, 1.5)])
  }
  let next = career
  for (const [player, factor] of bids) {
    const amount = round500(player.value * factor)
    const buyers = Object.values(clubs).filter((c) => {
      const gap = player.overall - levelOf(c.prestige)
      return c.id !== clubId && c.budget >= amount && sizes[c.id] < AI_SQUAD_MAX && gap >= -5 && gap <= 10
    })
    if (!buyers.length || amount <= 0) continue
    const buyer = rng.pick(buyers)
    offers.push({ id: `${career.year}-${career.day}-${player.id}`, playerId: player.id, clubId: buyer.id, amount, expires: career.day + OFFER_LIFE })
    next = notify(next, 'offer', `${buyer.name} מציעה לרכוש את ${player.name}.`)
  }
  return { ...next, market: { ...market, offers } }
}

// ---------- חיפוש ----------

export function searchPlayers(career, { leagueId, position, maxAge, minOverall, maxValue, onlyInterested, sort = 'overall' }) {
  const list = Object.values(career.players).filter(
    (p) =>
      p.clubId !== career.clubId &&
      (!leagueId || career.clubs[p.clubId].leagueId === leagueId) &&
      (!position || p.position === position) &&
      (!maxAge || p.age <= maxAge) &&
      (!minOverall || p.overall >= minOverall) &&
      (!maxValue || p.value <= maxValue) &&
      (!onlyInterested || isInterested(career, p)),
  )
  const key = { overall: (p) => -p.overall, potential: (p) => -p.potential, age: (p) => p.age, value: (p) => p.value }[sort]
  return list.sort((a, b) => key(a) - key(b) || b.overall - a.overall || a.id.localeCompare(b.id))
}
