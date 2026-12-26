import { clamp } from '../world/rng.js'
import { hyp, isActive, manAdvantage, nearestOpponent, toAttack } from './movement.js'
import { ATTACK, DEFENSE, FOULS, INTENSITY, RULES, SHOOTING, TURNOVERS } from './rules.js'
import { eff } from './stamina.js'

const activeSetPlay = (team, type) => team.setPlay?.active && team.setPlay.type === type

// הסיכוי לשער אם השחקן זורק עכשיו מהמקום שלו
export function goalChance(m, a) {
  const team = m.teams[a.team]
  const { u, d } = toAttack(team, a.x, a.y)
  const side = Math.abs(u - 10)
  const dist = hyp(side, d)
  const near = nearestOpponent(m, a)
  const keeper = m.agents.find((o) => o.team !== a.team && o.slot === 'GK')
  let q = clamp(SHOOTING.base - SHOOTING.perMeter * dist, 0.02, 0.62)
  q *= 0.5 + 0.5 * (d / (dist || 1)) // זווית
  q *= 0.5 + 0.5 * clamp((near.dist - 0.95) / 1.9, 0, 1) // לחץ
  if (near.dist < 2.6) q *= Math.exp((eff(a, 'str') * 0.5 + eff(a, 'swim') * 0.5 - eff(near.agent, 'def')) * SHOOTING.marking)
  if (a.slot === 'CF' && near.dist < 2.2 && manAdvantage(m, a.team) <= 0) {
    q *= 0.72 // גב לשער עם שומר צמוד
    if (m.teams[1 - a.team].tactics.defense === 'double') q *= 0.96
  }
  q *= Math.exp((eff(a, 'shoot') - eff(keeper, 'def')) * SHOOTING.skill)
  if (manAdvantage(m, a.team) > 0 && d < 9) q *= activeSetPlay(team, 'powerplay') ? 1.4 : 1.18
  if (manAdvantage(m, a.team) > 0) q *= 1 + (team.powerplay - 50) / 400 // אימוני 6 על 5
  q *= 1 + (team.cohesion - 50) / 900 // אימוני טקטיקה
  q *= INTENSITY[m.teams[1 - a.team].tactics.intensity].shot
  if (dist > 5) {
    q *= DEFENSE[m.teams[1 - a.team].tactics.defense].outside
    if (team.tactics.attack === 'outside') q *= 1.3
    if (activeSetPlay(team, 'outside')) q *= 1.3
  }
  return clamp(q, 0.02, 0.88)
}

function passSuccess(m, from, to) {
  const team = m.teams[from.team]
  const opp = m.teams[1 - from.team]
  const dist = hyp(from.x - to.x, from.y - to.y)
  const near = nearestOpponent(m, to)
  let p = TURNOVERS.passBase - dist * TURNOVERS.passDistance + (Math.min(eff(from, 'pass'), 70) - 70) / 3000
  if (near.dist < 1.5) p -= TURNOVERS.passPressure * INTENSITY[opp.tactics.intensity].steal * DEFENSE[opp.tactics.defense].steal
  if (to.slot === 'CF' && manAdvantage(m, from.team) <= 0) {
    p += -TURNOVERS.passToCenter + DEFENSE[opp.tactics.defense].centerPass * TURNOVERS.centerTactic + (eff(to, 'str') - eff(near.agent ?? to, 'def')) / 900
    if (activeSetPlay(team, 'center')) p += 0.05
  }
  return clamp(p, 0.35, 0.997)
}

// פעולות המגן על מחזיק הכדור. מחזיר true אם המהלך נעצר.
function defenderAction(m, h, near, d, side) {
  const { rng } = m
  const def = near.agent
  const opp = m.teams[def.team]
  const intensity = INTENSITY[opp.tactics.intensity]
  const tactic = DEFENSE[opp.tactics.defense]
  const inside = d < 4 && side < 3.5
  const adv = manAdvantage(m, h.team)

  let foul = inside ? FOULS.inside : d < 9 ? FOULS.set : FOULS.transition
  foul *= intensity.foul * tactic.foul
  foul *= clamp(1 + (eff(h, 'str') - eff(def, 'def')) / 130, 0.6, 1.6)
  foul *= 1 + Math.max(0, 50 - def.p.stamina) / 90 // מגן עייף מושך ומחזיק
  if (activeSetPlay(m.teams[h.team], 'center')) foul *= 1.25
  if (adv > 0) foul *= adv > 1 ? 0 : 0.3
  if (rng.chance(foul)) {
    if (inside && rng.chance(0.11)) m.callPenalty(def, h)
    else m.callExclusion(def, h)
    return true
  }

  let steal = inside ? TURNOVERS.stealInside : d < 9 ? TURNOVERS.stealSet : TURNOVERS.stealTransition
  steal *= intensity.steal * tactic.steal
  steal *= clamp(1 + (eff(def, 'def') - eff(h, inside ? 'str' : 'pass')) / 130, 0.6, 1.5)
  if (rng.chance(steal)) {
    def.p.stats.steals++
    m.say('steal', { player: def.p, other: h.p, team: def.team })
    m.addFx('splash', def.x, def.y, 0.5)
    m.gain(def)
    return true
  }
  // עבירה רגילה: זריקה חופשית, הכדור מוגן לרגע
  if (rng.chance(0.1 * intensity.foul)) {
    m.ball.protectedUntil = m.time + 1.6
    m.addFx('foul', def.x, def.y) // לסימון של השופט. בלי צליל ובלי אפקט מים
  }
  return false
}

function shootThreshold(m, h, dist) {
  const sc = Math.min(m.shotClock, m.clock)
  const tactic = ATTACK[m.teams[h.team].tactics.attack]
  let t = sc > RULES.SHOT_CLOCK_SECOND ? 0.44 : sc > 12 ? 0.33 : sc > 6 ? 0.21 : sc > 2.6 ? 0.13 : 0
  if (dist > 5) t /= tactic.outside
  if (manAdvantage(m, h.team) > 0 && sc > 6) t += 0.07 // ביתרון מספרי מחפשים את הזריקה הנכונה
  return t
}

function bestPass(m, h) {
  const team = m.teams[h.team]
  const tactic = ATTACK[team.tactics.attack]
  const here = toAttack(team, h.x, h.y)
  let best = null
  for (const a of m.agents) {
    if (a.team !== h.team || a === h || a.slot === 'GK' || !isActive(a)) continue
    const at = toAttack(team, a.x, a.y)
    const gap = hyp(a.x - h.x, a.y - h.y)
    if (gap > 14 || gap < 1.6) continue
    const p = passSuccess(m, h, a)
    let v = goalChance(m, a) + m.rng.next() * 0.17
    if (a.slot === 'CF' && at.d < 4.5) v += tactic.center + (activeSetPlay(team, 'center') ? 0.2 : 0)
    if (here.d > 10) v += clamp((here.d - at.d) * 0.02, -0.2, 0.2)
    if (a === m.lastPasser) v -= 0.05
    v *= p * p
    if (!best || v > best.v) best = { a, v, p }
  }
  return best
}

export function decide(m, h) {
  const { rng, ball } = m
  const team = m.teams[h.team]
  ball.decisionT = 0.9 + rng.next() * 0.9

  if (h.slot === 'GK') {
    const outlet = bestPass(m, h)
    if (outlet) m.startPass(h, outlet.a, Math.max(outlet.p, 0.985))
    return
  }

  const { u, d } = toAttack(team, h.x, h.y)
  const side = Math.abs(u - 10)
  const dist = hyp(side, d)
  const near = nearestOpponent(m, h)
  if (near.agent && near.dist < 1.6 && m.time > ball.protectedUntil && defenderAction(m, h, near, d, side)) return

  const q = goalChance(m, h)
  const lastChance = Math.min(m.shotClock, m.clock) < 2.4
  const threshold = shootThreshold(m, h, dist) + rng.range(-0.05, 0.05)
  if ((d < 11 && q > threshold) || (lastChance && d < 17)) {
    m.startShot(h, q)
    return
  }
  const pass = bestPass(m, h)
  if (!pass) return
  const eager = d > 10 ? 0.4 : h.slot === 'CF' ? 0.45 : 0.72
  if (pass.v > q * 1.2 || rng.chance(eager)) m.startPass(h, pass.a, pass.p)
}

// תוצאת הזריקה נקבעת ברגע השחרור, והכדור טס לנקודה המתאימה
export function shotOutcome(m, shooter, q, isPenalty) {
  const { rng } = m
  if (rng.chance(q)) return 'goal'
  if (isPenalty) return rng.weighted(['save', 'post', 'miss'], (o) => ({ save: 6, post: 2, miss: 2 })[o])
  const near = nearestOpponent(m, shooter)
  const block = near.dist < 1.8 ? 0.2 : 0.07
  return rng.weighted(['save', 'rebound', 'corner', 'miss', 'post', 'block'], (o) =>
    ({ save: 0.38, rebound: 0.1, corner: 0.09, miss: 0.23, post: 0.07, block })[o],
  )
}

export const isFouledOut = (player) => player.fouls >= RULES.MAX_FOULS
