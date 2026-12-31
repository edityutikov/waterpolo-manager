import { typicalStaffCost } from '../data/staff.js'
import { SEASON_WEEKS, WEEK_SHARE } from './calendar.js'
import { WAGE_BASE, levelOf } from './players.js'
import { SQUAD_SIZE, futureSquadOf, hostWage, loanedOut, nextSquad, parentWage, squadOf } from './squads.js'

const round100 = (v) => Math.round(v / 100) * 100
const floor10 = (v) => Math.floor(v / 10) * 10

export const wageBill = (squad) => squad.reduce((s, p) => s + p.salary, 0)
// בנוער מקבל שכר רק מי שכבר יש לו חוזה בוגרים, והוא ממשיך לתפוס מקום בתקרה
export const youthWages = ({ youth }) => (youth ? wageBill([...youth.u18, ...youth.u16].filter((p) => p.contract > 0)) : 0)
// השכר שאני משלם על הסגל הזה: על מושאל אצלי רק החלק שלי, ועל מושאל שלי בחוץ מה שהקולטת לא משלמת.
// bought = מזהים של מושאלים שכבר סוכם לרכוש: הם נספרים בשכר מלא.
const squadWages = (career, squad, bought = new Set()) =>
  squad.reduce((s, p) => s + (p.loan && !bought.has(p.id) ? hostWage(p) : p.salary), 0) + loanedOut(career).reduce((s, p) => s + parentWage(p), 0)
// מה שיורד מהקופה בכל שבוע
export const payroll = (career) => squadWages(career, squadOf(career, career.clubId)) + youthWages(career)
// סך השכר השבועי הצפוי למועדון ביוקרה נתונה. ממנו נגזרות ההכנסות והמענקים.
const typicalWages = (prestige) => SQUAD_SIZE * WAGE_BASE * Math.pow(levelOf(prestige) / 50, 4)

// חסות: חלק מהשכר הצפוי, ועלות של צוות מקצועי טיפוסי ליוקרת המועדון
export const weeklySponsor = (club) => round100(typicalWages(club.prestige) * 0.78 + typicalStaffCost(club.prestige))

const TICKET = 10
// קהל במשחק בית: גודל המועדון, משיכה של היריבה, וחשיבות המשחק
export function homeGate(club, rival, comp) {
  const capacity = 200 + club.prestige * club.prestige * 0.25
  const fill = Math.min(1, 0.45 + rival.prestige / 200 + (comp === 'euro' || comp === 'playoff' ? 0.2 : comp === 'cup' ? 0.1 : 0))
  const crowd = Math.round(capacity * fill)
  return { crowd, income: crowd * TICKET }
}

// יחידת מענק מקומית: 1/18 מהשכר העונתי של מועדון ממוצע בליגה
export function prizeUnit(clubs, leagueId) {
  const list = Object.values(clubs).filter((c) => c.leagueId === leagueId)
  return typicalWages(list.reduce((s, c) => s + c.prestige, 0) / list.length) / WEEK_SHARE
}

// העונה הסדירה: הראשונה 6 יחידות, האחרונה יחידה אחת. הפלייאוף מוסיף: 4 לאלופה, 2 לפיינליסטית ו-1 לכל מפסידה בחצי הגמר.
export const leaguePrize = (unit, position, count) => round100(unit * (6 - (5 * position) / (count - 1)))
export const playoffPrize = (unit, round, won) => round100(unit * (round === 0 ? (won ? 0 : 1) : won ? 4 : 2))

const CUP_WIN = [0.3, 0.7, 1.5, 4]
const CUP_FINALIST = 1.5
export const cupPrize = (unit, stage, won) => round100(unit * (won ? CUP_WIN[stage] : stage === 3 ? CUP_FINALIST : 0))

export const EURO_ENTRY = 30000
const EURO_WIN = [15000, 15000, 15000, 40000, 60000, 200000]
export const euroPrize = (stage, outcome) =>
  outcome === 'win' ? EURO_WIN[stage] : outcome === 'draw' ? 7000 : stage === 5 ? 80000 : 0

// תנועה בקופה. אצל המשתמש נרשמת גם ביומן, וקנייה, מכירה ודמי השאלה משנים גם את תקציב ההעברות.
export function pay(career, clubId, type, amount, note = '') {
  if (!amount) return career
  const club = career.clubs[clubId]
  const next = { ...career, clubs: { ...career.clubs, [clubId]: { ...club, budget: club.budget + amount } } }
  if (clubId === career.clubId) {
    const transfer = ['buy', 'sell', 'loan'].includes(type) ? amount : 0
    next.finance = {
      ...career.finance,
      transferBudget: career.finance.transferBudget + transfer,
      ledger: [...career.finance.ledger, { date: career.date, type, amount, note }],
    }
  }
  return next
}

export function totalsByType(ledger) {
  const totals = {}
  for (const e of ledger) totals[e.type] = (totals[e.type] ?? 0) + e.amount
  return totals
}

// ---------- תקציבים (לקבוצת המשתמש בלבד) ----------

// שער ההמרה: 1 לשבוע בתקרת השכר שווה לשכר של עונה שלמה בתקציב ההעברות
export const WAGE_RATE = SEASON_WEEKS

// חלוקה בפתיחת עונה: 60% מהקופה להעברות, ומרווח מעל השכר הקיים
export function seasonBudgets(treasury, bill) {
  const cash = Math.max(0, treasury)
  return {
    transferBudget: Math.floor((cash * 0.6) / 100) * 100,
    wageCap: bill + floor10(Math.min(bill * 0.25, (cash * 0.25) / WAGE_RATE)),
  }
}

// כמה אפשר להציע עכשיו: תקציב ההעברות, אבל לא יותר ממה שיש בקופה
export const spendable = (career) => Math.max(0, Math.min(career.finance.transferBudget, career.clubs[career.clubId].budget))

// שכר שבועי שכבר התחייבנו אליו, כולל העברות ממתינות
export const committedWages = (career) => squadWages(career, futureSquadOf(career, career.clubId), new Set(career.market?.pending?.map((d) => d.playerId))) + youthWages(career)

// השכר השבועי שכבר חתום לעונה הבאה, כולל קדם-חוזים ובלי מי שהחוזה שלו נגמר
export const nextWages = (career) => wageBill(nextSquad(career)) + youthWages(career)

// הגבולות של סליידר ההמרה. אפשר להחזיר להעברות רק עד גובה הקופה ולא מתחת לשכר שהתחייבנו אליו,
// ולהגדיל את התקרה רק כל עוד הקופה מכסה עונה שלמה של המרווח. הגבולות לא משתנים תוך כדי גרירה.
export function wageCapRange(career) {
  const { wageCap, transferBudget } = career.finance
  const cash = Math.max(0, career.clubs[career.clubId].budget)
  const committed = committedWages(career)
  return {
    min: Math.min(wageCap, Math.max(committed, wageCap - floor10(Math.max(0, cash - transferBudget) / WAGE_RATE))),
    max: Math.max(wageCap, floor10(Math.min(wageCap + transferBudget / WAGE_RATE, committed + cash / WAGE_RATE))),
  }
}

export function setWageCap(career, wageCap) {
  const { min, max } = wageCapRange(career)
  if (!Number.isInteger(wageCap) || wageCap < min || wageCap > max) return career
  const transferBudget = career.finance.transferBudget - (wageCap - career.finance.wageCap) * WAGE_RATE
  return { ...career, finance: { ...career.finance, wageCap, transferBudget } }
}
