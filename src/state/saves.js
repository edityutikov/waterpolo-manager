import { PORTRAIT_NAMES } from '../art/portraits.js'
import { COACH, COACH_GOALS, MODES, REASONS, REQUESTS, END_REASONS, ULTIMATUM_GAMES } from '../data/board.js'
import { AWARD_TYPES } from '../data/awards.js'
import { CLUBS } from '../data/clubs.js'
import { FOCUS_IDS, MAX_SESSIONS, MIN_SESSIONS, unitsFor, unitsUsed } from '../data/training.js'
import { ATTACK_TACTICS, DEFENSE_TACTICS, INTENSITIES, LEDGER_LABELS } from '../data/labels.js'
import { MAN_DOWN_IDS, MAN_UP_IDS, TACTIC_SIDES, TACTIC_SPOTS, validChoice } from '../data/tactics.js'
import { BUILD_WEEKS, MAX_FACILITY, TRACK_IDS } from '../data/facilities.js'
import { LEAGUES } from '../data/leagues.js'
import { OFFER_KINDS, VACANCY_MAX, VACANCY_REASONS } from '../data/jobs.js'
import { SLOTS, attrsOf } from '../data/positions.js'
import { MAX_CONTRACT, MAX_LEVEL, ROLE_IDS } from '../data/staff.js'
import { BONUS_KEYS, CAMP_DISCOUNT, GOALS, MAX_ROUNDS, MAX_YEARS as SPONSOR_YEARS, PROFILES, SLOTS as SPONSOR_SLOTS } from '../data/sponsors.js'
import { SEASON_WEEKS, TYPE_NAMES, dateOfStage, isSeasonOver, weekOf } from '../world/calendar.js'
import { CUP_FINAL, EURO_FINAL, cupStageSize, isKnockout } from '../world/cups.js'
import { SAVE_VERSION } from '../world/generateWorld.js'
import { PLAYOFF_TEAMS, leagueTable, playoffSlot, seriesLength, seriesOf } from '../world/playoffs.js'
import { POOL_MAX } from '../world/freeAgents.js'
import { INJURIES, MAX_DAYS } from '../world/injuries.js'
import { currentStint, isJobless } from '../world/manager.js'
import { MAX_YEARS } from '../world/players.js'
import { canField, isLegalLineup, lineupIds } from '../world/lineup.js'
import { leagueRounds } from '../world/schedule.js'
import { CAMP_DRILLS, FORMATS, MAX_GUESTS, YOUTH_SIDE } from '../data/prep.js'
import { validCamp } from '../world/camp.js'
import { LOAN_MAX, LOAN_ROLES } from '../world/loans.js'
import { RIVAL_MAX } from '../world/rivalBids.js'
import { REPORT_MAX } from '../world/scoutReports.js'
import { SHORTLIST_MAX, STATUSES } from '../world/shortlist.js'
import { SQUAD_MAX, futureSquads, isLegalSquad, leagueClubIds, loanedIn, loanedOut, ownerOf, rosterOf, squadOf } from '../world/squads.js'
import { DRILLS } from '../world/training.js'
import { LAYERS, LAYER_MAX, LAYER_MIN, MARKS } from '../world/youth.js'
import { canMigrate, migrateCareer } from './migrate.js'

export const SLOT_IDS = [1, 2, 3]
const keyOf = (slot) => `waterpolo-manager:save:${slot}`

const HEX = /^#[0-9a-f]{6}$/i
const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max
const isNum = (v, min, max) => Number.isFinite(v) && v >= min && v <= max
const isText = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
const has = (list, id) => list.some((x) => x.id === id)
const idsOf = (list) => list.map((x) => x.id)

const isList = (v, max, test) => Array.isArray(v) && v.length <= max && v.every(test)
const isMoney = (v) => isNum(v, -1e11, 1e11)

const validStats = ({ season, ratings }) =>
  isList(ratings, 5, (r) => isNum(r, 0, 10)) && isObject(season) && ['apps', 'goals', 'assists', 'saves', 'exclusions'].every((k) => isInt(season[k], 0, 1e5)) &&
  // קיימים רק אצל מי שכבר שיחק העונה בבוגרים, ו-conceded רק לשוער
  (season.score === undefined ? season.rated === undefined : isNum(season.score, 0, 1e4) && isInt(season.rated, 1, season.apps)) &&
  (season.conceded === undefined || isInt(season.conceded, 0, 1e5))

const FACES = new Set(PORTRAIT_NAMES)
const validFace = ({ face, mirrored }) => FACES.has(face) && (mirrored === undefined || typeof mirrored === 'boolean')
const isYear = (v) => isInt(v, 2000, 3000)

function validPlayer(p, id) {
  return (
    isObject(p) && p.id === id && isText(p.name, 60) && isInt(p.number, 1, 99) &&
    has(LEAGUES, p.nationality) && SLOTS.includes(p.position) && isInt(p.age, 14, 50) &&
    ['overall', 'potential', 'startOverall'].every((k) => isNum(p[k], 1, 99)) &&
    ['stamina', 'sharpness', 'morale'].every((k) => isNum(p[k], 0, 100)) &&
    ['salary', 'value'].every((k) => isNum(p[k], 0, 1e10)) &&
    isObject(p.attrs) && attrsOf(p.position).every((k) => isNum(p.attrs[k], 1, 99)) &&
    ['left', 'right'].includes(p.hand) && isInt(p.height, 150, 230) && isInt(p.weight, 50, 160) &&
    (p.injury === null || (isObject(p.injury) && Object.hasOwn(INJURIES, p.injury.type) && isInt(p.injury.days, 1, MAX_DAYS))) &&
    validStats(p) && isInt(p.contract, 0, MAX_YEARS) &&
    isNum(p.experience, 1, 99) && isInt(p.leadership, 1, 99) && validFace(p) &&
    (p.past === undefined || (isList(p.past, 3, (n) => isInt(n, 0, 1e6)) && p.past.length === 3)) &&
    (p.awards === undefined || isList(p.awards, 200, (a) => isObject(a) && AWARD_TYPES.includes(a.type) && isYear(a.year))) &&
    // הסטטיסטיקה של הרמה השנייה, נוער או בוגרים
    (p.elsewhere === undefined || (isObject(p.elsewhere) && validStats(p.elsewhere)))
  )
}

// השאלה: מועדון אם אחר, חלוקת שכר, ולא בעונה האחרונה בחוזה, כי הוא חייב לחזור לפני שהחוזה נגמר
const validLoan = ({ loan, clubId, contract }, clubs) =>
  loan === undefined ||
  (isObject(loan) && Object.hasOwn(clubs, loan.from) && loan.from !== clubId && isInt(loan.share, 50, 100) && LOAN_ROLES.includes(loan.role) && isDate(loan.since) &&
    isList(loan.start, 4, (n) => isInt(n, 0, 1e5)) && loan.start.length === 4 && contract !== 1)
// בבוגרים יש שכר אם ורק אם יש חוזה
const validSenior = (p, id, clubs) => validPlayer(p, id) && Object.hasOwn(clubs, p.clubId) && p.contract > 0 === p.salary > 0 && validLoan(p, clubs)

const validFreeAgents = (c) =>
  isObject(c.freeAgents) && Object.keys(c.freeAgents).length <= POOL_MAX &&
  Object.entries(c.freeAgents).every(([id, p]) => validPlayer(p, id) && p.clubId === null && p.loan === undefined && p.contract === 0 && p.salary === 0 && isInt(p.idle, 0, 100) && !Object.hasOwn(c.players, id))

// קפטן אחד לכל קבוצה, מהסגל שלה. רק אצל המשתמש הוא יכול לחסור.
const validCaptains = (c) =>
  typeof c.captainOpen === 'boolean' && isObject(c.captains) && Object.keys(c.captains).length === CLUBS.length &&
  CLUBS.every(({ id }) => (c.captains[id] === null ? id === c.clubId : Object.hasOwn(c.players, c.captains[id] ?? '') && c.players[c.captains[id]].clubId === id && !c.players[c.captains[id]].loan))

const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))

// הלוח ממוין, כל שבוע מופיע בו, הוא נגמר באירוע הסיום, והמיקום הוא תאריך של אירוע
function validCalendar({ calendar, date }) {
  return (
    isList(calendar, 200, (e, i) => isObject(e) && isDate(e.date) && Object.hasOwn(TYPE_NAMES, e.type) && isInt(e.week, 0, SEASON_WEEKS) && isInt(e.stage, 0, 60) && (i === 0 || (e.date >= calendar[i - 1].date && e.week >= calendar[i - 1].week))) &&
    new Set(calendar.map((e) => e.week)).size === SEASON_WEEKS + 1 && calendar.at(-1).type === 'end' && calendar.filter((e) => e.type === 'end').length === 1 &&
    dateOfStage(calendar, 'winter', 0) !== undefined && calendar.some((e) => e.date === date)
  )
}

const isPair = (v, max) => Array.isArray(v) && v.length === 2 && v.every((x) => isInt(x, 0, max))

function validFixture(f, c) {
  if (!isObject(f) || !isText(f.id, 40) || !['league', 'cup', 'euro', 'playoff'].includes(f.comp)) return false
  if (f.comp === 'euro' ? f.leagueId !== null : !has(LEAGUES, f.leagueId)) return false
  if (!Object.hasOwn(c.clubs, f.home) || !Object.hasOwn(c.clubs, f.away) || f.home === f.away) return false
  if (f.leagueId && [f.home, f.away].some((id) => c.clubs[id].leagueId !== f.leagueId)) return false
  if (!isInt(f.round, 0, 40)) return false
  if (f.comp === 'playoff' && !(isInt(f.round, 0, 1) && isInt(f.tie, 0, 1) && isInt(f.game, 0, seriesLength(f.leagueId, f.round) - 1))) return false
  const stage = f.comp === 'playoff' ? playoffSlot(f.leagueId, f.round, f.game) : f.round
  if (f.comp === 'league' ? !c.calendar.some((e) => e.type === 'league' && e.date === f.date) : f.date !== dateOfStage(c.calendar, f.comp, stage)) return false
  if (f.comp === 'euro' && f.round < 3 && !isInt(f.group, 0, 3)) return false
  // משחק שוחק אם ורק אם המועד שלו עבר
  if (f.date >= c.date) return f.result === null
  const r = f.result
  if (!isObject(r) || !isPair([r.home, r.away], 200) || !isList(r.quarters, 4, (q) => isPair(q, 200)) || r.quarters.length !== 4) return false
  const needsShootout = isKnockout(f) && r.home === r.away
  return needsShootout ? isPair(r.shootout, 100) && r.shootout[0] !== r.shootout[1] : r.shootout === null
}

// הסדרות נבנות נכון: 4 הראשונות, ביתיות לסירוגין, ומשחק נוסף רק כל עוד אין הכרעה
function validPlayoffs(c) {
  const games = c.fixtures.filter((f) => f.comp === 'playoff')
  if (c.date <= dateOfStage(c.calendar, 'league', 17)) return games.length === 0
  if (!games.length) return isSeasonOver(c) // עונה שהסתיימה בגרסה 7, לפני שהיה פלייאוף
  let known = 0
  for (const { id } of LEAGUES) {
    const top = leagueTable(c, id).slice(0, PLAYOFF_TEAMS).map((r) => r.clubId)
    const semis = [0, 1].map((tie) => seriesOf(c.fixtures, id, 0, tie))
    const final = seriesOf(c.fixtures, id, 1)
    if (!semis.every(Boolean) || Boolean(final) !== semis.every((s) => s.winner)) return false
    const pairs = [[top[0], top[3]], [top[1], top[2]], semis.map((s) => s.winner).sort((a, b) => top.indexOf(a) - top.indexOf(b))]
    for (const [i, s] of [...semis, ...(final ? [final] : [])].entries()) {
      known += s.games.length
      if (s.ids[0] !== pairs[i][0] || s.ids[1] !== pairs[i][1]) return false
      if (!s.games.every((f, n) => f.game === n && f.home === s.ids[n % 2] && f.away === s.ids[1 - (n % 2)])) return false
      const open = s.games.filter((f) => !f.result).length
      if (open !== (s.winner ? 0 : 1) || s.wins.some((w) => w > (s.length + 1) / 2)) return false
    }
  }
  return known === games.length
}

// כמות המשחקים בכל מפעל תואמת למועד שבו השמירה נמצאת
function validCompetitions(c) {
  const count = (comp, round, leagueId = null) => c.fixtures.filter((f) => f.comp === comp && f.round === round && f.leagueId === leagueId).length
  const drawn = (comp, stage, first) => stage <= first || c.date > dateOfStage(c.calendar, comp, stage - 1)
  for (const l of LEAGUES) {
    const n = c.seeds[l.id].length
    for (let r = 0; r < leagueRounds(n); r++) if (count('league', r, l.id) !== n / 2) return false
    const first = cupStageSize(n, 0) ? 0 : 1
    for (let s = 0; s <= CUP_FINAL; s++) if (count('cup', s, l.id) !== (drawn('cup', s, first) ? cupStageSize(n, s) : 0)) return false
  }
  return validPlayoffs(c) && [8, 8, 8, 4, 2, 1].every((size, s) => s > EURO_FINAL || count('euro', s) === (drawn('euro', s, 2) ? size : 0))
}

// אירוע הכנה: משחקים בין קבוצות קיימות, ואורחים והרכב שמור רק בזמן שהוא מתקיים, בשבוע הנוכחי
function validPrep(e, c) {
  if (!isObject(e) || !isInt(e.week, 0, SEASON_WEEKS - 1) || e.id !== `prep-${e.week}` || !isInt(e.cost, 0, 1e8)) return false
  if (typeof e.started !== 'boolean' || typeof e.done !== 'boolean' || typeof e.note !== 'string' || e.note.length > 160) return false
  const now = weekOf(c)
  if ((e.week < now && !e.done) || (e.week > now && e.started) || (e.done && !e.started)) return false
  const club = (id) => Object.hasOwn(c.clubs, id)
  const sides = (g) => club(g.home) && (club(g.away) || (e.type === 'friendly' && g.away === YOUTH_SIDE)) && g.home !== g.away
  const played = (g) => {
    const r = g.result
    if (r === null) return !e.done
    if (!isObject(r) || !isPair([r.home, r.away], 200) || !isList(r.quarters, 4, (q) => isPair(q, 200)) || r.quarters.length !== 4) return false
    return g.knockout && r.home === r.away ? isPair(r.shootout, 100) && r.shootout[0] !== r.shootout[1] : r.shootout === null
  }
  if (!isList(e.games, 10, (g) => isObject(g) && isText(g.id, 40) && isInt(g.round, 0, 4) && typeof g.knockout === 'boolean' && (g.name === undefined || isText(g.name, 20)) && sides(g) && played(g))) return false
  if (new Set(e.games.map((g) => g.id)).size !== e.games.length || (!e.started && e.games.some((g) => g.result))) return false
  const active = e.started && !e.done
  if (!isList(e.guests, active ? MAX_GUESTS : 0, (id) => typeof id === 'string') || new Set(e.guests).size !== e.guests.length) return false
  if (active ? !(isObject(e.official) && isObject(e.official.starters) && isList(e.official.bench, 8, (id) => isText(id, 40))) : e.official !== null) return false
  if (e.type === 'friendly') return e.games.length === 1
  if (e.type === 'camp') return isObject(e.camp) && isList(e.camp.drills, CAMP_DRILLS, (d) => isText(d, 20)) && validCamp(e.camp.level, e.camp.focus, e.camp.drills) && isText(e.camp.place, 40) && isInt(e.camp.drain, 0, 60) && e.games.length <= 2
  const t = e.tournament
  const format = isObject(t) && FORMATS.find((f) => f.id === t.format)
  return e.type === 'tournament' && Boolean(format) && isInt(t.income, 0, 1e8) && isList(t.clubs, 4, club) && t.clubs.length === format.teams - 1 && e.games.length >= 2
}

// partial = עונה שנעזבה באמצע: עוד אין אלופות ופרסים. joined = הגעתי באמצע העונה.
function validHistory(h, clubs) {
  const club = (id) => Object.hasOwn(clubs, id)
  return (
    isObject(h) && isInt(h.year, 2000, 3000) && club(h.clubId) && [h.partial, h.joined].every((v) => v === undefined || v === true) &&
    ((h.partial && h.position === null) || isInt(h.position, 1, 20)) &&
    ['won', 'drawn', 'lost', 'points'].every((k) => isInt(h[k], 0, 200)) &&
    ['cup', 'euro'].every((k) => h[k] === null || isText(h[k], 30)) && (h.playoff === undefined || h.playoff === null || isText(h.playoff, 30)) &&
    (h.partial ? h.champions === null : isObject(h.champions) && ['league', 'cup', 'euro'].every((k) => club(h.champions[k]))) &&
    isList(h.titles, 3, (t) => ['league', 'cup', 'euro'].includes(t)) &&
    (h.scorer === null || (isObject(h.scorer) && isText(h.scorer.name, 60) && club(h.scorer.clubId) && isInt(h.scorer.goals, 0, 1e4))) &&
    isMoney(h.prizes) &&
    // בעונות מגרסה 9 ומטה לא חולקו פרסים
    (h.awards === undefined || isList(h.awards, AWARD_TYPES.length, (a) =>
      isObject(a) && AWARD_TYPES.includes(a.type) && isText(a.name, 60) && club(a.clubId) && SLOTS.includes(a.position) && isInt(a.number, 1, 99) && validFace(a) && isText(a.note, 60)))
  )
}

function validRecords({ legends, records, clubs }) {
  const club = (id) => Object.hasOwn(clubs, id)
  const optional = (v, test) => v === null || (isObject(v) && isYear(v.year) && test(v))
  const win = (w) => ['league', 'cup', 'euro', 'playoff'].includes(w.comp) && club(w.winner) && club(w.loser) && isInt(w.gf, 1, 200) && isInt(w.ga, 0, w.gf - 1)
  return (
    isObject(legends) && Object.keys(legends).length <= 5000 &&
    Object.values(legends).every((x) => isObject(x) && isText(x.name, 60) && ['apps', 'goals', 'saves'].every((k) => isInt(x[k], 0, 1e6)) && isInt(x.base, 0, x.goals)) &&
    isObject(records) && optional(records.win, win) && optional(records.leagueWin, win) &&
    optional(records.goals, (g) => isText(g.name, 60) && isInt(g.goals, 1, 1e4)) &&
    isObject(records.streak) && isInt(records.streak.best, 0, 1e5) && isInt(records.streak.run, 0, records.streak.best) && (records.streak.best ? isYear(records.streak.year) : records.streak.year === null)
  )
}

// שיאים של מועדונים שעזבתי, ולכן אף פעם לא של הנוכחי
const validArchive = (c) =>
  isObject(c.archive) && Object.entries(c.archive).every(([id, x]) => id !== c.clubId && Object.hasOwn(c.clubs, id) && isObject(x) && validRecords({ ...x, clubs: c.clubs }))

const isSalary = (v) => isInt(v, 1, 1e6)
const validDeal = (d, player) =>
  d.free ? d.free === true && d.fee === 0 && isSalary(d.salary) && isInt(d.years, 1, MAX_YEARS) && isInt(d.bonus, 0, 1e8) && player.contract === 1 : isInt(d.fee, 1, 1e10)

// עסקה ממתינה: השחקן עדיין שייך למוכרת (גם אם הוא מושאל אצלי), ואין שתיים על אותו שחקן.
// אחד הצדדים הוא המשתמש, חוץ ממאמן שכבר עזב מועדון: העסקאות שסיכם שם נשארות.
function validPending(list, c) {
  const club = (id) => Object.hasOwn(c.clubs, id)
  const moved = c.manager?.stints?.some((s) => s?.end)
  return (
    isList(list, 60, (d) =>
      isObject(d) && Object.hasOwn(c.players, d.playerId) && ownerOf(c.players[d.playerId]) === d.from &&
      club(d.from) && club(d.to) && d.from !== d.to && (moved || d.from === c.clubId || d.to === c.clubId) && validDeal(d, c.players[d.playerId]),
    ) && new Set(list.map((d) => d.playerId)).size === list.length
  )
}

function validMarket(m, c) {
  const mine = (id) => Object.hasOwn(c.players, id) && c.players[id].clubId === c.clubId && !c.players[id].loan
  const rival = (id) => id !== c.clubId && Object.hasOwn(c.clubs, id)
  return (
    isObject(m) && isList(m.listed, SQUAD_MAX, mine) && isDate(m.approachFrom) &&
    isList(m.approaches, 10, (a) => isObject(a) && mine(a.playerId) && a.clubId !== c.clubId && Object.hasOwn(c.clubs, a.clubId) && isDate(a.until)) &&
    isObject(m.contracts) &&
    Object.entries(m.contracts).every(
      ([id, t]) =>
        isText(id, 40) && isObject(t) && isInt(t.rounds, 1, 3) && isSalary(t.lastOffer) && isInt(t.lastYears, 1, MAX_YEARS) &&
        isNum(t.ask, 1, 1e6) && (t.closedUntil === undefined || isDate(t.closedUntil)),
    ) &&
    isList(m.offers, 40, (o) => isObject(o) && isText(o.id, 60) && mine(o.playerId) && o.clubId !== c.clubId && Object.hasOwn(c.clubs, o.clubId) && isInt(o.amount, 1, 1e10) && isDate(o.expires)) &&
    isObject(m.talks) &&
    Object.entries(m.talks).every(
      ([id, t]) =>
        Object.hasOwn(c.players, id) && isObject(t) && isInt(t.attempts, 1, 3) && isInt(t.lastOffer, 1, 1e10) &&
        (t.counter === null || isInt(t.counter, 1, 1e10)) && (t.closedUntil === undefined || isDate(t.closedUntil)),
    ) &&
    isList(m.loanListed, SQUAD_MAX, mine) &&
    isList(m.loanOffers, 60, (o) => isObject(o) && isText(o.id, 80) && mine(o.playerId) && rival(o.clubId) && isInt(o.share, 50, 100) && LOAN_ROLES.includes(o.role)) &&
    isObject(m.loanTalks) &&
    Object.entries(m.loanTalks).every(
      ([id, t]) =>
        Object.hasOwn(c.players, id) && isObject(t) && isInt(t.attempts, 1, 3) && isInt(t.share, 50, 100) && isInt(t.fee, 0, 1e10) &&
        isNum(t.factor, 0, 1) && (t.closedUntil === undefined || isDate(t.closedUntil)),
    ) &&
    isList(m.rivalBids, RIVAL_MAX, (b) => isObject(b) && Object.hasOwn(c.players, b.playerId) && rival(b.clubId) && isInt(b.amount, 1, 1e10) && isDate(b.until))
  )
}

const unique = (list) => new Set(list.map((x) => x.playerId)).size === list.length
// שחקן שבמעקב יכול להיעלם באמצע השבוע (המאגר מלא, פרישה). הרשימה מתנקה בבדיקה השבועית, ולכן נבדק רק המבנה.
const validScouting = ({ shortlist, scouting }) =>
  isObject(shortlist) && Object.keys(shortlist).length <= SHORTLIST_MAX && Object.entries(shortlist).every(([id, told]) => isText(id, 40) && isList(told, STATUSES.length, (s) => STATUSES.includes(s))) &&
  isObject(scouting) &&
  isList(scouting.jobs, 4, (j) => isObject(j) && isText(j.playerId, 40) && isInt(j.weeksLeft, 1, 2)) && unique(scouting.jobs) &&
  isList(scouting.reports, REPORT_MAX, (r) => isObject(r) && isText(r.playerId, 40) && isYear(r.year)) && unique(scouting.reports)

const validFormer = (f, clubs) => isObject(f) && Object.hasOwn(clubs, f.clubId) && SLOTS.includes(f.position) && isInt(f.number, 1, 99) && validFace(f)
const validPerson = (x, clubs) =>
  isObject(x) && isText(x.id, 60) && ROLE_IDS.includes(x.role) && isText(x.name, 60) && isInt(x.age, 18, 90) && has(LEAGUES, x.nationality) &&
  isInt(x.level, 1, MAX_LEVEL) && isNum(x.salary, 0, 1e6) && isInt(x.years, 1, MAX_CONTRACT) && (x.former === undefined || validFormer(x.former, clubs))

function validStaff(c) {
  return (
    isObject(c.staff) && Object.keys(c.staff).length === CLUBS.length &&
    CLUBS.every(({ id }) => isObject(c.staff[id]) && Object.entries(c.staff[id]).every(([role, x]) => validPerson(x, c.clubs) && x.role === role)) &&
    isList(c.staffMarket, 40, (x) => validPerson(x, c.clubs))
  )
}

// שתי שכבות של 15-22 שחקנים. בסוף העונה, כשמחליטים על בני ה-18, שכבת עד 18 יכולה להתקצר.
function validYouth(c) {
  const { youth } = c
  if (!isObject(youth.watch) || !isObject(youth.tables)) return false
  const all = LAYERS.flatMap((layer) => (Array.isArray(youth[layer]) ? youth[layer] : []))
  const ids = new Set(all.map((p) => p?.id))
  const league = leagueClubIds(c, c.clubs[c.clubId].leagueId)
  return (
    ids.size === all.length &&
    LAYERS.every(
      (layer) =>
        isList(youth[layer], LAYER_MAX, (p) => validPlayer(p, p?.id) && p.age <= 18 && p.injury === null && p.loan === undefined && p.clubId === c.clubId && !Object.hasOwn(c.players, p.id) && isList(p.marks, MARKS, (m) => isNum(m, 1, 99))) &&
        (youth[layer].length >= LAYER_MIN || isSeasonOver(c)) &&
        (youth[layer].some((p) => p.position === 'GK') || isSeasonOver(c)) &&
        isObject(youth.tables[layer]) &&
        Object.entries(youth.tables[layer]).every(([id, r]) => league.includes(id) && isObject(r) && ['played', 'won', 'drawn', 'lost', 'gf', 'ga', 'points'].every((k) => isInt(r[k], 0, 1e4))),
    ) &&
    Object.entries(youth.watch).every(([id, told]) => ids.has(id) && isNum(told, 1, 99))
  )
}

const SPONSOR_PROFILES = [...Object.keys(PROFILES), 'legacy']
const validPerk = (perk) =>
  perk === null || (isObject(perk) && (perk.type === 'camp' ? CAMP_DISCOUNT.includes(perk.value) : ['euro', 'cup'].includes(perk.type) && isInt(perk.value, 0, 1e6)))
const validTerms = (x, slot) =>
  isObject(x) && x.slot === slot && isText(x.company, 60) && SPONSOR_PROFILES.includes(x.profile) && isInt(x.base, 1, 1e6) &&
  isInt(x.years, 1, SPONSOR_YEARS) && has(GOALS, x.goal) && [x.place, x.floor].every((v) => v === null || isInt(v, 1, 20)) &&
  isObject(x.bonuses) && Object.entries(x.bonuses).every(([key, v]) => BONUS_KEYS.includes(key) && isInt(v, 0, 1e8)) && validPerk(x.perk)

// חוזה אחד לכל היותר בכל משבצת, והצעות רק למשבצת פנויה
function validSponsors({ sponsors: s }) {
  return (
    isObject(s) && typeof s.broken === 'boolean' &&
    SPONSOR_SLOTS.every((slot) => s[slot] === null || (validTerms(s[slot], slot) && isInt(s[slot].strikes, 0, 2))) &&
    isList(s.offers, 10, (o) =>
      isObject(o) && isText(o.id, 40) && SPONSOR_SLOTS.includes(o.slot) && s[o.slot] === null && validTerms(o, o.slot) && isInt(o.first, 1, 1e6) &&
      isInt(o.expected, 1, 20) && isInt(o.teams, 2, 20) && isInt(o.rounds, 0, MAX_ROUNDS) && isNum(o.patience, 0, 100) && typeof o.closed === 'boolean',
    ) && new Set(s.offers.map((o) => o.id)).size === s.offers.length
  )
}

const validFacilities = ({ facilities: f }) =>
  isObject(f) && TRACK_IDS.every((id) => isObject(f[id]) && isInt(f[id].level, 1, MAX_FACILITY) && isInt(f[id].weeksLeft, 0, f[id].level < MAX_FACILITY ? BUILD_WEEKS[f[id].level + 1] : 0))

// ---------- מצב המשחק, פרופיל המאמן וההנהלה ----------

const TROPHIES = ['league', 'cup', 'euro']
const COUNTERS = ['matches', 'wins', 'draws', 'losses']
const isCount = (v) => isInt(v, 0, 1e5)
const validTally = (x) => isObject(x) && COUNTERS.every((k) => isCount(x[k])) && x.matches === x.wins + x.draws + x.losses && isObject(x.trophies) && TROPHIES.every((k) => isCount(x.trophies[k]))
const validEnd = (e) => e === null || (isObject(e) && isDate(e.date) && isYear(e.year) && Object.hasOwn(END_REASONS, e.reason) && isNum(e.trust, 0, 100) && isNum(e.cost, -100, 0))

// הסך הכולל הוא תמיד סכום הקדנציות, ורק האחרונה יכולה להיות פתוחה. אם היא סגורה, אין מועדון.
function validManager({ manager: m, mode, clubId, clubs }) {
  if (!isObject(m) || !isText(m.name, 40) || !isNum(m.reputation, 1, 100) || !isCount(m.seasonsManaged) || !validTally(m)) return false
  const stint = (s, i) => validTally(s) && Object.hasOwn(clubs, s.clubId) && isYear(s.from) && (s.since === null || isDate(s.since)) && isCount(s.seasons) && validEnd(s.end) && (s.end !== null || i === m.stints.length - 1)
  if (!isList(m.stints, 200, stint) || !m.stints.length) return false
  const last = m.stints.at(-1)
  const total = (read) => m.stints.reduce((s, x) => s + read(x), 0)
  return (
    (last.end === null ? last.clubId === clubId : mode === 'manager' && clubId === null) && total((s) => s.seasons) === m.seasonsManaged &&
    COUNTERS.every((k) => total((s) => s[k]) === m[k]) && TROPHIES.every((k) => total((s) => s.trophies[k]) === m.trophies[k])
  )
}

const validDone = (v) => v === null || typeof v === 'boolean'
const validCoachTerms = (t, extra) => isObject(t) && isInt(t.years, 1, COACH.maxYears) && has(COACH_GOALS, t.goal) && isInt(t.bonus, 0, COACH.maxBonus) && extra(t)
// skip = לא נמדד העונה, למי שהגיע מאוחר מדי. בלי יעדים: מי שחתם בפגרה, עד פתיחת העונה.
const validGoals = (goals, over) => {
  if (!isList(goals, 3, (g) => isObject(g) && validDone(g.done) && (g.skip === undefined || (g.skip === true && g.done === null)))) return false
  if (over && !goals.length) return true
  if (goals.length !== 3) return false
  const [league, cup, extra] = goals
  return (
    league.id === 'league' && (league.kind === 'place' ? isInt(league.place, 1, 20) : ['title', 'final'].includes(league.kind) && league.place === null) &&
    cup.id === 'cup' && ['cup', 'euro'].includes(cup.comp) && isInt(cup.stage, 1, 5) &&
    extra.id === 'extra' && ['youth', 'cash', 'wages'].includes(extra.kind) && isInt(extra.target, 0, 1e10) && (extra.rounds === undefined || isInt(extra.rounds, 1, 40))
  )
}

function validBoard(c) {
  const { mode, board: b } = c
  if (mode === 'owner' || c.clubId === null) return b === null
  return (
    isObject(b) && isNum(b.trust, 0, 100) && isNum(b.strength, 1, 99) && isInt(b.expected, 1, 20) && typeof b.warned === 'boolean' &&
    isInt(b.played, 0, 200) && isInt(b.run, -200, 200) && isInt(b.graceUntil, 0, 300) && isCount(b.youthApps) && isInt(b.staffCap, 0, 1e6) && validGoals(b.goals, isSeasonOver(c)) &&
    isList(b.log, 20, (x) => isObject(x) && isDate(x.date) && Object.hasOwn(REASONS, x.key) && isNum(x.delta, -100, 100)) &&
    (b.ultimatum === null || (isObject(b.ultimatum) && isDate(b.ultimatum.since) && isInt(b.ultimatum.target, 1, 9) && isInt(b.ultimatum.points, 0, 9) && isInt(b.ultimatum.games, 0, ULTIMATUM_GAMES - 1))) &&
    isObject(b.requests) && Object.entries(b.requests).every(([type, r]) => has(REQUESTS, type) && isObject(r) && isDate(r.date) && typeof r.ok === 'boolean' && isText(r.text, 200)) &&
    validCoachTerms(b.contract, (t) => t.next === null || validCoachTerms(t.next, () => true)) &&
    (b.talk === null || validCoachTerms(b.talk, (t) => isInt(t.rounds, 0, COACH.maxRounds)))
  )
}

// לוח המשרות, רק במצב "מאמן בלבד"
function validJobs(c) {
  const { jobs: j } = c
  if (c.mode === 'owner') return j === null
  const club = (id) => id !== c.clubId && Object.hasOwn(c.clubs, id)
  const open = (x) => isObject(x) && club(x.clubId) && isDate(x.since) && isDate(x.until) && x.until > c.date
  const once = (list) => new Set(list.map((x) => x.clubId)).size === list.length
  return (
    isObject(j) && typeof j.recap === 'boolean' &&
    isList(j.vacancies, VACANCY_MAX, (v) => open(v) && Object.hasOwn(VACANCY_REASONS, v.reason) && (v.answer === null || (isObject(v.answer) && typeof v.answer.ok === 'boolean' && isText(v.answer.text, 200)))) && once(j.vacancies) &&
    isList(j.offers, 5, (o) => open(o) && OFFER_KINDS.includes(o.kind) && j.vacancies.some((v) => v.clubId === o.clubId)) && once(j.offers) &&
    (j.talk === null || validCoachTerms(j.talk, (t) => isInt(t.rounds, 0, COACH.maxRounds) && isNum(t.interest, 0, 100) && (j.offers.some((o) => o.clubId === t.clubId) || j.vacancies.some((v) => v.clubId === t.clubId && v.answer?.ok)))) &&
    isObject(j.hired) && Object.entries(j.hired).every(([id, date]) => Object.hasOwn(c.clubs, id) && isDate(date)) &&
    isList(j.calls, 10, (x) => isObject(x) && isDate(x.date) && OFFER_KINDS.includes(x.kind))
  )
}

// בלי מועדון: כל מה ששייך רק למועדון שלי ריק
const validJobless = (c) =>
  c.mode === 'manager' && c.facilities === null && c.prep.length === 0 && lineupIds(c.lineup).length === 0 && !c.captainOpen &&
  LAYERS.every((layer) => isList(c.youth[layer], 0, Boolean) && isObject(c.youth.tables?.[layer])) && isObject(c.youth.watch) && !Object.keys(c.youth.watch).length &&
  !c.sponsors.main && !c.sponsors.kit && !c.sponsors.offers.length && !c.finance.ledger.length && !c.staffMarket.length &&
  ['talks', 'contracts', 'loanTalks'].every((k) => !Object.keys(c.market[k]).length) && !c.market.rivalBids.length

const INVALID = 'הקובץ אינו שמירה תקינה של המשחק'

// בדיקה מלאה של קובץ מיובא: כל מה שהמסכים והמנוע נשענים עליו.
// מכסת הזרים לא נבדקת כאן: קריירה שהומרה מגרסה 2 יכולה לחרוג ממנה, והחסימה היא בהחתמה.
export function validateCareer(c) {
  const check = (ok) => {
    if (!ok) throw new Error(INVALID)
  }
  check(isObject(c))
  if (c.version !== SAVE_VERSION) throw new Error('השמירה נוצרה בגרסה אחרת של המשחק')
  check(['clubs', 'players', 'seeds', 'tactics', 'training', 'youth', 'finance', 'market'].every((k) => isObject(c[k])))
  check(isInt(c.year, 2000, 3000) && validCalendar(c))
  check(isInt(c.seed, 0, 2 ** 32) && isInt(c.nextId, 1, 1e7))

  check(Object.keys(c.clubs).length === CLUBS.length && (c.clubId === null || Object.hasOwn(c.clubs, c.clubId)))
  for (const base of CLUBS) {
    const club = c.clubs[base.id]
    check(isObject(club) && club.id === base.id && club.leagueId === base.leagueId)
    check(isText(club.name, 40) && isText(club.short, 40) && isNum(club.prestige, 1, 100) && isMoney(club.budget))
    check(isList(club.colors, 2, (x) => HEX.test(x)) && club.colors.length === 2)
  }
  check(Object.entries(c.players).every(([id, p]) => validSenior(p, id, c.clubs)) && validFreeAgents(c))
  check(CLUBS.every((club) => isLegalSquad(squadOf(c, club.id)) && canField(squadOf(c, club.id))))
  check(loanedOut(c).length <= LOAN_MAX && loanedIn(c).length <= LOAN_MAX && validScouting(c))
  check(validCaptains(c))
  check(isObject(c.market) && validPending(c.market.pending, c))
  const future = futureSquads(c)
  const hasClub = c.clubId !== null
  check(!hasClub || isLegalSquad(future[c.clubId]))
  for (const l of LEAGUES) {
    const ids = leagueClubIds(c, l.id)
    check(isList(c.seeds[l.id], ids.length, (id) => ids.includes(id)) && new Set(c.seeds[l.id]).size === ids.length)
  }
  check(isList(c.fixtures, 1000, (f) => validFixture(f, c)) && validCompetitions(c))
  check(isList(c.prep, SEASON_WEEKS, (e) => validPrep(e, c)) && new Set(c.prep.map((e) => e.week)).size === c.prep.length)
  check(isLegalLineup(c.lineup, rosterOf(c)))
  const { attack, defense, intensity, side, spot, manUp, manDown } = c.tactics
  check(validChoice(attack, idsOf(ATTACK_TACTICS)) && validChoice(defense, idsOf(DEFENSE_TACTICS)) && has(INTENSITIES, intensity))
  check(TACTIC_SIDES.includes(side) && TACTIC_SPOTS.includes(spot) && MAN_UP_IDS.includes(manUp) && MAN_DOWN_IDS.includes(manDown))
  const { sessions, units } = c.training
  check(isInt(sessions, MIN_SESSIONS, MAX_SESSIONS) && isObject(units) && FOCUS_IDS.every((id) => isInt(units[id], 0, unitsFor(sessions))) && unitsUsed(units) <= unitsFor(sessions))
  check(Object.keys(DRILLS).every((k) => isNum(c.training[k], 0, 100)))
  check(validStaff(c) && validSponsors(c))
  check(has(MODES, c.mode) && validManager(c) && validBoard(c) && validJobs(c))
  check(isMoney(c.finance.opening) && isNum(c.finance.transferBudget, 0, 1e11) && isNum(c.finance.wageCap, 0, 1e11))
  check(isList(c.finance.ledger, 1000, (e) => isObject(e) && isDate(e.date) && Object.hasOwn(LEDGER_LABELS, e.type) && isMoney(e.amount) && typeof e.note === 'string' && e.note.length <= 80))
  check(validMarket(c.market, c))
  check(hasClub ? validYouth(c) && validFacilities(c) : validJobless(c))
  check(isList(c.inbox, 40, (m) => isObject(m) && isDate(m.date) && isText(m.kind, 20) && isText(m.text, 200)))
  check(isInt(c.unread, 0, 40))
  check(isList(c.history, 1000, (h) => validHistory(h, c.clubs)) && validRecords(c) && validArchive(c))
  return c
}

const isNewer = (version) => Number.isInteger(version) && version > SAVE_VERSION

// כל קריאה של שמירה, מהדפדפן או מקובץ: גרסה קודמת מומרת, והתוצאה עוברת בדיקה מלאה.
// המקור לא משתנה. הוא מוחלף רק בשמירה הבאה, אחרי שהקריירה נפתחה.
function readCareer(career) {
  if (isNewer(career?.version)) throw new Error('השמירה נוצרה בגרסה חדשה יותר של המשחק. צריך לעדכן את המשחק כדי לפתוח אותה')
  if (!canMigrate(career?.version)) return validateCareer(career)
  let next
  try {
    next = migrateCareer(career)
  } catch {
    throw new Error(INVALID)
  }
  return validateCareer(next)
}

export function loadCareer(slot, storage = localStorage) {
  const raw = storage.getItem(keyOf(slot))
  return raw ? readCareer(JSON.parse(raw).career) : null
}

// המיקום האחרון באפליקציה: משבצת, מסך, תת-לשונית ב"קבוצה", ב"כספים" וב"העברות", והמועדון שהדוח שלו פתוח. נמחק רק ביציאה יזומה לתפריט.
const PLACE_KEY = 'wpm-last'
export const SCREENS = ['home', 'prep', 'team', 'schedule', 'competitions', 'training', 'market', 'finance', 'history']
export const TEAM_VIEWS = ['seniors', 'youth', 'staff']
export const FINANCE_VIEWS = ['budget', 'sponsors', 'facilities', 'board']
export const MARKET_VIEWS = ['buy', 'sell', 'loans', 'watch', 'pending']

export function savePlace({ slot, tab, view = 'seniors', financeView = 'budget', marketView = 'buy', reportId = null }, storage = localStorage) {
  try {
    storage.setItem(PLACE_KEY, JSON.stringify({ slot, tab, view, financeView, marketView, reportId }))
  } catch {
    // אין מקום פנוי: בפתיחה הבאה פשוט יופיע המיקום הקודם
  }
}

export const clearPlace = (storage = localStorage) => storage.removeItem(PLACE_KEY)

// פותח את הקריירה שבה עצרו. null = מסך הפתיחה (אין מיקום, או שהשמירה חסרה או לא נפתחת).
export function resumeLast(storage = localStorage) {
  try {
    const { slot, tab: saved, view, financeView, marketView, reportId } = JSON.parse(storage.getItem(PLACE_KEY))
    const tab = saved === 'squad' ? 'team' : saved // לפני שמסך הסגל עבר לתוך "קבוצה"
    const career = SLOT_IDS.includes(slot) ? loadCareer(slot, storage) : null
    if (!career) return null
    return {
      slot,
      career,
      tab: SCREENS.includes(tab) ? tab : 'home',
      view: TEAM_VIEWS.includes(view) ? view : 'seniors',
      financeView: FINANCE_VIEWS.includes(financeView) ? financeView : 'budget',
      marketView: MARKET_VIEWS.includes(marketView) ? marketView : 'buy',
      reportId: typeof reportId === 'string' && Object.hasOwn(career.clubs, reportId) ? reportId : null,
    }
  } catch {
    return null
  }
}

export function saveCareer(slot, career, storage = localStorage) {
  storage.setItem(keyOf(slot), JSON.stringify({ savedAt: Date.now(), career }))
}

export const deleteCareer = (slot, storage = localStorage) => storage.removeItem(keyOf(slot))

// תקציר לכל משבצת. שמירה פגומה מסומנת ולא מפילה את המסך.
export function listSaves(storage = localStorage) {
  return SLOT_IDS.map((slot) => {
    try {
      const raw = storage.getItem(keyOf(slot))
      if (!raw) return { slot, empty: true }
      const { savedAt, career: saved } = JSON.parse(raw)
      // גרסה 1 או גרסה חדשה מהמוכר: לא נפתחות, אבל נשארות זמינות לייצוא ולמחיקה
      if (saved?.version === 1) return { slot, old: true }
      if (isNewer(saved?.version)) return { slot, newer: true }
      const career = readCareer(saved)
      const converts = canMigrate(saved.version)
      return { slot, savedAt, converts, managerName: career.manager.name, club: career.clubs[currentStint(career).clubId], year: career.year, over: isSeasonOver(career), mode: career.mode, jobless: isJobless(career) }
    } catch {
      return { slot, broken: true }
    }
  })
}

export function parseImport(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('הקובץ אינו JSON תקין')
  }
  return readCareer(data?.career)
}

export function downloadCareer(slot, storage = localStorage) {
  const raw = storage.getItem(keyOf(slot))
  if (!raw) return
  const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `waterpolo-save-${slot}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
