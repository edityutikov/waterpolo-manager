import { advanceRound } from '../world/advanceRound.js'
import { squadOf } from '../world/generateWorld.js'
import { autoLineup, swapPlayers } from '../world/lineup.js'

export const initialState = { slot: null, career: null }

export function gameReducer(state, action) {
  const { career } = state
  switch (action.type) {
    case 'OPEN':
      return { slot: action.slot, career: action.career }
    case 'CLOSE':
      return initialState
    case 'SWAP_PLAYERS': {
      const lineup = swapPlayers(career.lineup, action.a, action.b, squadOf(career, career.clubId))
      return lineup ? { ...state, career: { ...career, lineup } } : state
    }
    case 'AUTO_LINEUP':
      return { ...state, career: { ...career, lineup: autoLineup(squadOf(career, career.clubId)) } }
    case 'SET_TACTICS':
      return { ...state, career: { ...career, tactics: { ...career.tactics, ...action.patch } } }
    case 'FINISH_ROUND':
      // round מונע סגירה כפולה של אותו מחזור
      return action.round === career.round ? { ...state, career: advanceRound(career, action.result) } : state
    default:
      return state
  }
}
