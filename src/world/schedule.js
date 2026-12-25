import { createRng, hashSeed } from './rng.js'

export const ROUNDS = 14
const SEASON_START = Date.UTC(2026, 9, 10) // שבת, 10 באוקטובר 2026
const WEEK = 7 * 24 * 3600 * 1000

export const roundDate = (round) => new Date(SEASON_START + round * WEEK)

// סיבוב כפול בשיטת המעגל: 7 מחזורים ואז אותם מחזורים בהיפוך ביתיות.
export function createSchedule(leagueId, clubIds, seed) {
  const rng = createRng(hashSeed(seed, 'schedule', leagueId))
  const ids = [...clubIds]
  for (let i = ids.length - 1; i > 0; i--) {
    const j = rng.int(0, i)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  const n = ids.length
  const half = n - 1
  const fixtures = []
  for (let r = 0; r < half; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = i === 0 ? ids[n - 1] : ids[(r + i) % half]
      const b = ids[(r + half - i) % half]
      const flip = i === 0 ? r % 2 === 1 : i % 2 === 1
      const [home, away] = flip ? [b, a] : [a, b]
      fixtures.push({ id: `${leagueId}-r${r}-${i}`, leagueId, round: r, home, away, result: null })
      fixtures.push({ id: `${leagueId}-r${r + half}-${i}`, leagueId, round: r + half, home: away, away: home, result: null })
    }
  }
  return fixtures.sort((x, y) => x.round - y.round)
}
