import { matchSeed } from '../world/advanceDay.js'
import { isKnockout } from '../world/cups.js'
import { autoLineup, matchSquad } from '../world/lineup.js'
import { createRng } from '../world/rng.js'
import { hurtableIds } from '../world/injuries.js'
import { squadOf, userFixture } from '../world/squads.js'
import { effect } from '../world/staff.js'
import { pickBaseTactics } from './coachAI.js'
import { MatchEngine } from './matchEngine.js'

const drillsOf = ({ training: { attack, defense, center } }) => ({ attack, defense, center })

// בונה את משחק המשתמש במועד הנוכחי
export function createUserMatch(career) {
  const fixture = userFixture(career)
  const seed = matchSeed(career, fixture)
  const side = (clubId) => {
    const squad = squadOf(career, clubId)
    const mine = clubId === career.clubId
    const lineup = mine ? career.lineup : autoLineup(squad)
    const players = matchSquad(squad, lineup)
    return {
      club: career.clubs[clubId],
      players,
      lineup,
      tactics: mine ? career.tactics : pickBaseTactics(players, createRng(seed ^ 0x1234)),
      composure: effect(career, 'assistant', 'composure', clubId),
      drain: effect(career, 'fitness', 'drain', clubId),
      hurtable: hurtableIds(career, clubId),
      ...(mine && { powerplay: career.training.powerplay, mandown: career.training.mandown, cohesion: career.training.cohesion, zonal: career.training.zonal, drills: drillsOf(career) }),
    }
  }
  return new MatchEngine({
    home: side(fixture.home),
    away: side(fixture.away),
    seed,
    userTeam: fixture.home === career.clubId ? 0 : 1,
    knockout: isKnockout(fixture),
  })
}
