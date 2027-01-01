import { CLUBS } from '../data/clubs.js'
import { DEFAULT_NAME } from '../data/board.js'
import { DEFAULT_TACTICS } from '../data/tactics.js'
import { LEAGUES } from '../data/leagues.js'
import { openingTraining } from '../data/training.js'
import { openBoard } from './board.js'
import { bosmanDate, buildCalendar } from './calendar.js'
import { naturalCaptains } from './captain.js'
import { openingCupFixtures } from './cups.js'
import { lockFaces } from './faces.js'
import { startFacilities } from './facilities.js'
import { EURO_ENTRY, pay, payroll, seasonBudgets } from './finance.js'
import { openingPool } from './freeAgents.js'
import { createJobs } from './jobs.js'
import { autoLineup } from './lineup.js'
import { newManager } from './manager.js'
import { generateRoster, withStartContract } from './players.js'
import { emptyRecords } from './records.js'
import { createRng, hashSeed } from './rng.js'
import { createSchedule } from './schedule.js'
import { openSponsors } from './sponsors.js'
import { leagueClubIds, squadOf } from './squads.js'
import { createAllStaff, refreshStaffMarket } from './staff.js'
import { contractNotice } from './contracts.js'
import { emptyMarket } from './transfers.js'
import { createYouth } from './youth.js'

export const SAVE_VERSION = 12
export const FIRST_YEAR = 2026

// פתיחת עונה: לוח ליגות, הגרלות גביעים, יומן כספים, תקציבים, מועמדים חדשים לצוות והצעות ספונסרים.
// במצב "מאמן בלבד" הספונסרים כבר חתומים, וההנהלה קובעת תקציבים ויעדים. בלי מועדון נפתח רק העולם. נדרש career.seeds.
export function openSeason(career) {
  const seed = hashSeed(career.seed, career.year)
  const calendar = buildCalendar(career.year)
  let next = {
    ...career,
    calendar,
    date: calendar[0].date,
    prep: [],
    captainOpen: true,
    market: { ...career.market, approachFrom: bosmanDate(calendar) },
    fixtures: LEAGUES.flatMap((l) => createSchedule(l.id, leagueClubIds(career, l.id), seed, calendar)),
    finance: { opening: career.clubs[career.clubId]?.budget ?? 0, ledger: [], transferBudget: 0, wageCap: 0 },
  }
  next.fixtures = [...next.fixtures, ...openingCupFixtures(next)]
  const entrants = new Set(next.fixtures.filter((f) => f.comp === 'euro').flatMap((f) => [f.home, f.away]))
  for (const id of entrants) next = pay(next, id, 'prize', EURO_ENTRY, 'השתתפות בליגת האלופות')
  if (next.clubId === null) return { ...next, captainOpen: false }
  const budgets = seasonBudgets(next.clubs[next.clubId].budget, payroll(next))
  next = refreshStaffMarket(next)
  return openBoard(openSponsors({ ...next, finance: { ...next.finance, ...budgets } }))
}

// customClub (אופציונלי): { replaceId, name, colors } - מחליף מועדון קיים בליגה הישראלית
export function createCareer({ seed, managerName, clubId, customClub, mode = 'owner' }) {
  const name = managerName.trim() || DEFAULT_NAME
  const clubs = {}
  for (const club of CLUBS) {
    clubs[club.id] =
      customClub?.replaceId === club.id
        ? { ...club, name: customClub.name, short: customClub.name.slice(0, 12), colors: customClub.colors, custom: true }
        : club
  }
  const players = {}
  for (const club of Object.values(clubs)) {
    for (const p of generateRoster(club, createRng(hashSeed(seed, 'roster', club.id)))) players[p.id] = withStartContract(seed, p)
  }
  // בעונה הראשונה הדירוג לגביעים ולאירופה הוא לפי יוקרה
  const seeds = Object.fromEntries(
    LEAGUES.map((l) => [l.id, leagueClubIds({ clubs }, l.id).sort((a, b) => clubs[b].prestige - clubs[a].prestige || a.localeCompare(b))]),
  )
  const calendar = buildCalendar(FIRST_YEAR)
  const career = {
    version: SAVE_VERSION,
    seed,
    mode,
    manager: newManager({ name, clubId, prestige: clubs[clubId].prestige, year: FIRST_YEAR }),
    board: null,
    clubId,
    year: FIRST_YEAR,
    calendar,
    date: calendar[0].date,
    clubs,
    players,
    seeds,
    nextId: 1,
    captains: naturalCaptains({ clubs, players }),
    lineup: autoLineup(squadOf({ players }, clubId)),
    tactics: DEFAULT_TACTICS,
    training: openingTraining(),
    freeAgents: openingPool(seed, clubs),
    market: emptyMarket(),
    shortlist: {},
    scouting: { jobs: [], reports: [] },
    inbox: [],
    unread: 0,
    history: [],
    legends: {},
    records: emptyRecords(),
    archive: {},
    jobs: mode === 'manager' ? createJobs() : null,
    staff: createAllStaff(seed, clubs),
    staffMarket: [],
    facilities: startFacilities(clubs[clubId]),
  }
  return lockFaces(contractNotice(openSeason(createYouth(career))))
}
