import { matchSeed } from '../world/advanceDay.js'
import { captainOf } from '../world/captain.js'
import { isKnockout } from '../world/cups.js'
import { autoLineup, matchSquad } from '../world/lineup.js'
import { gameSeed, hurtShare, sideClub, sideSquad } from '../world/prep.js'
import { createRng } from '../world/rng.js'
import { hurtableIds } from '../world/injuries.js'
import { squadOf, userFixture } from '../world/squads.js'
import { effect, levelIn } from '../world/staff.js'
import { pickBaseTactics } from './coachAI.js'
import { MatchEngine } from './matchEngine.js'

const drillsOf = ({ training: { attack, defense, center } }) => ({ attack, defense, center })

// בונה את משחק המשתמש במועד הנוכחי. game = משחק של אירוע הכנה (prep.js), עם אורחים מהנוער ועם סיכון פציעה נמוך.
export function createUserMatch(career, game = null) {
  const fixture = game ?? userFixture(career)
  const seed = game ? gameSeed(career, game) : matchSeed(career, fixture)
  const hurtable = (clubId) => {
    const ids = hurtableIds(career, clubId)
    if (!game) return ids
    const rng = createRng(seed ^ 0x77)
    return new Set([...ids].filter(() => rng.chance(hurtShare(career))))
  }
  const side = (clubId) => {
    const squad = game ? sideSquad(career, clubId) : squadOf(career, clubId)
    const mine = clubId === career.clubId
    const lineup = mine ? career.lineup : autoLineup(squad)
    const players = matchSquad(squad, lineup)
    return {
      club: sideClub(career, clubId),
      players,
      lineup,
      tactics: mine ? career.tactics : pickBaseTactics(players, createRng(seed ^ 0x1234)),
      composure: effect(career, 'assistant', 'composure', clubId),
      drain: effect(career, 'fitness', 'drain', clubId),
      hurtable: hurtable(clubId),
      captainId: captainOf(career, clubId),
      ...(mine && { assistant: levelIn(career, 'assistant'), powerplay: career.training.powerplay, mandown: career.training.mandown, cohesion: career.training.cohesion, zonal: career.training.zonal, drills: drillsOf(career) }),
    }
  }
  return new MatchEngine({
    home: side(fixture.home),
    away: side(fixture.away),
    seed,
    userTeam: fixture.home === career.clubId ? 0 : 1,
    big: !game && fixture.comp !== 'league', // גביע, אירופה ופלייאוף
    knockout: game ? game.knockout : isKnockout(fixture),
  })
}
