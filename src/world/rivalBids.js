import { addDays, isWindowOpen } from './calendar.js'
import { notify } from './inbox.js'
import { levelOf } from './players.js'
import { pay } from './finance.js'
import { createRng, hashSeed } from './rng.js'
import { futureSquadOf, ownerOf } from './squads.js'
import { clubBlock, deliver, forgetPlayer, marketValue, pendingDeal, round500 } from './transfers.js'

// הצעות רכישה של מועדוני מחשב על שחקנים שבמעקב שלי: career.market.rivalBids = [{ playerId, clubId, amount, until }].
// ההצעה מוכרעת אחרי שבוע עד שבועיים, והשחקן עובר באמת. עד אז אפשר להקדים אותם (askingPrice לא יורד מתחת להצעה).

export const RIVAL_MAX = 2
const CHANCE = 0.2 // בשבוע, על אחד ממי שבמעקב
const MOVES = 0.5
const GAP = [-5, 10] // הדירוג שלו מול רמת הקונה, כמו בהצעות על השחקנים שלי

// שחקן של קבוצת מחשב, שאפשר לקנות עכשיו
const isBuyable = (career, p) => Boolean(p) && !p.loan && p.clubId !== career.clubId && p.contract > 0 && !pendingDeal(career, p.id)

function decide(career, bid) {
  const market = { ...career.market, rivalBids: career.market.rivalBids.filter((b) => b !== bid) }
  const player = career.players[bid.playerId]
  const next = { ...career, market }
  if (!isBuyable(career, player) || !isWindowOpen(career)) return next
  const buyer = career.clubs[bid.clubId]
  const rng = createRng(hashSeed(career.seed, career.year, bid.until, 'rivalDeal', bid.playerId))
  const from = ownerOf(player)
  if (buyer.id === from || !rng.chance(MOVES) || clubBlock(next, buyer, futureSquadOf(next, buyer.id), player, bid.amount)) {
    return notify(next, 'transfer', `${player.name} נשאר ב${career.clubs[from].name}: ההצעה של ${buyer.name} לא התקבלה.`)
  }
  const paid = pay({ ...next, market: forgetPlayer(market, player.id) }, buyer.id, 'buy', -bid.amount, player.name)
  return notify(deliver(paid, [{ playerId: player.id, from, to: buyer.id, fee: bid.amount }]), 'transfer', `${player.name} מהמעקב שלך עבר מ${career.clubs[from].name} ל${buyer.name}.`)
}

// פעם בשבוע, אחרי המעבר לתאריך החדש ולפני בדיקת המעקב. ההודעה על הצעה חדשה היא של shortlist.js.
export function rivalWeek(career) {
  let next = career
  for (const bid of career.market.rivalBids) if (bid.until <= career.date || !isWindowOpen(career)) next = decide(next, bid)
  if (!isWindowOpen(next) || next.market.rivalBids.length >= RIVAL_MAX) return next
  const rng = createRng(hashSeed(career.seed, career.year, career.date, 'rivalBid'))
  if (!rng.chance(CHANCE)) return next
  const wanted = Object.keys(next.shortlist).map((id) => next.players[id]).filter((p) => isBuyable(next, p) && !next.market.rivalBids.some((b) => b.playerId === p.id))
  if (!wanted.length) return next
  const player = rng.pick(wanted)
  const amount = round500(marketValue(next, player) * rng.range(1, 1.3))
  const buyers = Object.values(next.clubs).filter((club) => {
    const gap = player.overall - levelOf(club.prestige)
    return club.id !== next.clubId && club.id !== player.clubId && gap >= GAP[0] && gap <= GAP[1] && !clubBlock(next, club, futureSquadOf(next, club.id), player, amount)
  })
  if (!buyers.length || amount <= 0) return next
  const bid = { playerId: player.id, clubId: rng.pick(buyers).id, amount, until: addDays(next.date, 7 * rng.int(1, 2)) }
  return { ...next, market: { ...next.market, rivalBids: [...next.market.rivalBids, bid] } }
}
