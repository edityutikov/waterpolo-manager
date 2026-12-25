import { isKnockout } from '../src/world/cups.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { createCareer } from '../src/world/generateWorld.js'
import { quickSim } from '../src/world/quickSim.js'
import { isSeasonOver } from '../src/world/seasonEnd.js'
import { squadOf, userFixture } from '../src/world/squads.js'

export const make = (extra) => createCareer({ seed: 42, managerName: 'אדי', clubId: 'isr-1', ...extra })

// משחק המשתמש מדומה, כדי לקדם את הלוח מהר
export function playDay(career) {
  const f = userFixture(career)
  const result = f && quickSim(squadOf(career, f.home), squadOf(career, f.away), 5 + career.day, { knockout: isKnockout(f), neutral: Boolean(f.neutral) })
  return gameReducer({ slot: 1, career }, { type: 'FINISH_DAY', day: career.day, result }).career
}

export function playSeason(career, onDay) {
  let c = career
  while (!isSeasonOver(c)) {
    c = playDay(c)
    onDay?.(c)
  }
  return c
}
