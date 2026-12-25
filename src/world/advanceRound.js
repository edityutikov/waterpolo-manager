import { squadOf, userFixture } from './generateWorld.js'
import { quickSim } from './quickSim.js'
import { clamp, createRng, hashSeed } from './rng.js'

// ציון משחק 1-10 לשחקן
export function matchRating(stat, isKeeper, goalsAgainst, margin) {
  let r = 6 + clamp(margin, -6, 6) * 0.08
  r += stat.goals * 0.55 + stat.assists * 0.3 + (stat.steals ?? 0) * 0.2 - stat.exclusions * 0.25
  if (isKeeper) r += stat.saves * 0.17 - goalsAgainst * 0.13
  return Math.round(clamp(r, 3, 10) * 10) / 10
}

function updatePlayer(p, stat, goalsAgainst, margin, rng) {
  const played = Boolean(stat?.played)
  const outcome = margin > 0 ? 3 : margin < 0 ? -3 : 0
  const next = {
    ...p,
    morale: clamp(Math.round(p.morale + outcome + (played ? 1 : -1)), 20, 100),
  }
  // stamina קיים רק במשחק של המשתמש; לשאר הקבוצות מוערכת עייפות טיפוסית
  const after = stat?.stamina ?? (played ? rng.range(35, 65) : 100)
  const recovery = 52 - Math.max(0, p.age - 27) * 1.2
  next.stamina = Math.round(clamp(after + recovery, 0, 100))
  if (played) {
    next.season = {
      apps: p.season.apps + 1,
      goals: p.season.goals + stat.goals,
      assists: p.season.assists + stat.assists,
      saves: p.season.saves + stat.saves,
      exclusions: p.season.exclusions + stat.exclusions,
    }
    next.ratings = [...p.ratings, matchRating(stat, p.position === 'GK', goalsAgainst, margin)].slice(-5)
  }
  return next
}

// סוגר מחזור: משחק המשתמש כבר שוחק, כל השאר מדומים.
export function advanceRound(career, userResult) {
  const mine = userFixture(career)
  if (!mine) return career
  const players = { ...career.players }
  const fixtures = career.fixtures.map((f) => {
    if (f.round !== career.round || f.result) return f
    const seed = hashSeed(career.seed, 'match', f.id)
    const result =
      f.id === mine.id ? userResult : quickSim(squadOf(career, f.home), squadOf(career, f.away), seed)
    const rng = createRng(seed ^ 0x5bd1e995)
    for (const [clubId, gf, ga] of [
      [f.home, result.home, result.away],
      [f.away, result.away, result.home],
    ]) {
      for (const p of squadOf(career, clubId)) players[p.id] = updatePlayer(p, result.players[p.id], ga, gf - ga, rng)
    }
    // בשמירה נשארת רק התוצאה; הסטטיסטיקה כבר נצברה אצל השחקנים
    return { ...f, result: { home: result.home, away: result.away, quarters: result.quarters } }
  })
  return { ...career, players, fixtures, round: career.round + 1 }
}
