import { loadOf } from '../data/training.js'
import { FOCUS_IDS } from '../world/training.js'
import { advanceDay } from '../world/advanceDay.js'
import { setWageCap } from '../world/finance.js'
import { autoLineup, swapPlayers } from '../world/lineup.js'
import { startNextSeason } from '../world/seasonEnd.js'
import { squadOf } from '../world/squads.js'
import { answerOffer, makeOffer, toggleListed } from '../world/transfers.js'
import { extendStaff, fireStaff, hireStaff } from '../world/staff.js'
import { graduates, promoteYouth, releaseGraduates, toggleWatch } from '../world/youth.js'

export const initialState = { slot: null, career: null }

function careerReducer(career, action) {
  switch (action.type) {
    case 'SWAP_PLAYERS': {
      const lineup = swapPlayers(career.lineup, action.a, action.b, squadOf(career, career.clubId))
      return lineup ? { ...career, lineup } : career
    }
    case 'AUTO_LINEUP':
      return { ...career, lineup: autoLineup(squadOf(career, career.clubId)) }
    case 'SET_TACTICS':
      return { ...career, tactics: { ...career.tactics, ...action.patch } }
    case 'SET_FOCUS':
      return FOCUS_IDS.includes(action.focus) ? { ...career, training: { ...career.training, focus: action.focus } } : career
    case 'SET_SESSIONS':
      return Number.isInteger(action.sessions) && loadOf(action.sessions) ? { ...career, training: { ...career.training, sessions: action.sessions } } : career
    case 'FINISH_DAY':
      // day מונע סגירה כפולה של אותו מועד. result חסר כשאין למשתמש משחק.
      return action.day === career.day ? advanceDay(career, action.result) : career
    case 'NEXT_SEASON':
      // קודם צריך להחליט על כל מי שמסיים את הנוער
      return action.year === career.year && !graduates(career).length ? startNextSeason(career) : career
    case 'SET_WAGE_CAP':
      return setWageCap(career, action.wageCap)
    case 'MAKE_OFFER':
      return makeOffer(career, action.playerId, action.amount)
    case 'TOGGLE_LISTED':
      return toggleListed(career, action.playerId)
    case 'ANSWER_OFFER':
      return answerOffer(career, action.offerId, action.accept)
    case 'PROMOTE_YOUTH':
      return promoteYouth(career, action.playerId)
    case 'RELEASE_YOUTH':
      return releaseGraduates(career, action.playerIds)
    case 'TOGGLE_WATCH':
      return toggleWatch(career, action.playerId)
    case 'HIRE_STAFF':
      return hireStaff(career, action.personId)
    case 'FIRE_STAFF':
      return fireStaff(career, action.role)
    case 'EXTEND_STAFF':
      return extendStaff(career, action.role)
    default:
      return career
  }
}

export function gameReducer(state, action) {
  if (action.type === 'OPEN') return { slot: action.slot, career: action.career }
  if (action.type === 'CLOSE') return initialState
  if (!state.career) return state
  const career = careerReducer(state.career, action)
  return career === state.career ? state : { ...state, career }
}
