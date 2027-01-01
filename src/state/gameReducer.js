import { FOCUS_IDS, loadOf, trimUnits, unitsFor, unitsUsed } from '../data/training.js'
import { SLOTS } from '../data/positions.js'
import { advance, advanceToEvent } from '../world/advance.js'
import { setCaptain } from '../world/captain.js'
import { awaitingCoach, leaveAtEnd, makeRequest, negotiateCoach } from '../world/boardDeals.js'
import { offerContract, releasePlayer } from '../world/contracts.js'
import { startUpgrade } from '../world/facilities.js'
import { setWageCap } from '../world/finance.js'
import { readInbox } from '../world/inbox.js'
import { applyJob, dropJob, negotiateJob, openTalk } from '../world/jobs.js'
import { boardRuns, endTenure, isJobless } from '../world/manager.js'
import { answerLoan, requestLoan, toggleLoanListed } from '../world/loans.js'
import { clearStarters, placePlayer, swapPlayers } from '../world/lineup.js'
import { sendScout } from '../world/scoutReports.js'
import { startNextSeason } from '../world/seasonEnd.js'
import { toggleShortlist } from '../world/shortlist.js'
import { bookCamp, bookFriendly, bookTournament, cancelPrep, playPrepGame, startPrep, toggleGuest } from '../world/prep.js'
import { negotiate, signSponsor } from '../world/sponsors.js'
import { rosterOf } from '../world/squads.js'
import { leaveClub } from '../world/switchClub.js'
import { answerOffer, makeOffer, toggleListed } from '../world/transfers.js'
import { extendStaff, fireStaff, hireStaff } from '../world/staff.js'
import { graduates, promoteYouth, releaseGraduates, returnToYouth, toggleWatch } from '../world/youth.js'

// stop = למה נעצר הדילוג האחרון (advance.js). לא נשמר.
export const initialState = { slot: null, career: null, stop: null }

// במצב "מאמן בלבד" אלה החלטות של ההנהלה, והמאמן מגיש בקשה (BOARD_REQUEST)
const OWNER_ONLY = ['SET_WAGE_CAP', 'UPGRADE_FACILITY', 'SIGN_SPONSOR', 'NEGOTIATE_SPONSOR']

// בעלים לא מתפטר ולא מחפש משרה. מאמן בלי מועדון יכול רק לחפש משרה ולהתקדם בזמן.
const JOB_ACTIONS = ['JOB_APPLY', 'JOB_TALK', 'JOB_NEGOTIATE', 'JOB_DROP', 'JOBS_RECAP']
const JOBLESS = [...JOB_ACTIONS, 'FINISH_DAY', 'NEXT_SEASON', 'READ_INBOX']

function isBlocked(career, { type }) {
  if (!boardRuns(career)) return type === 'RESIGN' || JOB_ACTIONS.includes(type)
  return isJobless(career) ? !JOBLESS.includes(type) : OWNER_ONLY.includes(type)
}

function careerReducer(career, action) {
  if (isBlocked(career, action)) return career
  switch (action.type) {
    case 'SWAP_PLAYERS': {
      const lineup = swapPlayers(career.lineup, action.a, action.b, rosterOf(career))
      return lineup ? { ...career, lineup } : career
    }
    case 'CLEAR_LINEUP':
      return { ...career, lineup: clearStarters(career.lineup) }
    case 'PLACE_PLAYER': {
      const lineup = SLOTS.includes(action.slot) && placePlayer(career.lineup, action.slot, action.playerId, rosterOf(career))
      return lineup ? { ...career, lineup } : career
    }
    case 'SET_TACTICS':
      return { ...career, tactics: { ...career.tactics, ...action.patch } }
    case 'CHANGE_UNITS': {
      const { units, sessions } = career.training
      const { focus, by } = action
      if (!FOCUS_IDS.includes(focus) || (by !== 1 && by !== -1)) return career
      if (units[focus] + by < 0 || unitsUsed(units) + by > unitsFor(sessions)) return career
      return { ...career, training: { ...career.training, units: { ...units, [focus]: units[focus] + by } } }
    }
    case 'SET_SESSIONS': {
      const { sessions } = action
      if (!Number.isInteger(sessions) || !loadOf(sessions)) return career
      return { ...career, training: { ...career.training, sessions, units: trimUnits(career.training.units, unitsFor(sessions)) } }
    }
    case 'FINISH_DAY':
      // date מונע סגירה כפולה של אותו מועד. result חסר כשאין למשתמש משחק, ואז זה שבוע שלם קדימה.
      return action.date === career.date ? advance(career, action.result) : career
    case 'BOOK_FRIENDLY':
      return bookFriendly(career, action.week, action.rivalId)
    case 'BOOK_CAMP':
      return bookCamp(career, action.week, action.level, action.focus, action.drills)
    case 'BOOK_TOURNAMENT':
      return bookTournament(career, action.week, action.format, action.clubs)
    case 'CANCEL_PREP':
      return cancelPrep(career, action.week)
    case 'START_PREP':
      return startPrep(career)
    case 'TOGGLE_GUEST':
      return toggleGuest(career, action.playerId)
    case 'PLAY_PREP_GAME':
      // בלי result: סימולציה מהירה
      return playPrepGame(career, action.gameId, action.result)
    case 'NEXT_SEASON':
      // קודם צריך להחליט על כל מי שמסיים את הנוער, ועל הצעת החוזה של המאמן
      return action.year === career.year && !graduates(career).length && !awaitingCoach(career) ? startNextSeason(career) : career
    case 'READ_INBOX':
      return readInbox(career)
    case 'SET_WAGE_CAP':
      return setWageCap(career, action.wageCap)
    case 'MAKE_OFFER':
      return makeOffer(career, action.playerId, action.amount)
    case 'OFFER_CONTRACT':
      return offerContract(career, action.playerId, action.salary, action.years)
    case 'RELEASE_PLAYER':
      return releasePlayer(career, action.playerId)
    case 'SET_CAPTAIN':
      return setCaptain(career, action.playerId)
    case 'TOGGLE_LISTED':
      return toggleListed(career, action.playerId)
    case 'ANSWER_OFFER':
      return answerOffer(career, action.offerId, action.accept)
    case 'TOGGLE_LOAN_LISTED':
      return toggleLoanListed(career, action.playerId)
    case 'ANSWER_LOAN':
      return answerLoan(career, action.offerId, action.accept)
    case 'REQUEST_LOAN':
      return requestLoan(career, action.playerId, action.share, action.fee)
    case 'TOGGLE_SHORTLIST':
      return toggleShortlist(career, action.playerId)
    case 'SEND_SCOUT':
      return sendScout(career, action.playerId)
    case 'PROMOTE_YOUTH':
      return promoteYouth(career, action.playerId)
    case 'RETURN_TO_YOUTH':
      return returnToYouth(career, action.playerId)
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
    case 'SIGN_SPONSOR':
      return signSponsor(career, action.offerId)
    case 'NEGOTIATE_SPONSOR':
      return negotiate(career, action.offerId, { base: action.base, years: action.years, goal: action.goal })
    case 'UPGRADE_FACILITY':
      return startUpgrade(career, action.track)
    case 'BOARD_REQUEST':
      return makeRequest(career, action.request, action.wageCap)
    case 'NEGOTIATE_COACH':
      return negotiateCoach(career, { years: action.years, goal: action.goal, bonus: action.bonus })
    case 'END_TENURE':
      return leaveClub(leaveAtEnd(career))
    case 'RESIGN':
      return leaveClub(endTenure(career, 'resigned'))
    case 'JOB_APPLY':
      return applyJob(career, action.clubId)
    case 'JOB_TALK':
      return openTalk(career, action.clubId)
    case 'JOB_NEGOTIATE':
      return negotiateJob(career, { years: action.years, goal: action.goal, bonus: action.bonus })
    case 'JOB_DROP':
      return dropJob(career, action.clubId)
    case 'JOBS_RECAP':
      return career.jobs.recap ? { ...career, jobs: { ...career.jobs, recap: false } } : career
    default:
      return career
  }
}

export function gameReducer(state, action) {
  if (action.type === 'OPEN') return { slot: action.slot, career: action.career, stop: null }
  if (action.type === 'CLOSE') return initialState
  if (!state.career) return state
  if (action.type === 'NEXT_EVENT') return action.date === state.career.date ? { ...state, ...advanceToEvent(state.career) } : state
  const career = careerReducer(state.career, action)
  // אחרי שבוע חדש או מעבר מועדון, סיבת העצירה הקודמת כבר לא רלוונטית
  const same = career.date === state.career.date && career.clubId === state.career.clubId
  return career === state.career ? state : { ...state, career, stop: same ? state.stop : null }
}
