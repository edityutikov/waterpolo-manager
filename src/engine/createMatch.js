import { squadOf, userFixture } from '../world/generateWorld.js'
import { autoLineup } from '../world/lineup.js'
import { createRng, hashSeed } from '../world/rng.js'
import { pickBaseTactics } from './coachAI.js'
import { MatchEngine } from './matchEngine.js'

// בונה את משחק המשתמש במחזור הנוכחי
export function createUserMatch(career) {
  const fixture = userFixture(career)
  const seed = hashSeed(career.seed, 'match', fixture.id)
  const side = (clubId) => {
    const players = squadOf(career, clubId)
    const mine = clubId === career.clubId
    return {
      club: career.clubs[clubId],
      players,
      lineup: mine ? career.lineup : autoLineup(players),
      tactics: mine ? career.tactics : pickBaseTactics(players, createRng(seed ^ 0x1234)),
    }
  }
  return new MatchEngine({
    home: side(fixture.home),
    away: side(fixture.away),
    seed,
    userTeam: fixture.home === career.clubId ? 0 : 1,
  })
}
