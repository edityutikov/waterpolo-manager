import { CALENDAR, SEASON_DAYS, restDays } from './calendar.js'
import { isKnockout, settleCups } from './cups.js'
import { homeGate, pay, wageBill, weeklySponsor } from './finance.js'
import { MATCH_RISK, healWeek, rollInjuries } from './injuries.js'
import { repairLineup } from './lineup.js'
import { DEFAULT_SESSIONS, loadOf } from '../data/training.js'
import { quickSim } from './quickSim.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { closeSeason } from './seasonEnd.js'
import { squadOf, userFixture } from './squads.js'
import { trainWeek, trainingRisk } from './training.js'
import { executeTransfers, weeklyOffers } from './transfers.js'

export const matchSeed = (career, fixture) => hashSeed(career.seed, career.year, 'match', fixture.id)

// ציון משחק 1-10 לשחקן
export function matchRating(stat, isKeeper, goalsAgainst, margin) {
  let r = 6 + clamp(margin, -6, 6) * 0.08
  r += stat.goals * 0.55 + stat.assists * 0.3 + (stat.steals ?? 0) * 0.2 - stat.exclusions * 0.25
  if (isKeeper) r += stat.saves * 0.17 - goalsAgainst * 0.13
  return Math.round(clamp(r, 3, 10) * 10) / 10
}

function afterMatch(p, stat, goalsAgainst, margin, rng) {
  const played = Boolean(stat?.played)
  const outcome = margin > 0 ? 3 : margin < 0 ? -3 : 0
  // stamina קיים רק במשחק של המשתמש; לשאר הקבוצות מוערכת עייפות טיפוסית
  const stamina = stat?.stamina ?? (played ? Math.max(15, p.stamina - rng.range(30, 55)) : p.stamina)
  const next = { ...p, stamina, morale: clamp(Math.round(p.morale + outcome + (played ? 1 : -1)), 20, 100) }
  if (!played) return next
  next.season = {
    apps: p.season.apps + 1,
    goals: p.season.goals + stat.goals,
    assists: p.season.assists + stat.assists,
    saves: p.season.saves + stat.saves,
    exclusions: p.season.exclusions + stat.exclusions,
  }
  next.ratings = [...p.ratings, matchRating(stat, p.position === 'GK', goalsAgainst, margin)].slice(-5)
  return next
}

// כל המשחקים של המועד: משחק המשתמש כבר שוחק, השאר מדומים
function playMatches(career, mine, userResult) {
  const players = { ...career.players }
  const played = new Set()
  const fixtures = career.fixtures.map((f) => {
    if (f.day !== career.day) return f
    const seed = matchSeed(career, f)
    const options = { knockout: isKnockout(f), neutral: Boolean(f.neutral) }
    const result = f === mine ? userResult : quickSim(squadOf(career, f.home), squadOf(career, f.away), seed, options)
    const rng = createRng(seed ^ 0x5bd1e995)
    for (const [clubId, gf, ga] of [
      [f.home, result.home, result.away],
      [f.away, result.away, result.home],
    ]) {
      for (const p of squadOf(career, clubId)) {
        players[p.id] = afterMatch(p, result.players[p.id], ga, gf - ga, rng)
        if (result.players[p.id]?.played) played.add(p.id)
      }
    }
    // בשמירה נשארת רק התוצאה; הסטטיסטיקה כבר נצברה אצל השחקנים
    return { ...f, result: { home: result.home, away: result.away, quarters: result.quarters, shootout: result.shootout ?? null } }
  })
  return { next: { ...career, players, fixtures }, played }
}

// התאוששות עד המועד הבא: כ-52 נקודות בשבוע מלא בעומס רגיל, פחות לוותיקים
function rest(career) {
  const days = restDays(career.day)
  const normal = loadOf(DEFAULT_SESSIONS).recovery
  const mine = loadOf(career.training.sessions).recovery
  const players = {}
  for (const [id, p] of Object.entries(career.players)) {
    const recovery = ((p.clubId === career.clubId ? mine : normal) - Math.max(0, p.age - 27) * 1.2) * (days / 7)
    players[id] = { ...p, stamina: Math.round(clamp(p.stamina + recovery, 0, 100)) }
  }
  return { ...career, players }
}

function settleHomeGame(career, mine) {
  if (!mine || mine.neutral || mine.home !== career.clubId) return career
  const { crowd, income } = homeGate(career.clubs[mine.home], career.clubs[mine.away], mine.comp)
  return pay(career, career.clubId, 'gate', income, `${crowd} צופים`)
}

function settleWeek(career) {
  let next = trainWeek(career)
  next = rollInjuries(next, 'training', trainingRisk(career))
  next = pay(next, career.clubId, 'sponsor', weeklySponsor(career.clubs[career.clubId]))
  next = pay(next, career.clubId, 'wages', -wageBill(squadOf(career, career.clubId)))
  return weeklyOffers(next)
}

// סוגר את המועד הנוכחי בלוח. אם למשתמש יש בו משחק, חובה להעביר את תוצאתו.
export function advanceDay(career, userResult) {
  if (career.day >= SEASON_DAYS) return career
  const mine = userFixture(career)
  if (Boolean(mine) !== Boolean(userResult)) return career
  const isWeekend = CALENDAR[career.day].type === 'league'
  const matches = playMatches(career, mine, userResult)
  // קודם יורד שבוע לפצועים הקיימים, ורק אחר כך נפצעים חדשים
  let next = isWeekend ? healWeek(matches.next) : matches.next
  next = rollInjuries(next, 'match', (p) => (matches.played.has(p.id) ? MATCH_RISK : 0))
  next = settleHomeGame(next, mine)
  next = isWeekend ? settleWeek(next) : settleCups(next)
  next = rest(next)
  if (career.day === SEASON_DAYS - 1) next = closeSeason(next)
  // אם המועד הבא פותח חלון העברות, העסקאות הממתינות מתבצעות לפני המשחק
  next = executeTransfers({ ...next, day: career.day + 1 })
  return { ...next, lineup: repairLineup(next.lineup, squadOf(next, next.clubId)) }
}
