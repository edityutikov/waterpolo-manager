import { clamp } from './rng.js'

const USUAL_SAVES = 0.6 // מעט מתחת לממוצע במנוע המלא (63%), כדי ששוער רגיל יקבל ציון כמו שחקן שדה

export const MIN_RATED_SECONDS = 120 // שניות שעון משחק במים. פחות מזה: אין ציון.

// ציון משחק 1.0-10.0, או null למי ששיחק פחות מ-2 דקות.
// משחקים מדומים נותנים רק שערים, בישולים, עצירות והרחקות, ובמשחק חי יש שורה מלאה. במשחקי נוער אין seconds, ומי ששיחק מקבל ציון.
export function matchRating(stat, isKeeper, goalsAgainst, margin) {
  if (stat.seconds < MIN_RATED_SECONDS) return null
  let r = 6 + clamp(margin, -6, 6) * 0.08
  r += stat.goals * 0.55 + stat.assists * 0.3 - stat.exclusions * 0.25
  if (stat.turnovers !== undefined) {
    r += stat.steals * 0.2 + stat.blocks * 0.2 + stat.drawn * 0.15 - stat.turnovers * 0.15 - (stat.shots - stat.goals) * 0.06
    if (isKeeper) r += (stat.saves - USUAL_SAVES * (stat.saves + stat.conceded)) * 0.4
  } else if (isKeeper) r += stat.saves * 0.17 - goalsAgainst * 0.13
  return Math.round(clamp(r, 1, 10) * 10) / 10
}

// הציון של שחקן מתוך engine.snapshot()
export const liveRating = ({ stat, position }, margin) => matchRating(stat, position === 'GK', stat.conceded, margin)

// מצטיין המשחק משתי הקבוצות. בשוויון: מהמנצחת, ואז מי שהבקיע יותר.
export function bestPlayer(teams) {
  const list = teams.flatMap((team, side) => {
    const margin = team.score - teams[1 - side].score
    return team.roster.map((player) => ({ player, side, margin, rating: liveRating(player, margin) })).filter((x) => x.rating !== null)
  })
  return list.sort((a, b) => b.rating - a.rating || b.margin - a.margin || b.player.stat.goals - a.player.stat.goals)[0] ?? null
}
