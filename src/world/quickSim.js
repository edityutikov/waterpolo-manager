import { FIELD_SLOTS } from '../data/positions.js'
import { autoLineup, teamStrength } from './lineup.js'
import { clamp, createRng } from './rng.js'

const SCORER_WEIGHT = { CF: 1.25, CB: 0.6, LW: 1, RW: 1, LD: 1.15, RD: 1.15 }

// כויל מול המנוע המלא (ראה tests/calibrate.js)
export const BASE_GOALS = 11
export const GAP_FACTOR = 0.021
export const HOME_BONUS = 1.03

export function expectedGoals(att, def, home) {
  const gap = att.attack - (def.defense * 0.55 + def.keeper * 0.45)
  return clamp(BASE_GOALS * Math.exp(GAP_FACTOR * gap) * (home ? HOME_BONUS : 1 / HOME_BONUS), 2.5, 24)
}

function simSide(rng, squad, lineup, lambda) {
  const quarters = [0, 1, 2, 3].map(() => rng.poisson(lambda / 4))
  const goals = quarters.reduce((s, g) => s + g, 0)
  const field = squad.filter((p) => p.position !== 'GK')
  const starters = new Set(FIELD_SLOTS.map((s) => lineup.starters[s]))
  const players = {}
  for (const p of squad) players[p.id] = { goals: 0, assists: 0, saves: 0, exclusions: 0, played: true }
  const weight = (p) => SCORER_WEIGHT[p.position] * Math.pow(p.attrs.shoot / 50, 2) * (starters.has(p.id) ? 1 : 0.4)
  for (let i = 0; i < goals; i++) {
    const scorer = rng.weighted(field, weight)
    players[scorer.id].goals++
    if (rng.chance(0.6)) players[rng.weighted(field.filter((p) => p !== scorer), (p) => p.attrs.pass).id].assists++
  }
  for (let i = rng.poisson(8); i > 0; i--) {
    const p = rng.weighted(field, (x) => (starters.has(x.id) ? 1 : 0.5))
    players[p.id].exclusions = Math.min(3, players[p.id].exclusions + 1)
  }
  const backupKeeper = squad.find((p) => p.position === 'GK' && p.id !== lineup.starters.GK)
  if (backupKeeper) players[backupKeeper.id].played = false
  return { goals, quarters, players }
}

export function quickSim(homeSquad, awaySquad, seed) {
  const rng = createRng(seed)
  const hl = autoLineup(homeSquad)
  const al = autoLineup(awaySquad)
  const hs = teamStrength(homeSquad, hl)
  const as = teamStrength(awaySquad, al)
  const home = simSide(rng, homeSquad, hl, expectedGoals(hs, as, true))
  const away = simSide(rng, awaySquad, al, expectedGoals(as, hs, false))
  home.players[hl.starters.GK].saves = Math.round(rng.range(0.75, 1.1) * away.goals)
  away.players[al.starters.GK].saves = Math.round(rng.range(0.75, 1.1) * home.goals)
  return {
    home: home.goals,
    away: away.goals,
    quarters: home.quarters.map((g, i) => [g, away.quarters[i]]),
    players: { ...home.players, ...away.players },
  }
}
