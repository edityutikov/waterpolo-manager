import { BODY_EFFECT, massOf } from '../data/physique.js'
import { positionFit } from '../data/positions.js'
import { ATTACK, COUNTER, DEFENSE, INTENSITY } from './rules.js'

// מעל 65 אין פגיעה ביכולת; ב-0 נשארים 68%
export const fatigueFactor = (stamina) => 0.68 + 0.32 * Math.min(1, stamina / 65)

// יכולת אפקטיבית כרגע: תכונה × התאמה לעמדה × עייפות × מורל
export function eff(agent, attr) {
  const p = agent.p
  return (
    p.attrs[attr] * positionFit(p.position, agent.slot) * fatigueFactor(p.stamina) * (1 + (p.morale - 65) / 900)
  )
}

// מהירות שחייה מרבית במטר לשנייה (כ-1.5 עד 2.3). משקל מאט. לשוער אין תכונת שחייה.
const KEEPER_SWIM = 50
export const maxSpeed = ({ p }) =>
  (1.47 + (p.attrs.speed ?? KEEPER_SWIM) * 0.0072) * (1 - massOf(p) * BODY_EFFECT.speed) * fatigueFactor(p.stamina)

export function drainAgent(m, agent, speedRatio, dt) {
  const team = m.teams[agent.team]
  const defending = m.possession !== agent.team
  let rate = agent.slot === 'GK' ? 0.006 : 0.012 + 0.075 * speedRatio * speedRatio
  rate *= INTENSITY[team.tactics.intensity].drain
  rate *= defending ? DEFENSE[team.tactics.defense].drain : ATTACK[team.tactics.attack].drain
  rate *= team.drain // מאמן הכושר והשחייה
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
