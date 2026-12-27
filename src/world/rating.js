import { clamp } from './rng.js'

// ציון משחק 1-10 לשחקן
export function matchRating(stat, isKeeper, goalsAgainst, margin) {
  let r = 6 + clamp(margin, -6, 6) * 0.08
  r += stat.goals * 0.55 + stat.assists * 0.3 + (stat.steals ?? 0) * 0.2 - stat.exclusions * 0.25
  if (isKeeper) r += stat.saves * 0.17 - goalsAgainst * 0.13
  return Math.round(clamp(r, 3, 10) * 10) / 10
}
