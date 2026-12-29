import { LEAGUE_WEEKS, dateOfStage, leagueSlot } from './calendar.js'
import { createRng, hashSeed } from './rng.js'

export const leagueRounds = (clubCount) => (clubCount - 1) * 2

// סיבוב כפול בשיטת המעגל לכל מספר זוגי של קבוצות: סיבוב אחד, ואז אותם מחזורים בהיפוך ביתיות.
export function createSchedule(leagueId, clubIds, seed, calendar) {
  const n = clubIds.length
  if (n < 2 || n % 2 !== 0) throw new Error(`league ${leagueId} needs an even number of clubs`)
  if (leagueRounds(n) > LEAGUE_WEEKS) throw new Error(`league ${leagueId} has more rounds than the season calendar`)
  const rng = createRng(hashSeed(seed, 'schedule', leagueId))
  const ids = [...clubIds]
  for (let i = n - 1; i > 0; i--) {
    const j = rng.int(0, i)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  const half = n - 1
  const rounds = leagueRounds(n)
  const fixture = (round, i, home, away) => ({
    id: `${leagueId}-r${round}-${i}`,
    comp: 'league',
    leagueId,
    round,
    date: dateOfStage(calendar, 'league', leagueSlot(round, rounds)),
    home,
    away,
    result: null,
  })
  const fixtures = []
  for (let r = 0; r < half; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = i === 0 ? ids[n - 1] : ids[(r + i) % half]
      const b = ids[(r + half - i) % half]
      const flip = i === 0 ? r % 2 === 1 : i % 2 === 1
      const [home, away] = flip ? [b, a] : [a, b]
      fixtures.push(fixture(r, i, home, away), fixture(r + half, i, away, home))
    }
  }
  return fixtures.sort((x, y) => x.round - y.round)
}
