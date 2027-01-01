import { LEAGUE_WEEKS, eventsOn, isSeasonOver, isWeekEnd, nextDate, restDays, weekOf } from './calendar.js'
import { awardStats } from './awards.js'
import { boardMatch } from './board.js'
import { coachWeek } from './boardDeals.js'
import { campFatigue } from './camp.js'
import { playSharpness, restSharpness } from './condition.js'
import { captainOf } from './captain.js'
import { contractWeek } from './contracts.js'
import { isKnockout, settleCups } from './cups.js'
import { gainExperience } from './experience.js'
import { buildWeeks, facilityBill } from './facilities.js'
import { homeGate, pay, payroll } from './finance.js'
import { MATCH_RISK, aggravate, contactInjuries, healDays, rollInjuries } from './injuries.js'
import { freeWeek } from './freeAgents.js'
import { notify } from './inbox.js'
import { jobsWeek } from './jobs.js'
import { loanWeek } from './loans.js'
import { openPlayoffs, settlePlayoffs } from './playoffs.js'
import { healthyLineup } from './lineup.js'
import { isJobless, recordMatch } from './manager.js'
import { quickSim } from './quickSim.js'
import { matchRating } from './rating.js'
import { addLegend } from './records.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { rivalWeek } from './rivalBids.js'
import { scoutWeek } from './scoutReports.js'
import { closeSeason } from './seasonEnd.js'
import { shortlistWeek, syncShortlist } from './shortlist.js'
import { payWeek, sponsorDeadline } from './sponsors.js'
import { MARKET_REFRESH, effect, refreshStaffMarket, staffBill, staffOf, staffReminder } from './staff.js'
import { squadOf, userFixture } from './squads.js'
import { leaveClub } from './switchClub.js'
import { conditionOf, trainWeek, trainingRisk } from './training.js'
import { executeTransfers, weeklyOffers } from './transfers.js'
import { restYouth, youthWeek } from './youth.js'

export const matchSeed = (career, fixture) => hashSeed(career.seed, career.year, 'match', fixture.id)

// comfort: כמה המנהיגות של קפטן ששיחק בולמת את נפילת המורל אחרי הפסד. בממוצע 0.3 במנהיגות 75, 1 ב-90 ו-2 ב-99, מתוך 3.
const comfortOf = (career, clubId, stats, rng) => {
  const captain = career.players[captainOf(career, clubId)]
  if (!captain || !stats[captain.id]?.played) return 0
  return Math.floor(2 * (Math.max(0, captain.leadership - 50) / 49) ** 3 + rng.next())
}

function afterMatch(p, stat, { comp, goalsAgainst, margin, comfort }, rng) {
  const played = Boolean(stat?.played)
  const outcome = margin > 0 ? 3 : margin < 0 ? comfort - 3 : 0
  // stamina קיים רק במשחק של המשתמש; לשאר הקבוצות מוערכת עייפות טיפוסית
  const stamina = stat?.stamina ?? (played ? Math.max(15, p.stamina - rng.range(30, 55)) : p.stamina)
  const next = { ...p, stamina, sharpness: played ? playSharpness(p.sharpness, stat.seconds) : p.sharpness, morale: clamp(Math.round(p.morale + outcome + (played ? 1 : -1) + (stat?.mood ?? 0)), 20, 100) }
  if (!played) return next
  next.experience = gainExperience(p.experience, stat.seconds, comp)
  next.season = {
    apps: p.season.apps + 1,
    goals: p.season.goals + stat.goals,
    assists: p.season.assists + stat.assists,
    saves: p.season.saves + stat.saves,
    exclusions: p.season.exclusions + stat.exclusions,
    ...awardStats(p.season, stat, p.position === 'GK', goalsAgainst, margin),
  }
  const rating = matchRating(stat, p.position === 'GK', goalsAgainst, margin)
  if (rating !== null) next.ratings = [...p.ratings, rating].slice(-5)
  return next
}

// כל המשחקים של המועד: משחק המשתמש כבר שוחק, השאר מדומים
function playMatches(career, mine, userResult) {
  const players = { ...career.players }
  const legends = { ...career.legends }
  const played = new Set()
  const fixtures = career.fixtures.map((f) => {
    if (f.date !== career.date) return f
    const seed = matchSeed(career, f)
    const options = { knockout: isKnockout(f), neutral: Boolean(f.neutral), captains: [f.home, f.away].map((id) => captainOf(career, id)) }
    const result = f === mine ? userResult : quickSim(squadOf(career, f.home), squadOf(career, f.away), seed, options)
    const rng = createRng(seed ^ 0x5bd1e995)
    for (const [clubId, gf, ga] of [
      [f.home, result.home, result.away],
      [f.away, result.away, result.home],
    ]) {
      const match = { comp: f.comp, goalsAgainst: ga, margin: gf - ga, comfort: comfortOf(career, clubId, result.players, rng) }
      for (const p of squadOf(career, clubId)) {
        players[p.id] = afterMatch(p, result.players[p.id], match, rng)
        if (!result.players[p.id]?.played) continue
        played.add(p.id)
        if (clubId === career.clubId) addLegend(legends, p, result.players[p.id])
      }
    }
    // בשמירה נשארת רק התוצאה; הסטטיסטיקה כבר נצברה אצל השחקנים
    return { ...f, result: { home: result.home, away: result.away, quarters: result.quarters, shootout: result.shootout ?? null } }
  })
  return { next: { ...career, players, fixtures, legends }, played }
}

// עד המועד הבא: הרעננות חוזרת (כ-52 נקודות בשבוע מלא בעומס רגיל, פחות לוותיקים, ובפגרה היא מלאה), וכושר המשחק מתקרב לרצפת האימונים
function rest(career) {
  const days = restDays(career)
  const condition = Object.fromEntries(Object.keys(career.clubs).map((id) => [id, conditionOf(career, id)]))
  const physio = Object.fromEntries(Object.keys(career.clubs).map((id) => [id, effect(career, 'physio', 'recovery', id)]))
  const players = {}
  for (const [id, p] of Object.entries(career.players)) {
    const recovery = (condition[p.clubId].recovery - Math.max(0, p.age - 27) * 1.2) * physio[p.clubId] * (days / 7)
    players[id] = { ...p, stamina: Math.round(clamp(p.stamina + recovery, 0, 100)), sharpness: restSharpness(p, days, condition[p.clubId].floor) }
  }
  return restYouth({ ...career, players }, days)
}

function settleHomeGame(career, mine) {
  if (!mine || mine.neutral || mine.home !== career.clubId) return career
  const { crowd, income } = homeGate(career.clubs[mine.home], career.clubs[mine.away], mine.comp)
  return pay(career, career.clubId, 'gate', income, `${crowd} צופים`)
}

// מה שקורה בכל העולם: אימונים, פציעות אימון, שוק החופשיים וחידושי חוזים
const worldWeek = (career) => rollInjuries(trainWeek(career), 'training', trainingRisk(career), { spread: true })
const marketWeek = (career) => contractWeek(freeWeek(career))

// ובמועדון שלי: כספים, מתקנים, צוות, נוער, הצעות והחוזה שלי
function clubWeek(career, world) {
  let next = world
  next = payWeek(sponsorDeadline(next))
  next = pay(next, career.clubId, 'wages', -payroll(career))
  next = pay(next, career.clubId, 'staff', -staffBill(career))
  next = buildWeeks(pay(next, career.clubId, 'upkeep', -facilityBill(career)))
  next = staffReminder(youthWeek(next))
  if ((weekOf(career) + 1) % MARKET_REFRESH === 0) next = refreshStaffMarket(next)
  return coachWeek(weeklyOffers(marketWeek(next)))
}

// שבוע בלי מועדון: רק העולם מתקדם
const settleWeek = (career) => (career.clubId === null ? marketWeek(worldWeek(career)) : clubWeek(career, worldWeek(career)))

// שבוע חדש בשוק: השאלות, הצעות של אחרים ודוחות סקאוט, ובסוף התראה אחת על מה שהשתנה במעקב
const openWeek = (career) =>
  career.clubId === null ? syncShortlist(scoutWeek(loanWeek(career))) : shortlistWeek(scoutWeek(rivalWeek(loanWeek(career))))

const WARN_EVERY = 3 // סופי שבוע של ליגה
const TIRED = 55 // רעננות לפני משחק שממנו הפיזיותרפיסט מתריע. לבני 30 ומעלה מוקדם יותר.

// התרעת עומס, אחרי ההתאוששות: מי יעלה למשחק הבא עייף מדי
function loadWarning(career) {
  if (!staffOf(career).physio || !eventsOn(career).some((e) => e.type === 'league' && e.stage % WARN_EVERY === WARN_EVERY - 1)) return career
  const tired = squadOf(career, career.clubId)
    .filter((p) => !p.injury && p.stamina < TIRED + (p.age >= 30 ? 10 : 0))
    .sort((a, b) => a.stamina - b.stamina)
  if (!tired.length) return career
  const names = tired.slice(0, 3).map((p) => `${p.name} (רעננות ${p.stamina})`)
  const more = tired.length > 3 ? ` ועוד ${tired.length - 3}` : ''
  return notify(career, 'staff', `התרעת עומס מהפיזיותרפיסט: ${names.join(', ')}${more}. כדאי לתת מנוחה או להפחית אימונים.`)
}

// משחק רשמי שלי נרשם בפרופיל המאמן ואצל ההנהלה, אחרי שההגרלות והסדרות כבר התעדכנו
function reportMatch(career, mine, userResult) {
  const fixture = career.fixtures.find((f) => f.id === mine.id)
  return boardMatch(recordMatch(career, fixture), fixture, userResult)
}

const LAST_ROUND = LEAGUE_WEEKS - 1

// מה שהמועד הזה סוגר במפעלים: מענקים, הגרלות, פתיחת הפלייאוף והמשחק הבא בכל סדרה
const settleEvent = (career, event) => {
  if (event.type === 'cup' || event.type === 'euro') return settleCups(career, event)
  if (event.type === 'playoff') return settlePlayoffs(career)
  return event.type === 'league' && event.stage === LAST_ROUND ? openPlayoffs(career) : career
}

// סוגר תאריך אחד בלוח ועובר לתאריך הבא. אם למשתמש יש בו משחק, חובה להעביר את תוצאתו.
// מי שפוטר או סיים חוזה היום עוזב את המועדון בסוף היום, אחרי שכל החישובים שלו נסגרו.
export function advanceDay(career, userResult) {
  if (isSeasonOver(career)) return career
  const mine = userFixture(career)
  if (Boolean(mine) !== Boolean(userResult)) return career
  const matches = playMatches(career, mine, userResult)
  // במשחק חי הפציעות כבר קרו במים, ולכן מי ששיחק בו לא מוגרל שוב
  const live = new Set(userResult?.hurt ? Object.keys(userResult.players) : [])
  let next = aggravate(matches.next, matches.played)
  next = contactInjuries(next, userResult?.hurt ?? [])
  next = rollInjuries(next, 'match', (p) => (matches.played.has(p.id) && !live.has(p.id) ? MATCH_RISK : 0))
  next = settleHomeGame(next, mine)
  if (mine) next = { ...next, captainOpen: false } // הקפטן נבחר עד המשחק הרשמי הראשון
  next = eventsOn(career).reduce(settleEvent, next)
  if (mine) next = reportMatch(next, mine, userResult)
  if (isWeekEnd(career)) next = settleWeek(next)
  next = rest(next)
  if (isWeekEnd(career)) next = campFatigue(next, career) // אחרי ההתאוששות, ולכן היא מורגשת בשבוע הבא
  next = healDays(next, career)
  next = loadWarning(next)
  const date = nextDate(career)
  if (isSeasonOver({ ...next, date })) next = closeSeason(next)
  // אם התאריך הבא פותח חלון העברות, העסקאות הממתינות מתבצעות לפני המשחק
  next = executeTransfers({ ...next, date })
  if (isWeekEnd(career)) next = openWeek(next)
  next = isJobless(next) ? leaveClub(next) : { ...next, lineup: healthyLineup(next.lineup, squadOf(next, next.clubId)) }
  return isWeekEnd(career) ? jobsWeek(next) : next
}
