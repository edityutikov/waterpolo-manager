import { FIELD_SLOTS } from '../data/positions.js'
import { shootoutDecided } from '../engine/rules.js'
import { autoLineup, matchSquad, teamStrength } from './lineup.js'
import { clamp, createRng } from './rng.js'

const SCORER_WEIGHT = { CF: 1.25, CB: 0.6, LW: 1, RW: 1, LD: 1.15, RD: 1.15 }

// כויל מול המנוע המלא (ראה tests/calibrate.js)
export const BASE_GOALS = 11.5
export const GAP_FACTOR = 0.031
export const HOME_BONUS = 1.03

export function expectedGoals(att, def, homeFactor = 1) {
  const gap = att.attack - (def.defense * 0.48 + def.keeper * 0.52)
  return clamp(BASE_GOALS * Math.exp(GAP_FACTOR * gap) * homeFactor, 2.5, 24)
}

function simSide(rng, squad, lineup, lambda) {
  const quarters = [0, 1, 2, 3].map(() => rng.poisson(lambda / 4))
  const goals = quarters.reduce((s, g) => s + g, 0)
  const field = squad.filter((p) => p.position !== 'GK')
  const starters = new Set(FIELD_SLOTS.map((s) => lineup.starters[s]))
  const players = {}
  for (const p of squad) players[p.id] = { goals: 0, assists: 0, saves: 0, exclusions: 0, played: true }
  const weight = (p) => SCORER_WEIGHT[p.position] * Math.pow((p.attrs.power + p.attrs.technique) / 100, 2) * (starters.has(p.id) ? 1 : 0.4)
  for (let i = 0; i < goals; i++) {
    const scorer = rng.weighted(field, weight)
    players[scorer.id].goals++
    if (rng.chance(0.6)) players[rng.weighted(field.filter((p) => p !== scorer), (p) => p.attrs.passing).id].assists++
  }
  for (let i = rng.poisson(8); i > 0; i--) {
    const p = rng.weighted(field, (x) => (starters.has(x.id) ? 1 : 0.5))
    players[p.id].exclusions = Math.min(3, players[p.id].exclusions + 1)
  }
  const backupKeeper = squad.find((p) => p.position === 'GK' && p.id !== lineup.starters.GK)
  if (backupKeeper) players[backupKeeper.id].played = false
  return { goals, quarters, players }
}

function simShootout(rng, home, away) {
  const shots = [[], []]
  const goals = [0, 0]
  const chance = (att, def) => clamp(0.74 + (att.attack - def.keeper) * 0.006, 0.5, 0.92)
  const p = [chance(home, away), chance(away, home)]
  for (let turn = rng.int(0, 1); !shootoutDecided(shots, goals); turn = 1 - turn) {
    const scored = rng.chance(p[turn])
    shots[turn].push(scored)
    if (scored) goals[turn]++
  }
  return goals
}

// knockout: תיקו מוכרע בפנדלים. neutral: בלי יתרון ביתיות.
export function quickSim(homePlayers, awayPlayers, seed, { knockout = false, neutral = false } = {}) {
  const rng = createRng(seed)
  const hl = autoLineup(homePlayers)
  const al = autoLineup(awayPlayers)
  const homeSquad = matchSquad(homePlayers, hl)
  const awaySquad = matchSquad(awayPlayers, al)
  const hs = teamStrength(homeSquad, hl)
  const as = teamStrength(awaySquad, al)
  const bonus = neutral ? 1 : HOME_BONUS
  const home = simSide(rng, homeSquad, hl, expectedGoals(hs, as, bonus))
  const away = simSide(rng, awaySquad, al, expectedGoals(as, hs, 1 / bonus))
  home.players[hl.starters.GK].saves = Math.round(rng.range(0.75, 1.1) * away.goals)
  away.players[al.starters.GK].saves = Math.round(rng.range(0.75, 1.1) * home.goals)
  return {
    home: home.goals,
    away: away.goals,
    quarters: home.quarters.map((g, i) => [g, away.quarters[i]]),
    shootout: knockout && home.goals === away.goals ? simShootout(rng, hs, as) : null,
    players: { ...home.players, ...away.players },
  }
}
