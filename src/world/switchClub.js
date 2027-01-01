// מעבר מועדון: leaveClub סוגר את המועדון ומשאיר מאמן פנוי (clubId: null), ו-joinClub נכנס למועדון חדש.
// הכול פונקציות טהורות: המצב החדש מוחזר רק כשהוא שלם.

import { START_TRUST } from '../data/board.js'
import { DEFAULT_TACTICS } from '../data/tactics.js'
import { openingTraining } from '../data/training.js'
import { boardBudgets, createBoard, goalOf, goalViews, lateGoals, leagueTarget, makeGoals, moneyText } from './board.js'
import { isSeasonOver, seasonLabel, weekOf } from './calendar.js'
import { captainCandidates } from './captain.js'
import { contractNotice } from './contracts.js'
import { cupRun, cupWinner } from './cups.js'
import { lockFaces } from './faces.js'
import { startFacilities, upgradeReserve } from './facilities.js'
import { notify } from './inbox.js'
import { autoLineup, emptyLineup } from './lineup.js'
import { endTenure, isJobless, newStint, sinceArrival, strengthOf, strengthPlace } from './manager.js'
import { leagueTable, playoffRun } from './playoffs.js'
import { FIELD_TEMPLATE, createProspect } from './players.js'
import { closeRecords, emptyRecords } from './records.js'
import { createRng, hashSeed } from './rng.js'
import { syncShortlist } from './shortlist.js'
import { SPONSOR_WEEK, legacySponsors, noSponsors, openSponsors } from './sponsors.js'
import { MIN_FIELD, MIN_KEEPERS, SQUAD_SIZE, futureSquadOf, hasEnoughFit, hasForeignRoom, isFit, squadOf } from './squads.js'
import { refreshStaffMarket, staffNotice } from './staff.js'
import { AI_SQUAD_MAX, emptyMarket } from './transfers.js'
import { cancelPrep, canCancel } from './prep.js'
import { GRADUATE_AGE, PROMOTE_AGE, createYouth, noYouth, toSenior, youthPlayers } from './youth.js'
import { playYouthRound } from './youthLeague.js'

export const noFinance = () => ({ opening: 0, ledger: [], transferBudget: 0, wageCap: 0 })
// העסקאות שסוכמו נשארות: הצד השני כבר שילם עליהן
const freshMarket = ({ market }) => ({ ...emptyMarket(market.approachFrom), pending: market.pending })

// ---------- עזיבה ----------

// עונה שנעזבה באמצע. בלי אף משחק רשמי אין מה לרשום.
function partialEntry(career) {
  const { clubId, fixtures, year } = career
  const { leagueId } = career.clubs[clubId]
  const mine = fixtures.filter((f) => f.result && sinceArrival(career, f) && (f.home === clubId || f.away === clubId))
  if (isSeasonOver(career) || !mine.length) return []
  const table = leagueTable(career, leagueId)
  const index = table.findIndex((r) => r.clubId === clubId)
  const { played, won, drawn, lost, points } = table[index]
  const winners = { league: playoffRun(career, clubId) === 'זוכה' ? clubId : null, cup: cupWinner(fixtures, 'cup', leagueId), euro: cupWinner(fixtures, 'euro') }
  return [{
    year, clubId, partial: true, ...(joinedLate(career) && { joined: true }),
    position: played ? index + 1 : null, won, drawn, lost, points,
    playoff: playoffRun(career, clubId), cup: cupRun(fixtures, 'cup', clubId), euro: cupRun(fixtures, 'euro', clubId),
    champions: null, titles: ownTitles(career, winners), scorer: null,
    prizes: career.finance.ledger.filter((e) => e.type === 'prize').reduce((s, e) => s + e.amount, 0),
    awards: [],
  }]
}

// נערים שכבר חתמו על חוזה בוגרים עולים לסגל אם יש מקום. שאר הנוער לא נשמר, כמו בכל מועדון מחשב.
function promoteSigned(career, clubId) {
  let { players } = career
  const signed = youthPlayers(career).filter((p) => p.contract > 0 && p.age >= PROMOTE_AGE).sort((a, b) => b.overall - a.overall)
  for (const p of signed) {
    const now = { ...career, players }
    const squad = squadOf(now, clubId)
    if (Math.max(squad.length, futureSquadOf(now, clubId).length) >= AI_SQUAD_MAX || !hasForeignRoom(now, career.clubs[clubId], p)) continue
    players = { ...players, [p.id]: toSenior(p, squad, career.year) }
  }
  return { ...career, players }
}

// סגל קצר מושלם בצעירים מקומיים, קודם בעמדות שחסרות
function fillSquad(career, clubId) {
  const players = { ...career.players }
  const club = career.clubs[clubId]
  let { nextId } = career
  for (;;) {
    const squad = squadOf({ players }, clubId)
    const count = (position) => squad.filter((p) => p.position === position).length
    const keepers = count('GK')
    const fit = squad.filter(isFit)
    const enough = squad.length >= SQUAD_SIZE && keepers >= MIN_KEEPERS && squad.length - keepers >= MIN_FIELD && hasEnoughFit(fit)
    if (enough) return { ...career, players, nextId }
    const gap = (position) => FIELD_TEMPLATE.filter((x) => x === position).length - count(position)
    const needsKeeper = keepers < MIN_KEEPERS || !fit.some((p) => p.position === 'GK')
    const position = needsKeeper ? 'GK' : [...new Set(FIELD_TEMPLATE)].sort((a, b) => gap(b) - gap(a))[0]
    const id = `n${nextId++}`
    const rng = createRng(hashSeed(career.seed, 'prospect', id))
    players[id] = createProspect(rng, { id, club, position, squad, age: rng.int(19, 23) })
  }
}

// הקדנציה כבר נסגרה (endTenure), והמועדון הופך לקבוצת מחשב רגילה. recap: להציג את סיכום הקדנציה.
export function leaveClub(career, { recap = true } = {}) {
  const { clubId } = career
  if (clubId === null || !isJobless(career)) return career
  // הכנות שעוד לא התחילו מתבטלות והכסף חוזר לקופה שלו
  let next = career.prep.filter(canCancel).reduce((c, e) => cancelPrep(c, e.week), career)
  const { records, legends } = closeRecords(next)
  const history = [...next.history, ...partialEntry(next)]
  next = fillSquad(promoteSigned(next, clubId), clubId)
  const captain = next.captains[clubId] ?? captainCandidates(squadOf(next, clubId))[0].id
  return syncShortlist(lockFaces({
    ...next,
    clubId: null,
    history,
    captains: { ...next.captains, [clubId]: captain },
    captainOpen: false,
    archive: { ...next.archive, [clubId]: { records, legends } },
    records: emptyRecords(),
    legends: {},
    market: freshMarket(next),
    scouting: { ...next.scouting, jobs: [] },
    youth: noYouth(),
    sponsors: noSponsors(),
    facilities: null,
    finance: noFinance(),
    board: null,
    staffMarket: [],
    prep: [],
    lineup: emptyLineup(),
    tactics: DEFAULT_TACTICS,
    training: openingTraining(),
    jobs: next.jobs && { ...next.jobs, recap },
  }))
}

// ---------- הגעה ----------

// תואר שהוכרע לפני שהגעתי לא שלי
const finalOf = (career, comp) => career.fixtures.filter((f) => f.comp === (comp === 'league' ? 'playoff' : comp) && f.result && (f.home === career.clubId || f.away === career.clubId)).at(-1)
export const ownTitles = (career, champions) =>
  Object.keys(champions).filter((k) => champions[k] === career.clubId && sinceArrival(career, finalOf(career, k) ?? { date: career.date }))

// הצטרפתי אחרי שהמועדון כבר שיחק העונה משחק רשמי
export const joinedLate = (career) =>
  career.fixtures.some((f) => f.result && !sinceArrival(career, f) && (f.home === career.clubId || f.away === career.clubId))

// ליגת הנוער של מחזורים שכבר עברו, כדי שהטבלה והסטטיסטיקה לא יתחילו ריקות
function pastYouthRounds(career) {
  const { leagueId } = career.clubs[career.clubId]
  const dates = new Set(career.fixtures.filter((f) => f.comp === 'league' && f.leagueId === leagueId && f.date < career.date).map((f) => f.date))
  return [...dates].sort().reduce(playYouthRound, career)
}

// תקציב ויעדים. בפגרה openSeason עושה את זה פעם אחת, ועד אז יש רק תקרת שכר לחידוש חוזים.
function setupBoard(career, terms) {
  const over = isSeasonOver(career)
  const { expected } = strengthPlace(career)
  const contract = over ? { years: 1, goal: 1, bonus: 0, next: terms } : { ...terms, next: null }
  let next = { ...career, board: { ...createBoard(), trust: START_TRUST, strength: strengthOf(career, career.clubId), expected, contract } }
  const { transferBudget, wageCap, staffCap } = boardBudgets(next)
  next = { ...next, finance: { ...next.finance, transferBudget: over ? 0 : transferBudget, wageCap }, board: { ...next.board, staffCap } }
  if (over) return next
  const started = next.fixtures.some((f) => f.result && (f.home === next.clubId || f.away === next.clubId))
  return { ...next, board: { ...next.board, goals: started ? lateGoals(next) : makeGoals(next), contract: { ...contract, bonus: 0 } } }
}

function setupSponsors(career) {
  if (isSeasonOver(career)) return career
  // אחרי פתיחת הליגה המועדון כבר חתום: ההכנסה השבועית הרגילה עד סוף העונה, בלי רף ובלי תשלום לאחור
  return weekOf(career) <= SPONSOR_WEEK(career) ? openSponsors(career) : { ...career, sponsors: legacySponsors(career) }
}

function welcomeText(career, terms) {
  const { name } = career.clubs[career.clubId]
  if (isSeasonOver(career)) return `ברוך הבא ל${name}. החוזה שלך מתחיל בעונת ${seasonLabel(career.year + 1)}, ואז ייקבעו התקציב והיעדים.`
  const goal = goalOf(career, 'league')
  const target = goal.skip ? '' : ` יעד הליגה: ${leagueTarget(goal)}.`
  const { transferBudget, wageCap } = career.finance
  return `ברוך הבא ל${name}. חוזה: ${terms.years === 1 ? 'עונה אחת' : `${terms.years} עונות`}. תקציב העברות ${moneyText(transferBudget)}, תקרת שכר ${moneyText(wageCap)} לשבוע.${target}`
}

export function joinClub(career, clubId, { years, goal, bonus }) {
  if (career.clubId !== null || !career.clubs[clubId]) return career
  const terms = { years, goal, bonus }
  const over = isSeasonOver(career)
  const { [clubId]: past, ...archive } = career.archive
  const since = career.date === career.calendar[0].date ? null : career.date
  const { manager, jobs } = career
  let next = {
    ...career,
    clubId,
    manager: { ...manager, stints: [...manager.stints, newStint(clubId, over ? career.year + 1 : career.year, since)] },
    archive,
    records: past?.records ?? emptyRecords(),
    legends: past?.legends ?? {},
    facilities: startFacilities(career.clubs[clubId]),
    market: freshMarket(career),
    captainOpen: true,
    lineup: autoLineup(squadOf(career, clubId)),
    jobs: { ...jobs, vacancies: jobs.vacancies.filter((v) => v.clubId !== clubId), offers: [], talk: null, recap: false },
  }
  // בפגרה בלי בוגרי נוער: על מי שמגיע ל-19 המועדון כבר החליט
  next = createYouth(next, [], over ? GRADUATE_AGE - 1 : GRADUATE_AGE)
  if (!over) next = pastYouthRounds(next)
  next = lockFaces(next)
  // הבעלים משלימים קופה חלשה לרזרבה של כמה שבועות
  const club = next.clubs[clubId]
  const budget = Math.max(club.budget, upgradeReserve(next))
  next = { ...next, clubs: { ...next.clubs, [clubId]: { ...club, budget } }, finance: { ...noFinance(), opening: budget } }
  next = setupBoard(setupSponsors(refreshStaffMarket(next)), terms)
  next = staffNotice(contractNotice(syncShortlist(next)))
  return notify(next, 'board', welcomeText(next, terms))
}

// מאמן מועסק סוגר את הקדנציה ב-'moved', בלי קנס
export const switchClub = (career, clubId, terms) =>
  joinClub(leaveClub(isJobless(career) ? career : endTenure(career, 'moved')), clubId, terms)

// מה מחכה במועדון: המעבר האמיתי, בלי לשמור אותו
export function previewJob(career, clubId, terms) {
  const next = switchClub(career, clubId, terms)
  const estimate = isSeasonOver(career)
  const { transferBudget, wageCap } = estimate ? boardBudgets({ ...next, board: { ...next.board, contract: { ...terms, next: null } }, sponsors: legacySponsors(next) }) : next.finance
  return {
    treasury: next.clubs[clubId].budget, transferBudget, wageCap, estimate,
    goals: goalViews(next).map(({ id, title, text, state }) => ({ id, title, text, skip: state === 'skip' })),
  }
}
