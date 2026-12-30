import { BODY_EFFECT, massOf } from '../data/physique.js'
import { positionFit } from '../data/positions.js'
import { PHYSICAL, freshFactor, sharpFactor, tiringFactor } from '../world/condition.js'
import { COUNTER, INTENSITY, MAN_DOWN, PULL } from './rules.js'

// לשוער ששלפו לשדה אין תכונות של שחקן שדה, ולכן הן נגזרות מההוצאה שלו.
// יכולת אפקטיבית כרגע: תכונה × התאמה לעמדה × מורל × מצב מנטלי, ולפי סוג התכונה גם × רעננות או × כושר משחק
export function eff(agent, attr) {
  const p = agent.p
  return (
    (p.attrs[attr] ?? p.attrs.outlet * PULL.field) * positionFit(p.position, agent.slot) * (PHYSICAL.has(attr) ? freshFactor(p.stamina) : sharpFactor(p.sharpness)) * (1 + (p.morale - 65) / 900) * p.mind.form
  )
}

// מהירות שחייה מרבית במטר לשנייה (כ-1.5 עד 2.3). משקל מאט. לשוער אין תכונת שחייה.
const KEEPER_SWIM = 50
export const maxSpeed = ({ p }) =>
  (1 + p.mind.speed) * (1.47 + (p.attrs.speed ?? KEEPER_SWIM) * 0.0072) * (1 - massOf(p) * BODY_EFFECT.speed) * freshFactor(p.stamina)

export function drainAgent(m, agent, speedRatio, dt) {
  const team = m.teams[agent.team]
  const defending = m.possession !== agent.team
  let rate = agent.slot === 'GK' && !team.exposed ? 0.006 : 0.012 + 0.075 * speedRatio * speedRatio
  rate *= INTENSITY[team.tactics.intensity].drain
  rate *= defending ? team.def.drain : team.att.drain
  if (team.pressing) rate *= MAN_DOWN.press.drain
  rate *= 1 + agent.p.mind.drain
  rate *= team.drain // מאמן הכושר והשחייה
  rate *= tiringFactor(agent.p.sharpness)
  if (m.counter?.sprinters.has(agent)) rate *= COUNTER.drain
  rate *= 1.3 - (agent.p.attrs.endurance ?? KEEPER_SWIM) / 230
  rate *= 1 + massOf(agent.p) * BODY_EFFECT.drain
  rate *= 1 + Math.max(0, agent.p.age - 28) * 0.015
  agent.p.stamina = Math.max(0, agent.p.stamina - rate * dt)
}

export function recover(player, amount) {
  player.stamina = Math.min(100, player.stamina + amount)
}

export const BENCH_RECOVERY = 0.055
