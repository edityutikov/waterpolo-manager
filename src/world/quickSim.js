import { SLOTS, FIELD_SLOTS } from '../data/positions.js'
import { pickBaseTactics } from '../engine/coachAI.js'
import { PAIR_SHARE, shootoutDecided } from '../engine/rules.js'
import { autoLineup, matchSquad, teamStrength } from './lineup.js'
import { clamp, createRng } from './rng.js'

const SCORER_WEIGHT = { CF: 1.25, CB: 0.6, LW: 1, RW: 1, LD: 1.15, RD: 1.15 }

// כויל מול המנוע המלא (ראה tests/calibrate.js)
export const BASE_GOALS = 11
export const GAP_FACTOR = 0.03
export const HOME_BONUS = 1.03

// כמה טקטיקה מקלה או מקשה מול ההגנה שלפניה. במנוע המלא זה קורה במים, וכאן זה תיקון קטן לצפי השערים.
const EDGES = {
  center: { zone: 0.96, double: 0.95, wings: 0.97 },
  outside: { press: 0.97, zone: 1.05, spot: 1.03 },
  counter: { press: 1.05, retreat: 0.95 },
  drive: { press: 1.06, zone: 0.97 },
  wide: { press: 0.97, zone: 1.04, double: 1.05, wings: 1.04 },
  patient: { press: 0.98 },
}
const EDGE_LIMIT = 0.06
export function tacticEdge(attack, defense) {
  let sum = 1
  for (const a of attack) for (const d of defense) sum += ((EDGES[a]?.[d] ?? 1) - 1) * (attack.length > 1 ? PAIR_SHARE : 1)
  return clamp(sum, 1 - EDGE_LIMIT, 1 + EDGE_LIMIT)
}

export function expectedGoals(att, def, homeFactor = 1) {
  const gap = att.attack - (def.defense * 0.48 + def.keeper * 0.52)
  return clamp(BASE_GOALS * Math.exp(GAP_FACTOR * gap) * homeFactor, 2.5, 24)
}

// ניסיון הפותחים והמנהיגות של הקפטן, יחסית ליריבה. מה שאחת מרוויחה השנייה מפסידה, ולכן ממוצע השערים לא זז.
const MIND = { experience: 0.001, captain: 0.012, shootout: 0.001 }
function mindOf(squad, lineup, captainId) {
  const starters = squad.filter((p) => SLOTS.some((s) => lineup.starters[s] === p.id))
  const captain = starters.find((p) => p.id === captainId)
  return {
    experience: starters.reduce((s, p) => s + p.experience, 0) / starters.length,
    lead: captain ? captain.leadership / 99 : 0,
  }
}

function simSide(rng, squad, lineup, lambda, rotate) {
  const quarters = [0, 1, 2, 3].map(() => rng.poisson(lambda / 4))
  const goals = quarters.reduce((s, g) => s + g, 0)
  const field = squad.filter((p) => p.position !== 'GK')
  const starters = new Set(FIELD_SLOTS.map((s) => lineup.starters[s]))
  const seconds = rotate ? ROTATION : SECONDS
  const players = {}
  for (const p of squad) players[p.id] = { goals: 0, assists: 0, saves: 0, exclusions: 0, played: true, seconds: p.position === 'GK' ? seconds.keeper : starters.has(p.id) ? seconds.starter : seconds.bench }
  const weight = (p) => SCORER_WEIGHT[p.position] * Math.pow((p.attrs.power + p.attrs.technique) / 100, 2) * (starters.has(p.id) ? 1 : rotate ? 0.85 : 0.4)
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
  if (backupKeeper) Object.assign(players[backupKeeper.id], rotate ? { seconds: ROTATION.backup } : { played: false, seconds: 0 })
  else if (rotate) players[lineup.starters.GK].seconds = SECONDS.keeper
  return { goals, quarters, players }
}

function simShootout(rng, home, away, calm) {
  const shots = [[], []]
  const goals = [0, 0]
  const chance = (att, def) => clamp(0.74 + (att.attack - def.keeper) * 0.006, 0.5, 0.92)
  const p = [chance(home, away) + calm, chance(away, home) - calm]
  for (let turn = rng.int(0, 1); !shootoutDecided(shots, goals); turn = 1 - turn) {
    const scored = rng.chance(p[turn])
    shots[turn].push(scored)
    if (scored) goals[turn]++
  }
  return goals
}

// דקות משוערות: שוער פותח משחק שלם, ושחקני השדה מתחלפים
const SECONDS = { keeper: 32 * 60, starter: 22 * 60, bench: 8.5 * 60 }
// משחק הכנה: הספסל והשוער השני משחקים כמעט כמו הפותחים
const ROTATION = { keeper: 18 * 60, backup: 14 * 60, starter: 16 * 60, bench: 13.7 * 60 }

// knockout: תיקו מוכרע בפנדלים. neutral: בלי יתרון ביתיות. rotate: משחק הכנה, עם חלוקת דקות רחבה.
// lineups, tactics: [בית, חוץ], ומה שחסר נבחר לבד. captains: מזהי הקפטנים, ומי שאין לו קפטן פשוט לא מקבל בונוס.
export function quickSim(homePlayers, awayPlayers, seed, { knockout = false, neutral = false, rotate = false, lineups = [], tactics = [], captains = [] } = {}) {
  const rng = createRng(seed)
  const hl = lineups[0] ?? autoLineup(homePlayers)
  const al = lineups[1] ?? autoLineup(awayPlayers)
  const homeSquad = matchSquad(homePlayers, hl)
  const awaySquad = matchSquad(awayPlayers, al)
  const hs = teamStrength(homeSquad, hl)
  const as = teamStrength(awaySquad, al)
  const [hm, am] = [mindOf(homeSquad, hl, captains[0]), mindOf(awaySquad, al, captains[1])]
  const older = clamp(hm.experience - am.experience, -40, 40)
  const mind = Math.exp(older * MIND.experience + (hm.lead - am.lead) * MIND.captain)
  const bonus = (neutral ? 1 : HOME_BONUS) * mind
  const plans = createRng(seed ^ 0x1234)
  const [ht, at] = [homeSquad, awaySquad].map((squad, i) => tactics[i] ?? pickBaseTactics(squad, plans))
  const home = simSide(rng, homeSquad, hl, expectedGoals(hs, as, bonus) * tacticEdge(ht.attack, at.defense), rotate)
  const away = simSide(rng, awaySquad, al, expectedGoals(as, hs, 1 / bonus) * tacticEdge(at.attack, ht.defense), rotate)
  home.players[hl.starters.GK].saves = Math.round(rng.range(0.75, 1.1) * away.goals)
  away.players[al.starters.GK].saves = Math.round(rng.range(0.75, 1.1) * home.goals)
  return {
    home: home.goals,
    away: away.goals,
    quarters: home.quarters.map((g, i) => [g, away.quarters[i]]),
    shootout: knockout && home.goals === away.goals ? simShootout(rng, hs, as, older * MIND.shootout) : null,
    players: { ...home.players, ...away.players },
  }
}
