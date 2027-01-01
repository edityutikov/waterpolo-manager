// בקשות להנהלה ומו"מ על החוזה האישי של המאמן. המספרים ב-src/data/board.js.
import { COACH, COACH_GOALS, GRANT, PACE_TRUST, REQUESTS, REQUEST_GAP, TYPE_GAP, WARN_TRUST } from '../data/board.js'
import { TRACK_IDS, trackName } from '../data/facilities.js'
import { leaguePace, sponsorsWeekly } from './board.js'
import { daysBetween, isSeasonOver, weekOf, weeksLeft } from './calendar.js'
import { facilityBill, startUpgrade, upgradeBlock, upgradePlan, upgradeReserve } from './facilities.js'
import { WAGE_RATE, committedWages, homeGate, payroll, setWageCap, wageCapRange } from './finance.js'
import { notify } from './inbox.js'
import { boardRuns, endTenure, isJobless } from './manager.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { staffBill } from './staff.js'

const floor100 = (v) => Math.floor(v / 100) * 100
const floor1000 = (v) => Math.floor(v / 1000) * 1000
const floor10 = (v) => Math.floor(v / 10) * 10
const floorStep = (v) => Math.floor(v / COACH.step) * COACH.step
const moneyText = (v) => `\u2066€${v.toLocaleString('en-US')}\u2069`
const weeksText = (n) => (n === 1 ? 'שבוע' : `${n} שבועות`)
const yearsText = (n) => (n === 1 ? 'עונה אחת' : `${n} עונות`)

const active = (career) => boardRuns(career) && Boolean(career.board) && !isJobless(career)
const withBoard = (career, patch) => ({ ...career, board: { ...career.board, ...patch } })

// ---------- העודף בקופה ----------

export const fixedGates = (career) =>
  career.fixtures
    .filter((f) => f.comp === 'league' && f.home === career.clubId && !f.result)
    .reduce((s, f) => s + homeGate(career.clubs[f.home], career.clubs[f.away], f.comp).income, 0)

// מה שנשאר בקופה אחרי הרזרבה, כל מה שכבר הובטח והגירעון הקבוע הצפוי
export function surplusOf(career) {
  const { transferBudget, wageCap } = career.finance
  const weeks = weeksLeft(career)
  const fixed = payroll(career) + staffBill(career) + facilityBill(career) - sponsorsWeekly(career)
  return (
    career.clubs[career.clubId].budget -
    upgradeReserve(career) -
    transferBudget -
    Math.max(0, wageCap - committedWages(career)) * weeks -
    Math.max(0, fixed * weeks - fixedGates(career))
  )
}

// ---------- בקשות להנהלה ----------

const requestOf = (type) => REQUESTS.find((r) => r.id === type)

export function needOf(career, type) {
  const request = requestOf(type)
  if (!request) return null
  const pace = leaguePace(career)
  return request.trust + (pace === 'ahead' ? -PACE_TRUST : pace === 'behind' ? PACE_TRUST : 0)
}

// כמה שבועות עוד חסרים עד שאפשר לשלוח שוב
function waitWeeks(career, date, gap) {
  const left = Math.ceil((gap * 7 - daysBetween(date, career.date)) / 7)
  return left > 0 ? left : 0
}

export function requestBlock(career, type) {
  if (!boardRuns(career) || !career.board) return 'בקשות להנהלה קיימות רק במצב מאמן בלבד'
  if (isJobless(career)) return 'אין לך מועדון כרגע'
  if (isSeasonOver(career)) return 'העונה הסתיימה, ההנהלה תדון בבקשות בעונה הבאה'
  if (!requestOf(type)) return 'בקשה לא מוכרת'
  const sent = career.board.requests ?? {}
  const same = sent[type] ? waitWeeks(career, sent[type].date, TYPE_GAP) : 0
  const any = Math.max(0, ...Object.values(sent).map((r) => waitWeeks(career, r.date, REQUEST_GAP)))
  if (same > 0 && same >= any) return `בקשה כזו כבר נשלחה. אפשר לשלוח אותה שוב בעוד ${weeksText(same)}`
  if (any > 0) return `ההנהלה דנה בבקשה לא מזמן. אפשר לשלוח בקשה בעוד ${weeksText(any)}`
  if (TRACK_IDS.includes(type) && (!upgradePlan(career, type) || career.facilities?.[type]?.weeksLeft > 0)) return upgradeBlock(career, type)
  return null
}

// תקציב ההעברות אחרי ששילמו על המתקן: לא יותר ממה שנשאר מעל הרזרבה
const transferAfterCost = (career, cost) =>
  Math.min(career.finance.transferBudget, Math.max(0, floor100(career.clubs[career.clubId].budget - cost - upgradeReserve(career))))

export function requestPreview(career, type) {
  const plan = TRACK_IDS.includes(type) ? upgradePlan(career, type) : null
  const transferAfter = plan && !upgradeBlock(career, type) ? transferAfterCost(career, plan.cost) : null
  return { need: needOf(career, type), plan, transferAfter }
}

const answer = (career, type, ok, text) =>
  withBoard(career, { requests: { ...career.board.requests, [type]: { date: career.date, ok, text } } })

function trustText(career, need) {
  const pace = leaguePace(career)
  const why = pace === 'behind' ? `, כי אתם מתחת ליעד הליגה`
    : pace === 'ahead' ? `, גם אחרי ההקלה על עמידה מעל יעד הליגה` : ''
  return `נדחה: האמון ${Math.round(career.board.trust)} ודרוש ${need}${why}.`
}

const surplusText = (surplus) =>
  surplus > 0
    ? `העודף בקופה, אחרי רזרבה והתחייבויות, הוא רק ${moneyText(Math.floor(surplus))}`
    : 'אין עודף בקופה אחרי הרזרבה וההתחייבויות'

function grantTransfer(career) {
  const surplus = surplusOf(career)
  const amount = floor1000(surplus * (GRANT.base + (GRANT.perTrust * career.board.trust) / 100))
  if (!(amount >= GRANT.min)) return answer(career, 'transfer', false, `נדחה: ${surplusText(surplus)}. התוספת המינימלית היא ${moneyText(GRANT.min)}.`)
  const transferBudget = career.finance.transferBudget + amount
  const text = `אושר: תוספת ${moneyText(amount)} לתקציב ההעברות, מתוך עודף של ${moneyText(Math.floor(surplus))}. התקציב עכשיו ${moneyText(transferBudget)}.`
  return answer({ ...career, finance: { ...career.finance, transferBudget } }, 'transfer', true, text)
}

function grantWages(career) {
  const surplus = surplusOf(career)
  const raise = floor10(Math.min(career.finance.wageCap * GRANT.wageShare, (surplus * GRANT.wageCash) / WAGE_RATE))
  if (!(raise >= GRANT.wageMin)) {
    const least = Math.ceil((GRANT.wageMin * WAGE_RATE) / GRANT.wageCash)
    return answer(career, 'wages', false, `נדחה: ${surplusText(surplus)}. להעלאת תקרת השכר צריך עודף של ${moneyText(least)} לפחות.`)
  }
  const wageCap = career.finance.wageCap + raise
  const text = `אושר: תקרת השכר עולה ב-${moneyText(raise)}, ל-${moneyText(wageCap)} לשבוע.`
  return answer({ ...career, finance: { ...career.finance, wageCap } }, 'wages', true, text)
}

function grantConvert(career, wageCap) {
  const next = setWageCap(career, wageCap)
  const { transferBudget } = next.finance
  // הגדלת תקציב ההעברות לא נוגעת ברזרבה
  const room = Math.max(0, Math.floor(career.clubs[career.clubId].budget - upgradeReserve(career)))
  if (wageCap < career.finance.wageCap && transferBudget > room) {
    const text = `נדחה: תקציב ההעברות היה מגיע ל-${moneyText(transferBudget)}, אבל מעל הרזרבה יש בקופה רק ${moneyText(room)}.`
    return answer(career, 'convert', false, text)
  }
  return answer(next, 'convert', true, `אושר: תקרת השכר ${moneyText(wageCap)} לשבוע ותקציב ההעברות ${moneyText(transferBudget)}.`)
}

function grantUpgrade(career, type) {
  const block = upgradeBlock(career, type)
  if (block) return answer(career, type, false, `נדחה: ${block}.`)
  const { to, cost, weeks } = upgradePlan(career, type)
  const transferBudget = transferAfterCost(career, cost)
  const paid = startUpgrade(career, type)
  let next = { ...paid, finance: { ...paid.finance, transferBudget } }
  // ההנהלה אישרה את ההוצאה, ולכן היא לא נספרת נגד יעד הקופה
  const goals = next.board.goals?.map((g) => (g.kind === 'cash' && g.done === null ? { ...g, target: Math.max(0, g.target - cost) } : g))
  if (goals) next = withBoard(next, { goals })
  const cut = transferBudget < career.finance.transferBudget ? ` תקציב ההעברות ירד ל-${moneyText(transferBudget)}.` : ''
  return answer(next, type, true, `אושר: ${trackName(type)} לרמה ${to} בעלות ${moneyText(cost)}, ${weeksText(weeks)} בנייה.${cut}`)
}

function validCap(career, wageCap) {
  if (!Number.isInteger(wageCap) || wageCap % 10 !== 0 || wageCap === career.finance.wageCap) return false
  const { min, max } = wageCapRange(career)
  return wageCap >= min && wageCap <= max
}

export function makeRequest(career, type, wageCap) {
  if (requestBlock(career, type)) return career
  if (type === 'convert' && !validCap(career, wageCap)) return career
  const need = needOf(career, type)
  if (Math.round(career.board.trust) < need) return answer(career, type, false, trustText(career, need))
  if (type === 'transfer') return grantTransfer(career)
  if (type === 'wages') return grantWages(career)
  if (type === 'convert') return grantConvert(career, wageCap)
  return grantUpgrade(career, type)
}

// ---------- החוזה של המאמן ----------

// המו"מ עצמו משותף להארכת חוזה ולמשרה חדשה (jobs.js): trust = האמון, או ההתעניינות של המועדון החדש, ו-luck = מזל קבוע לכל משא ומתן

const preferredYears = (trust) => (trust >= 75 ? 3 : trust >= 55 ? 2 : 1)
const validYears = (years) => Number.isInteger(years) && years >= 1 && years <= COACH.maxYears
const validGoal = (goal) => Number.isInteger(goal) && goal >= 0 && goal < COACH_GOALS.length
const validBonus = (bonus) => Number.isInteger(bonus) && bonus >= 0 && bonus <= COACH.maxBonus && bonus % COACH.step === 0

// תקרת הבונוס הנסתרת. null = ההנהלה לא מוכנה לאורך הזה.
export function limitAt(trust, luck, years, goal) {
  if (!validYears(years) || !validGoal(goal)) return null
  const preferred = preferredYears(trust)
  if (years >= preferred + 2) return null
  const limit =
    (COACH.trustBonus * (trust - COACH.trust)) / (100 - COACH.trust) + COACH.goalBonus[goal] + luck - COACH.yearCost * Math.max(0, years - preferred)
  return clamp(limit, 0, COACH.maxBonus)
}

export function openingTerms(trust, luck) {
  const years = preferredYears(trust)
  return { years, goal: 1, bonus: floorStep(0.6 * limitAt(trust, luck, years, 1)), rounds: 0 }
}

const sameTerms = (a, b) => a.years === b.years && a.goal === b.goal && a.bonus === b.bonus

// למה אי אפשר להציע את התנאים האלה. null = אפשר. limitOf(years, goal) = התקרה
export function termsBlock(talk, { years, goal, bonus }, limitOf) {
  if (!validYears(years)) return 'אורך החוזה לא אפשרי'
  if (!validGoal(goal)) return 'רמת היעד לא אפשרית'
  if (!validBonus(bonus)) return 'הבונוס לא אפשרי'
  if (sameTerms({ years, goal, bonus }, talk)) return null
  if (talk.rounds >= COACH.maxRounds) return 'זו ההצעה הסופית: אפשר לחתום עליה או לוותר'
  return limitOf(years, goal) === null ? 'ההנהלה לא מוכנה לחוזה באורך כזה' : null
}

// null = התנאים התקבלו, ואחרת המשא ומתן עם ההצעה הנגדית שלהם. נקרא רק אחרי termsBlock.
export function answerTerms(talk, { years, goal, bonus }, limitOf) {
  const limit = limitOf(years, goal)
  if (sameTerms({ years, goal, bonus }, talk) || bonus <= limit) return null
  // ההנהלה סוגרת חצי מהפער עד התקרה. הצעה קודמת שמעל התקרה יורדת אליה.
  const middle = (Math.min(talk.bonus, limit) + limit) / 2
  const counter = Math.min(floorStep(limit), Math.ceil(middle / COACH.step) * COACH.step)
  return { ...talk, years, goal, bonus: counter, rounds: talk.rounds + 1 }
}

const luckOf = (career) => createRng(hashSeed(career.seed, career.year, 'coach')).range(0, COACH.luck)
export const coachLimit = (career, years, goal) => (active(career) ? limitAt(career.board.trust, luckOf(career), years, goal) : null)

export const termsText = ({ years, goal, bonus }) => `${yearsText(years)}, יעד ${COACH_GOALS[goal].name}, בונוס ${bonus}% לתקציב ההעברות`

const lastSeason = (career) => active(career) && career.board.contract.years === 1 && !career.board.contract.next

function openTalk(career) {
  const talk = openingTerms(career.board.trust, luckOf(career))
  return notify(withBoard(career, { talk }), 'board', `ההנהלה מציעה להאריך את החוזה: ${termsText(talk)}.`)
}

const dropTalk = (career) =>
  notify(withBoard(career, { talk: null }), 'board', 'ההנהלה ביטלה את הצעת ההארכה בגלל ירידה באמון.')

export function coachWeek(career) {
  if (!lastSeason(career)) return career
  const { talk, trust } = career.board
  if (talk) return trust < WARN_TRUST ? dropTalk(career) : career
  const week = weekOf(career)
  if (week >= COACH.offerWeek && trust >= COACH.trust) return openTalk(career)
  if (week !== COACH.noticeWeek) return career
  const text = `ההנהלה לא מתכוונת לחדש את החוזה באמון הנוכחי (${Math.round(trust)}). להצעת הארכה צריך אמון ${COACH.trust} לפחות.`
  return notify(career, 'board', text)
}

export function coachTalkBlock(career, terms) {
  if (!active(career) || !career.board.talk) return 'אין הצעת חוזה פתוחה'
  return terms ? termsBlock(career.board.talk, terms, (years, goal) => coachLimit(career, years, goal)) : null
}

export function negotiateCoach(career, terms) {
  if (!terms || coachTalkBlock(career, terms)) return career
  const { years, goal, bonus } = terms
  const { talk, contract } = career.board
  const counter = answerTerms(talk, terms, (y, g) => coachLimit(career, y, g))
  if (counter) return withBoard(career, { talk: counter })
  const next = withBoard(career, { contract: { ...contract, next: { years, goal, bonus } }, talk: null })
  return notify(next, 'board', `נחתם חוזה חדש מהעונה הבאה: ${termsText(terms)}.`)
}

export const awaitingCoach = (career) => lastSeason(career) && isSeasonOver(career) && Boolean(career.board.talk)

export function closeCoachContract(career) {
  if (!lastSeason(career)) return career
  let next = career
  if (!next.board.talk && next.board.trust >= COACH.trust) next = openTalk(next)
  if (next.board.talk && next.board.trust < WARN_TRUST) next = dropTalk(next)
  return next.board.talk ? next : endTenure(next, 'contract')
}

export const leaveAtEnd = (career) => (awaitingCoach(career) ? endTenure(career, 'contract') : career)
