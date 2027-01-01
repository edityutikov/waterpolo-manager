// ההנהלה, רק במצב 'manager': career.board. תקציבים, יעדים, אמון, אולטימטום ופיטורים. המספרים ב-src/data/board.js.

import {
  BUDGET, GRACE_GAMES, MATCH, MIN_PLAYED, REASONS, REST_TRUST, SAFE_TRUST, SEASON, START_TRUST, SUMMER_DRIFT, TARGETS, TROPHY_TRUST,
  COACH, FLOOR_TRUST, ULTIMATUM_GAMES, ULTIMATUM_TRUST, WARN_TRUST, YOUTH_AGE, YOUTH_GOAL,
} from '../data/board.js'
import { typicalStaffCost } from '../data/staff.js'
import { SEASON_WEEKS, isSeasonOver, weeksLeft } from './calendar.js'
import { COMP_NAMES, CUP_FINAL, EURO_FINAL, EURO_KNOCKOUT, cupRun, firstCupStage, isKnockout, roundName } from './cups.js'
import { facilityBill, upgradeReserve } from './facilities.js'
import { committedWages, homeGate, leaguePrize, payroll, prizeUnit } from './finance.js'
import { notify } from './inbox.js'
import { boardRuns, endTenure, isJobless, matchOutcome, strengthOf, strengthPlace, trophyOf } from './manager.js'
import { PLAYOFF_TEAMS, clubSeries, leagueTable } from './playoffs.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { squadOf } from './squads.js'
import { staffBill } from './staff.js'

const LOG_MAX = 20
const REASON_DATES = 5
const REASON_MIN = 0.3
const YOUTH_GAMES = 3 // פחות משחקי ליגה מזה: אין יעד צעירים למי שהגיע מאוחר

const floor10 = (v) => Math.floor(v / 10) * 10
const ceil10 = (v) => Math.ceil(v / 10) * 10
const floor100 = (v) => Math.floor(v / 100) * 100
const round1 = (v) => Math.round(v * 10) / 10
const round1000 = (v) => Math.round(v / 1000) * 1000
export const moneyText = (v) => `\u2066€${v.toLocaleString('en-US')}\u2069`

const playsIn = (f, id) => f.home === id || f.away === id
const mineOf = (career, comp) => career.fixtures.filter((f) => (!comp || f.comp === comp) && playsIn(f, career.clubId))
const rivalOf = (career, f) => (f.home === career.clubId ? f.away : f.home)
export const goalOf = (career, id) => career.board?.goals.find((g) => g.id === id)
const running = (career) => boardRuns(career) && Boolean(career.board) && !isJobless(career)
const withBoard = (career, patch) => ({ ...career, board: { ...career.board, ...patch } })

// ---------- תקציבים ----------

export const reserveOf = upgradeReserve
export const sponsorsWeekly = (career) => (career.sponsors?.main?.base ?? 0) + (career.sponsors?.kit?.base ?? 0)

// בפתיחת עונה: על עונה שלמה. למאמן שהגיע באמצע: על השבועות ומשחקי הבית שנשארו. אחרי סוף העונה: הערכה לעונה הבאה.
export function boardBudgets(career) {
  const { clubId, clubs, board } = career
  const club = clubs[clubId]
  const bill = payroll(career)
  const staff = staffBill(career)
  const reserve = reserveOf(career)
  const { expected, teams } = strengthPlace(career)
  const over = isSeasonOver(career)
  const weeks = over ? SEASON_WEEKS : weeksLeft(career)
  const gates = mineOf(career, 'league')
    .filter((f) => f.home === clubId && (over || !f.result))
    .reduce((s, f) => s + homeGate(club, clubs[f.away], f.comp).income, 0)
  const prize = leaguePrize(prizeUnit(clubs, club.leagueId), (board?.expected || expected) - 1, teams)
  const balance = (sponsorsWeekly(career) - bill - staff - facilityBill(career)) * weeks + gates + prize
  const free = Math.max(0, club.budget - reserve + Math.min(0, balance))
  const share = (BUDGET.share + (BUDGET.perTrust * (board?.trust ?? START_TRUST)) / 100) * (1 + (board?.contract.bonus ?? 0) / 100)
  return {
    reserve,
    balance,
    free,
    transferBudget: floor100(free * Math.min(BUDGET.maxShare, share)),
    wageCap: Math.max(committedWages(career), bill + floor10(Math.min(bill * BUDGET.wageRoom, (free * BUDGET.wageCash) / SEASON_WEEKS))),
    staffCap: ceil10(Math.max(staff, typicalStaffCost(club.prestige) * BUDGET.staff)),
  }
}

// ---------- פתיחת עונה ----------

export const createBoard = () => ({
  trust: START_TRUST,
  strength: 0,
  expected: 0,
  warned: false,
  played: 0,
  run: 0,
  goals: [],
  youthApps: 0,
  log: [],
  ultimatum: null,
  graceUntil: 0,
  requests: {},
  contract: { years: COACH.years, goal: 1, bonus: 0, next: null },
  talk: null,
  staffCap: 0,
})

export function openBoard(career) {
  if (!boardRuns(career) || isJobless(career)) return career
  const board = {
    ...(career.board ?? createBoard()),
    warned: false,
    played: 0,
    run: 0,
    youthApps: 0,
    ultimatum: null,
    graceUntil: 0,
    goals: [],
    strength: strengthOf(career, career.clubId),
    expected: strengthPlace(career).expected,
  }
  const draft = { ...career, board }
  const { transferBudget, wageCap, staffCap } = boardBudgets(draft)
  let next = { ...draft, finance: { ...career.finance, transferBudget, wageCap }, board: { ...board, staffCap } }
  // היעדים נקבעים מול התקציב שהוקצה, והבונוס מהחוזה מנוצל פעם אחת
  next = withBoard(next, { goals: makeGoals(next), contract: { ...board.contract, bonus: 0 } })
  const text = `ההנהלה הקצתה ${moneyText(transferBudget)} להעברות ותקרת שכר של ${moneyText(wageCap)} לשבוע. יעד הליגה: ${leagueTarget(goalOf(next, 'league'))}.`
  return notify(next, 'board', text)
}

// שלבי היעד בליגה, מהקשה לקל
const ladderOf = (teams) => ['title', 'final', ...Array.from({ length: Math.max(0, teams - PLAYOFF_TEAMS) }, (_, i) => PLAYOFF_TEAMS + i)]
const stepFor = ({ expected, teams, lead }) => (expected === 1 ? (lead >= 3 ? 'title' : 'final') : expected <= 3 ? PLAYOFF_TEAMS : Math.min(expected + 1, teams - 1))
const leagueTo = (target) => {
  const isPlace = typeof target === 'number'
  return { id: 'league', kind: isPlace ? 'place' : target, place: isPlace ? target : null, done: null }
}

// place: למי שהגיע באמצע העונה, המקום החזוי. היעד לא קשה ממה שהוא מצדיק.
function leagueGoal(career, place = null) {
  const now = strengthPlace(career)
  const ladder = ladderOf(now.teams)
  const step = Math.max(ladder.indexOf(stepFor(now)), place ? ladder.indexOf(stepFor({ ...now, expected: place, lead: 0 })) : 0)
  const shift = 1 - (career.board?.contract.goal ?? 1) // 2 = דרגה קשה יותר, 0 = קלה יותר
  return leagueTo(ladder[clamp(step + shift, 0, ladder.length - 1)])
}

function cupGoal(career) {
  const { clubId, clubs } = career
  const entrants = [...new Set(career.fixtures.filter((f) => f.comp === 'euro').flatMap((f) => [f.home, f.away]))]
  if (entrants.includes(clubId)) {
    const power = Object.fromEntries(entrants.map((id) => [id, strengthOf(career, id)]))
    const rank = 1 + entrants.sort((a, b) => power[b] - power[a] || a.localeCompare(b, 'en', { numeric: true })).indexOf(clubId)
    if (rank <= 10) return { id: 'cup', comp: 'euro', stage: rank <= 2 ? EURO_KNOCKOUT + 1 : EURO_KNOCKOUT, done: null }
  }
  // בלי משחק גביע בפתיחה: נכנסים שלב אחד אחרי הסיבוב הראשון
  const entry = mineOf(career, 'cup')[0]?.round ?? firstCupStage(career.seeds[clubs[clubId].leagueId].length) + 1
  const { expected } = strengthPlace(career)
  const wanted = expected === 1 ? CUP_FINAL : expected <= PLAYOFF_TEAMS ? CUP_FINAL - 1 : entry + 1
  return { id: 'cup', comp: 'cup', stage: Math.min(CUP_FINAL, Math.max(wanted, entry + 1)), done: null }
}

// games: כמה משחקי ליגה נשארו למי שהגיע באמצע העונה, מתוך כמה
function extraGoal(career, games = null) {
  const { clubId, finance } = career
  const squad = squadOf(career, clubId)
  const young = squad.filter((p) => p.age <= YOUTH_AGE).length
  const eligible = []
  const youth = YOUTH_GOAL.each * Math.min(young, YOUTH_GOAL.players)
  if (young >= 2 && !games) eligible.push({ kind: 'youth', target: youth })
  if (young >= 2 && games?.left >= YOUTH_GAMES) eligible.push({ kind: 'youth', target: Math.max(1, Math.round((youth * games.left) / games.all)), rounds: games.left })
  const { reserve, balance } = boardBudgets(career)
  const cash = round1000(0.8 * Math.min(reserve, career.clubs[clubId].budget - finance.transferBudget + Math.min(0, balance)))
  if (cash >= 5000) eligible.push({ kind: 'cash', target: cash })
  if (payroll(career) <= 0.92 * finance.wageCap) eligible.push({ kind: 'wages', target: 95 })
  if (games && !eligible.length) return { id: 'extra', kind: 'wages', target: 100, done: null, skip: true }
  const rng = createRng(hashSeed(career.seed, career.year, 'boardGoal', ...(games ? [clubId] : [])))
  const pick = eligible.length ? rng.pick(eligible) : { kind: 'youth', target: YOUTH_GOAL.min }
  return { id: 'extra', ...pick, done: null }
}

// דורש board עם contract, ו-finance עם התקציבים של העונה
export const makeGoals = (career) => [leagueGoal(career), cupGoal(career), extraGoal(career)]

// ---------- יעדים למאמן שהגיע באמצע העונה. skip = כבר אי אפשר למדוד, ולכן לא נספר לטובה או לרעה ----------

const skipped = (goal) => ({ ...goal, done: null, skip: true })

// המקום בסוף העונה הסדירה אם כל משחק שנשאר ייגמר לפי הכוחות
function projectedPlace(career) {
  const { leagueId } = career.clubs[career.clubId]
  const points = Object.fromEntries(leagueTable(career, leagueId).map((r) => [r.clubId, r.points]))
  const power = Object.fromEntries(Object.keys(points).map((id) => [id, strengthOf(career, id)]))
  for (const f of career.fixtures) {
    if (f.comp !== 'league' || f.leagueId !== leagueId || f.result) continue
    const home = 1 / (1 + Math.exp(-(power[f.home] - power[f.away] + MATCH.home) / MATCH.scale))
    points[f.home] += 3 * home
    points[f.away] += 3 * (1 - home)
  }
  return 1 + Object.keys(points).filter((id) => points[id] > points[career.clubId]).length
}

function lateLeagueGoal(career) {
  const { leagueId } = career.clubs[career.clubId]
  if (mineOf(career, 'league').some((f) => !f.result)) return leagueGoal(career, projectedPlace(career))
  const series = clubSeries(career, career.clubId)
  if (series && !series.loser) return leagueTo(series.round === 1 ? 'title' : 'final')
  // ניצחו בחצי הגמר ומחכים ליריבה בגמר
  if (series?.round === 0 && series.winner === career.clubId) return leagueTo('title')
  const place = 1 + leagueTable(career, leagueId).findIndex((r) => r.clubId === career.clubId)
  return skipped(leagueTo(place))
}

function lateCupGoal(career) {
  const waiting = (comp) => mineOf(career, comp).filter((f) => !f.result).sort((a, b) => a.date.localeCompare(b.date))[0]
  // בלי משחק עדיין: פטורה מהסיבוב הראשון, ונכנסת אחריו
  const { leagueId } = career.clubs[career.clubId]
  const first = firstCupStage(career.seeds[leagueId].length)
  const later = career.fixtures.some((f) => f.comp === 'cup' && f.leagueId === leagueId && f.round > first)
  const cup = waiting('cup') ?? (!mineOf(career, 'cup').length && !later ? { round: first + 1 } : undefined)
  if (cup && cup.round < CUP_FINAL) return { id: 'cup', comp: 'cup', stage: Math.min(CUP_FINAL, cup.round + 2), done: null }
  const euro = waiting('euro')
  if (euro && euro.round < EURO_FINAL) return { id: 'cup', comp: 'euro', stage: Math.max(EURO_KNOCKOUT, Math.min(EURO_FINAL, euro.round + 2)), done: null }
  return skipped({ id: 'cup', comp: 'cup', stage: CUP_FINAL })
}

export function lateGoals(career) {
  const league = mineOf(career, 'league')
  return [lateLeagueGoal(career), lateCupGoal(career), extraGoal(career, { left: league.filter((f) => !f.result).length, all: league.length })]
}

// ---------- מצב חי ----------

export function winChance(career, fixture) {
  const mine = career.board?.strength || strengthOf(career, career.clubId)
  const home = fixture.neutral ? 0 : fixture.home === career.clubId ? MATCH.home : -MATCH.home
  const gap = mine - strengthOf(career, rivalOf(career, fixture)) + home
  return 1 / (1 + Math.exp(-gap / MATCH.scale))
}

const goalPlace = (goal) => (goal.kind === 'title' ? 1 : goal.kind === 'final' ? 2 : goal.place)

// המקום בטבלה מול היעד. null = עוד מוקדם לשפוט.
function paceOf(career) {
  const goal = goalOf(career, 'league')
  if (!goal || goal.skip || mineOf(career, 'league').filter((f) => f.result).length < MATCH.paceFrom) return null
  const place = 1 + leagueTable(career, career.clubs[career.clubId].leagueId).findIndex((r) => r.clubId === career.clubId)
  return { place, target: goalPlace(goal) }
}

const paceName = ({ place, target }) => (place < target || place === 1 ? 'ahead' : place >= target + 2 ? 'behind' : 'level')

export function leaguePace(career) {
  const pace = paceOf(career)
  return pace && paceName(pace)
}

// ---------- אמון ----------

const reached = (career, goal) => mineOf(career, goal.comp).some((f) => f.round >= goal.stage)

function addTrust(career, entries) {
  let { trust, log } = career.board
  for (const [key, delta] of entries) {
    trust = round1(clamp(trust + delta, 0, 100))
    log = [...log, { date: career.date, key, delta: round1(delta) }]
  }
  return withBoard(career, { trust, log: log.slice(-LOG_MAX) })
}

const setDone = (career, id, done) => withBoard(career, { goals: career.board.goals.map((g) => (g.id === id ? { ...g, done } : g)) })

function matchEntries(career, fixture, outcome, run) {
  const chance = winChance(career, fixture)
  const score = outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0
  const key = outcome === 'win' ? (chance < 0.4 ? 'strongWin' : 'win') : outcome === 'loss' ? (chance > 0.6 ? 'weakLoss' : 'loss') : 'draw'
  const entries = [[key, MATCH.k * (score - chance) * (fixture.comp === 'league' ? 1 : MATCH.big)]]
  if (Math.abs(run) >= MATCH.streakFrom) entries.push(run > 0 ? ['streakUp', MATCH.streak] : ['streakDown', -MATCH.streak])
  const { home, away } = fixture.result
  if (!fixture.neutral && fixture.home === career.clubId && away - home >= MATCH.routBy) entries.push(['rout', MATCH.rout])
  const pace = fixture.comp === 'league' ? paceOf(career) : null
  if (pace?.place <= pace?.target) entries.push(['onPace', MATCH.pace])
  else if (pace && paceName(pace) === 'behind') entries.push(['behind', MATCH.behind])
  return entries
}

// יעד הגביע נסגר ברגע שהשלב הושג (ההגרלה כבר בלוח) או שהקבוצה הודחה
function settleCupGoal(career, fixture, outcome) {
  const goal = goalOf(career, 'cup')
  if (!goal || goal.skip || goal.done !== null || goal.comp !== fixture.comp) return career
  const met = reached(career, goal)
  const groupsOver = goal.comp === 'euro' && fixture.round === EURO_KNOCKOUT - 1 && !mineOf(career, 'euro').some((f) => f.round >= EURO_KNOCKOUT)
  if (!met && !(isKnockout(fixture) && outcome === 'loss') && !groupsOver) return career
  const key = `${goal.comp}${met ? 'Met' : 'Missed'}`
  return addTrust(setDone(career, 'cup', met), [[key, met ? SEASON.cupMet : SEASON.cupMissed]])
}

// ---------- אולטימטום ----------

const openFixtures = (career) => mineOf(career).filter((f) => !f.result).sort((a, b) => a.date.localeCompare(b.date))

function countUltimatum(career, outcome) {
  const { ultimatum, trust, played } = career.board
  const points = ultimatum.points + (outcome === 'win' ? 3 : outcome === 'draw' ? 1 : 0)
  const games = ultimatum.games + 1
  if (points >= ultimatum.target) {
    let next = addTrust(career, [['ultimatumMet', Math.max(0, SAFE_TRUST - trust)]])
    next = withBoard(next, { ultimatum: null, graceUntil: played + GRACE_GAMES })
    return notify(next, 'board', `עמדת באולטימטום: ${points} נקודות. ההנהלה ממשיכה איתך.`)
  }
  const next = withBoard(career, { ultimatum: { ...ultimatum, points, games } })
  return games >= ULTIMATUM_GAMES ? endTenure(next, 'ultimatum') : next
}

function openUltimatum(career) {
  const { trust, played, graceUntil } = career.board
  if (trust >= ULTIMATUM_TRUST || played < Math.max(MIN_PLAYED, graceUntil)) return career
  const ahead = openFixtures(career).slice(0, ULTIMATUM_GAMES)
  if (ahead.length < ULTIMATUM_GAMES) return career
  const sum = ahead.reduce((s, f) => s + 3 * winChance(career, f), 0)
  const [, target] = TARGETS.find(([max]) => sum <= max)
  const next = withBoard(career, { ultimatum: { since: career.date, target, points: 0, games: 0 } })
  return notify(next, 'board', `אולטימטום מההנהלה: ${target} נקודות ב-${ULTIMATUM_GAMES} המשחקים הרשמיים הבאים, אחרת תפוטר. ניצחון 3, תיקו 1.`)
}

// אחרי משחק רשמי שלי, כשהגביע והפלייאוף של אותו יום כבר סוכמו
export function boardMatch(career, fixture, result) {
  const { clubId } = career
  if (!running(career) || !fixture?.result || !playsIn(fixture, clubId)) return career
  const outcome = matchOutcome(fixture, clubId)
  const { board } = career
  const run = outcome === 'win' ? Math.max(0, board.run) + 1 : outcome === 'loss' ? Math.min(0, board.run) - 1 : 0
  const young = squadOf(career, clubId).filter((p) => p.age <= YOUTH_AGE && result?.players?.[p.id]?.played).length
  let next = withBoard(career, { played: board.played + 1, run, youthApps: board.youthApps + young })
  next = addTrust(next, matchEntries(next, fixture, outcome, run))
  next = settleCupGoal(next, fixture, outcome)
  const trophy = trophyOf(next, fixture)
  if (trophy) next = addTrust(next, [['trophy', TROPHY_TRUST[trophy]]])
  next = next.board.ultimatum ? countUltimatum(next, outcome) : openUltimatum(next)
  if (isJobless(next) || next.board.warned || next.board.trust >= WARN_TRUST) return next
  return notify(withBoard(next, { warned: true }), 'board', 'ההנהלה מוטרדת מהתוצאות. האמון בך נמוך, וצריך שיפור בקרוב.')
}

// ---------- סוף עונה ----------

function leagueVerdict(goal, entry) {
  const made = entry.playoff !== null
  const met =
    goal.kind === 'title' ? entry.titles.includes('league')
      : goal.kind === 'final' ? entry.playoff === 'גמר' || entry.playoff === 'זוכה'
        : entry.position <= goal.place || made
  if (met) return { met, key: 'leagueMet', delta: SEASON.leagueMet }
  const far = goal.kind === 'place' ? entry.position - goal.place >= 2 : !made
  return { met, key: 'leagueMissed', delta: far ? SEASON.leagueFar : SEASON.leagueNear }
}

const extraMet = (career, goal) =>
  goal.kind === 'youth' ? career.board.youthApps >= goal.target
    : goal.kind === 'cash' ? career.clubs[career.clubId].budget >= goal.target
      : payroll(career) <= (career.finance.wageCap * goal.target) / 100

function verdict(career, goal, entry) {
  if (goal.id === 'league') return leagueVerdict(goal, entry)
  if (goal.id === 'cup') {
    const met = reached(career, goal)
    return { met, key: `${goal.comp}${met ? 'Met' : 'Missed'}`, delta: met ? SEASON.cupMet : SEASON.cupMissed }
  }
  const met = extraMet(career, goal)
  return { met, key: met ? 'extraMet' : 'extraMissed', delta: met ? SEASON.extraMet : SEASON.extraMissed }
}

export function closeBoard(career, entry) {
  if (!running(career)) return career
  return career.board.goals
    .filter((g) => g.done === null && !g.skip)
    .reduce((next, goal) => {
      const { met, key, delta } = verdict(next, goal, entry)
      return addTrust(setDone(next, goal.id, met), [[key, delta]])
    }, career)
}

export function judgeSeason(career) {
  if (!running(career)) return career
  let next = career
  const { ultimatum, trust } = career.board
  if (ultimatum) {
    if (trust < ULTIMATUM_TRUST) return endTenure(career, 'season')
    next = notify(withBoard(career, { ultimatum: null }), 'board', 'העונה נגמרה לפני סוף האולטימטום, וההנהלה ביטלה אותו.')
  }
  return next.board.trust < FLOOR_TRUST && next.board.warned ? endTenure(next, 'season') : next
}

export function renewBoard(career) {
  if (!running(career)) return career
  const { contract, trust } = career.board
  return withBoard(career, {
    contract: contract.next ? { ...contract.next, next: null } : { ...contract, years: Math.max(1, contract.years - 1), bonus: 0 },
    talk: null,
    // מי שחתם בפגרה עוד לא קיבל יעדים, והאמון ההתחלתי שלו לא משתנה
    trust: career.board.goals.length ? round1(trust + (REST_TRUST - trust) * SUMMER_DRIFT) : trust,
  })
}

// ---------- לתצוגה ----------

export function trustReasons(career) {
  const log = career.board?.log ?? []
  const dates = new Set([...new Set(log.map((e) => e.date))].slice(-REASON_DATES))
  const sums = {}
  for (const e of log) if (dates.has(e.date)) sums[e.key] = (sums[e.key] ?? 0) + e.delta
  return Object.entries(sums)
    .map(([key, delta]) => ({ key, text: REASONS[key], delta: round1(delta) }))
    .filter((r) => Math.abs(r.delta) >= REASON_MIN)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 3)
}

export const leagueTarget = (goal) =>
  goal.kind === 'title' ? 'אליפות' : goal.kind === 'final' ? 'גמר' : goal.place === PLAYOFF_TEAMS ? 'פלייאוף' : `מקום ${goal.place}`

export function leagueGoalText(career) {
  const goal = goalOf(career, 'league')
  return goal && !goal.skip ? `יעד: ${leagueTarget(goal)}` : ''
}

const stateOf = (goal, live) => (goal.skip ? 'skip' : goal.done === true ? 'done' : goal.done === false ? 'missed' : live)

function leagueView(career, goal) {
  const table = leagueTable(career, career.clubs[career.clubId].leagueId)
  const index = table.findIndex((r) => r.clubId === career.clubId)
  const pace = paceOf(career)
  const live = !pace ? 'open' : pace.place <= pace.target ? 'good' : paceName(pace) === 'behind' ? 'risk' : 'open'
  const text =
    goal.kind === 'title' ? 'לזכות באליפות'
      : goal.kind === 'final' ? 'להגיע לגמר הפלייאוף'
        : goal.place === PLAYOFF_TEAMS ? 'להגיע לפלייאוף' : `לסיים במקום ${goal.place} ומעלה`
  const progress = table[index].played ? `מקום ${index + 1} מתוך ${table.length}` : 'עוד לא שיחקתם'
  return { id: 'league', title: 'ליגה', text, progress, state: stateOf(goal, live) }
}

const CUP_TARGETS = { cup: { 1: 'רבע הגמר', 2: 'חצי הגמר', 3: 'גמר' }, euro: { 3: 'רבע הגמר', 4: 'חצי הגמר', 5: 'גמר' } }

function cupView(career, goal) {
  const next = openFixtures(career).find((f) => f.comp === goal.comp)
  const run = cupRun(career.fixtures, goal.comp, career.clubId)
  const progress = next ? `השלב הבא: ${roundName(goal.comp, next.round)}` : (run ?? 'עוד לא שיחקתם')
  return { id: 'cup', title: COMP_NAMES[goal.comp], text: `להגיע ל${CUP_TARGETS[goal.comp][goal.stage]}`, progress, state: stateOf(goal, 'open') }
}

function extraView(career, goal) {
  const view = (title, text, progress, live) => ({ id: 'extra', title, text, progress, state: stateOf(goal, live) })
  if (goal.kind === 'youth') {
    const { youthApps, played } = career.board
    const rounds = goal.rounds ?? mineOf(career, 'league').length
    const slow = played >= MIN_PLAYED && (youthApps / played) * rounds < goal.target
    const live = youthApps >= goal.target ? 'done' : slow ? 'risk' : 'open'
    return view('שילוב צעירים', `${goal.target} הופעות של שחקנים עד גיל ${YOUTH_AGE}`, `${youthApps} מתוך ${goal.target} הופעות`, live)
  }
  if (goal.kind === 'cash') {
    const { budget } = career.clubs[career.clubId]
    return view('יציבות כלכלית', `לסיים עם ${moneyText(goal.target)} לפחות בקופה`, `בקופה עכשיו ${moneyText(budget)}`, budget >= goal.target ? 'good' : 'risk')
  }
  const percent = career.finance.wageCap ? Math.round((payroll(career) / career.finance.wageCap) * 100) : 0
  const live = extraMet(career, goal) ? 'good' : 'risk'
  return view('משמעת שכר', `שכר של עד ${goal.target}% מהתקרה בסוף העונה`, `כרגע ${percent}% מהתקרה`, live)
}

const VIEWS = { league: leagueView, cup: cupView, extra: extraView }

export const goalViews = (career) => (career.board?.goals ?? []).map((goal) => VIEWS[goal.id](career, goal))

export const trustTone = (trust) => (trust >= REST_TRUST ? 'high' : trust >= WARN_TRUST ? 'mid' : 'low')

export function ultimatumText(career) {
  const u = career.board?.ultimatum
  if (!u) return null
  const left = ULTIMATUM_GAMES - u.games
  return `אולטימטום: ${u.points} מתוך ${u.target} נקודות, ${left === 1 ? 'נשאר משחק אחד' : `נשארו ${left} משחקים`}`
}
