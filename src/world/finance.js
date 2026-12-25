import { levelOf } from './players.js'

const round100 = (v) => Math.round(v / 100) * 100

export const wageBill = (squad) => squad.reduce((s, p) => s + p.salary, 0)
// סך השכר השבועי הצפוי למועדון ביוקרה נתונה. ממנו נגזרות ההכנסות והמענקים.
const typicalWages = (prestige) => 13 * 450 * Math.pow(levelOf(prestige) / 50, 4)

export const weeklySponsor = (club) => round100(typicalWages(club.prestige) * 0.78)

const TICKET = 10
// קהל במשחק בית: גודל המועדון, משיכה של היריבה, וחשיבות המשחק
export function homeGate(club, rival, comp) {
  const capacity = 200 + club.prestige * club.prestige * 0.25
  const fill = Math.min(1, 0.45 + rival.prestige / 200 + (comp === 'euro' ? 0.2 : comp === 'cup' ? 0.1 : 0))
  const crowd = Math.round(capacity * fill)
  return { crowd, income: crowd * TICKET }
}

// יחידת מענק מקומית: שכר שבועי של מועדון ממוצע בליגה
export function prizeUnit(clubs, leagueId) {
  const list = Object.values(clubs).filter((c) => c.leagueId === leagueId)
  return typicalWages(list.reduce((s, c) => s + c.prestige, 0) / list.length)
}

// אלופה 8 יחידות, אחרונה יחידה אחת
export const leaguePrize = (unit, position, count) => round100(unit * (8 - (7 * position) / (count - 1)))

const CUP_WIN = [0.3, 0.7, 1.5, 4]
const CUP_FINALIST = 1.5
export const cupPrize = (unit, stage, won) => round100(unit * (won ? CUP_WIN[stage] : stage === 3 ? CUP_FINALIST : 0))

export const EURO_ENTRY = 30000
const EURO_WIN = [15000, 15000, 15000, 40000, 60000, 200000]
export const euroPrize = (stage, outcome) =>
  outcome === 'win' ? EURO_WIN[stage] : outcome === 'draw' ? 7000 : stage === 5 ? 80000 : 0

// תנועה כספית. אצל המשתמש נרשמת גם ביומן.
export function pay(career, clubId, type, amount, note = '') {
  if (!amount) return career
  const club = career.clubs[clubId]
  const next = { ...career, clubs: { ...career.clubs, [clubId]: { ...club, budget: club.budget + amount } } }
  if (clubId === career.clubId) {
    next.finance = { ...career.finance, ledger: [...career.finance.ledger, { day: career.day, type, amount, note }] }
  }
  return next
}

export function totalsByType(ledger) {
  const totals = {}
  for (const e of ledger) totals[e.type] = (totals[e.type] ?? 0) + e.amount
  return totals
}
