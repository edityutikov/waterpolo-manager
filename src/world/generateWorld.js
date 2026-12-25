import { CLUBS } from '../data/clubs.js'
import { LEAGUES } from '../data/leagues.js'
import { DEFAULT_TACTICS } from '../data/labels.js'
import { NAME_POOLS } from '../data/namePools.js'
import { ATTRS, overallOf } from '../data/positions.js'
import { autoLineup } from './lineup.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { createSchedule } from './schedule.js'

export const SAVE_VERSION = 1

const BIAS = {
  GK: { swim: -14, shoot: -32, def: 5, pass: -2, str: 2 },
  CF: { swim: -7, shoot: 3, def: -5, pass: -2, str: 8 },
  CB: { swim: -1, shoot: -6, def: 6, pass: -3, str: 5 },
  LW: { swim: 6, shoot: 2, def: -3, pass: 0, str: -7 },
  RW: { swim: 6, shoot: 2, def: -3, pass: 0, str: -7 },
  LD: { swim: 2, shoot: 4, def: -2, pass: 3, str: -6 },
  RD: { swim: 2, shoot: 4, def: -2, pass: 3, str: -6 },
}

const NATIONS = Object.keys(NAME_POOLS)

function createPlayer(rng, club, position, number, depth, usedNames) {
  const age = Math.round(clamp(25.5 + rng.gauss() * 4.8, 17, 36))
  const foreign = rng.chance(0.06 + club.prestige / 700)
  const nationality = foreign ? rng.pick(NATIONS.filter((n) => n !== club.leagueId)) : club.leagueId
  const pool = NAME_POOLS[nationality]
  let name
  do name = `${rng.pick(pool.first)} ${rng.pick(pool.last)}`
  while (usedNames.has(name))
  usedNames.add(name)

  const youth = age < 22 ? (22 - age) * 1.6 : 0
  const base = 39 + club.prestige * 0.43 + rng.gauss() * 3.5 + (depth === 0 ? 3 : -3) - youth
  const attrs = {}
  for (const key of ATTRS) attrs[key] = Math.round(clamp(base + BIAS[position][key] + rng.gauss() * 4, 8, 99))
  const overall = overallOf(attrs, position)
  const growth = age < 28 ? (28 - age) * rng.range(0.4, 1.7) : 0
  const potential = Math.round(clamp(overall + growth, overall, 99))
  const ageFactor = age < 24 ? 1.35 : age < 29 ? 1.15 : age < 32 ? 0.8 : 0.45
  const value = Math.round((Math.pow(overall / 50, 5) * 9000 * ageFactor * (1 + (potential - overall) / 40)) / 500) * 500
  const salary = Math.round((Math.pow(overall / 50, 4) * 700) / 50) * 50

  return {
    id: `${club.id}-p${number}`,
    clubId: club.id,
    number,
    name,
    age,
    nationality,
    position,
    overall,
    potential,
    salary,
    value,
    stamina: rng.int(94, 100),
    morale: rng.int(60, 80),
    attrs,
    ratings: [],
    season: { apps: 0, goals: 0, assists: 0, saves: 0, exclusions: 0 },
  }
}

export function generateRoster(club, seed) {
  const rng = createRng(hashSeed(seed, 'roster', club.id))
  const extra = rng.chance(0.5) ? 'LD' : 'RD'
  const field = ['CF', 'CB', 'LW', 'RW', 'LD', 'RD', 'CF', 'CB', 'LW', 'RW', extra]
  const used = new Set()
  // כמו בכדורמים: כובעים 1 ו-13 לשוערים, 2-12 לשחקני שדה
  return [
    createPlayer(rng, club, 'GK', 1, 0, used),
    ...field.map((pos, i) => createPlayer(rng, club, pos, i + 2, i < 6 ? 0 : 1, used)),
    createPlayer(rng, club, 'GK', 13, 1, used),
  ]
}

// customClub (אופציונלי): { replaceId, name, colors } - מחליף מועדון קיים בליגה הישראלית
export function createCareer({ seed, managerName, clubId, customClub }) {
  const clubs = {}
  for (const club of CLUBS) {
    clubs[club.id] =
      customClub?.replaceId === club.id
        ? { ...club, name: customClub.name, short: customClub.name.slice(0, 12), colors: customClub.colors, custom: true }
        : club
  }
  const players = {}
  for (const club of Object.values(clubs)) for (const p of generateRoster(club, seed)) players[p.id] = p

  const fixtures = LEAGUES.flatMap((l) =>
    createSchedule(l.id, Object.values(clubs).filter((c) => c.leagueId === l.id).map((c) => c.id), seed),
  )
  return {
    version: SAVE_VERSION,
    seed,
    managerName,
    clubId,
    season: '2026/27',
    round: 0,
    clubs,
    players,
    fixtures,
    lineup: autoLineup(Object.values(players).filter((p) => p.clubId === clubId)),
    tactics: { ...DEFAULT_TACTICS },
  }
}

export const squadOf = (career, clubId) => Object.values(career.players).filter((p) => p.clubId === clubId)
export const leagueClubIds = (career, leagueId) =>
  Object.values(career.clubs).filter((c) => c.leagueId === leagueId).map((c) => c.id)
export const userFixture = (career) =>
  career.fixtures.find((f) => f.round === career.round && (f.home === career.clubId || f.away === career.clubId))
