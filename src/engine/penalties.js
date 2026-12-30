import { clamp } from '../world/rng.js'
import { SHOOTOUT_ROUNDS } from './rules.js'
import { penaltySave, penaltyShot } from './skills.js'

// מי זורק פנדל ומי עומד בשער. העמדה במים לא משנה כאן: כל שחקן נמדד בעמדה הטבעית שלו.
const natural = (p) => ({ p, slot: p.position })
export const shotLevel = (p) => penaltyShot(natural(p))
export const saveLevel = (p) => penaltySave(natural(p))

export const penaltyChance = (shooter, keeper, lead = 0) =>
  clamp(0.76 + (shotLevel(shooter) - saveLevel(keeper)) / 260 + shooter.mind.shot * 0.5 + lead * 0.01, 0.5, 0.92)

const byLevel = (level) => (a, b) => level(b) - level(a) || (a.id < b.id ? -1 : 1)
const isOut = (p) => p.hurt || p.fouls >= 3

// שחקני השדה שבמים עכשיו, מהזורק הטוב ביותר
export const penaltyTakers = (m, teamIdx) =>
  m.agents.filter((a) => a.team === teamIdx && a.state === 'play' && a.slot !== 'GK').map((a) => a.p).sort(byLevel(shotLevel))

// ---------- דו-קרב ----------

// כל שחקני השדה שבטופס, גם מהספסל, בלי פצועים ובלי מי שסיים ב-3 עבירות
export const shootoutPool = (team) => team.roster.filter((p) => p.position !== 'GK' && !isOut(p)).sort(byLevel(shotLevel))
export const shootoutKeepers = (team) => team.roster.filter((p) => p.position === 'GK' && !isOut(p)).sort(byLevel(saveLevel))
export const orderSize = (team) => Math.min(SHOOTOUT_ROUNDS, shootoutPool(team).length)

export const bestOrder = (team) => ({ order: shootoutPool(team).slice(0, SHOOTOUT_ROUNDS).map((p) => p.id), keeper: shootoutKeepers(team)[0]?.id ?? null })

// הבחירה של המאמן, או ההמלצה אם היא חסרה או לא חוקית
export function legalOrder(team, choice) {
  const best = bestOrder(team)
  const pool = new Set(shootoutPool(team).map((p) => p.id))
  const { order, keeper } = choice ?? {}
  const fine = Array.isArray(order) && order.length === orderSize(team) && new Set(order).size === order.length && order.every((id) => pool.has(id))
  return { order: fine ? order : best.order, keeper: shootoutKeepers(team).some((p) => p.id === keeper) ? keeper : best.keeper }
}

// הזורקים והשוער שנבחרו נכנסים למים לפני הזריקה הראשונה
export function enterShooters(m, team, { order, keeper }) {
  const find = (id) => team.roster.find((p) => p.id === id)
  const chosen = new Set(order)
  for (const a of m.agents) if (a.team === team.idx) Object.assign(a, { state: 'play', timer: 0, subIn: null })
  const goalie = m.agents.find((a) => a.team === team.idx && a.slot === 'GK')
  if (keeper) goalie.p = find(keeper)
  const field = m.agents.filter((a) => a.team === team.idx && a !== goalie)
  const missing = order.filter((id) => !field.some((a) => a.p.id === id))
  // קודם מפנים את מי שלא יכול להישאר, ואחר כך את מי שלא נבחר
  const spots = field.filter((a) => !chosen.has(a.p.id)).sort((a, b) => isOut(b.p) - isOut(a.p))
  for (const id of missing) {
    const spot = spots.shift()
    if (spot) spot.p = find(id)
  }
  // מי שסיים את המשחק ואין מי שיחליף אותו יוצא מהמים
  m.agents = m.agents.filter((a) => a.team !== team.idx || !isOut(a.p) || a === goalie)
}
