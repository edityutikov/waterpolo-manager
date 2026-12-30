import { foulFactor } from '../world/condition.js'
import { clamp } from '../world/rng.js'
import { hyp, isActive, keeperUp, manAdvantage, manDownOf, nearestOpponent, toAttack } from './movement.js'
import { DIST, DRILL, FOULS, FREE_THROW, INTENSITY, MAN_DOWN, MAN_UP, PULL, RULES, SHOOTING, TURNOVERS, drillEdge, zonalEdge } from './rules.js'
import { HAND } from '../data/hands.js'
import { blockEdge, duel, duelGuard, handFactor, isClutch, nerve, passing, quickRelease, saveSkill, shotOverGuard, shotSkill, steady } from './skills.js'
import { eff } from './stamina.js'

const activeSetPlay = (team, type) => team.setPlay?.active && team.setPlay.type === type

// תרגול הסנטר שלנו מול זה של היריבה
const centerEdge = (team, rival, effect) => drillEdge(50 + team.drills.center - rival.drills.center, effect)

// הסיכוי לשער אם השחקן זורק עכשיו מהמקום שלו
export function goalChance(m, a) {
  const team = m.teams[a.team]
  const rival = m.teams[1 - a.team]
  const { u, d } = toAttack(team, a.x, a.y)
  const side = Math.abs(u - 10)
  const dist = hyp(side, d)
  const near = nearestOpponent(m, a)
  const keeper = m.agents.find((o) => o.team !== a.team && o.slot === 'GK')
  let q = clamp(SHOOTING.base - SHOOTING.perMeter * dist, 0.02, 0.62)
  q *= 0.5 + 0.5 * (d / (dist || 1)) // זווית
  q *= 0.5 + 0.5 * clamp((near.dist - 0.95) / 1.9, 0, 1) // לחץ
  if (near.dist < 2.6) q *= Math.exp(shotOverGuard(a, near.agent) * SHOOTING.marking)
  const adv = manAdvantage(m, a.team)
  if (a.slot === 'CF' && near.dist < 2.2 && adv <= 0) {
    q *= 0.72 // גב לשער עם שומר צמוד
    if (rival.tactics.defense.includes('double')) q *= 0.96
  }
  const far = dist > DIST.six
  q *= Math.exp((shotSkill(a, far) - saveSkill(keeper, far, near.dist > 2.2)) * SHOOTING.skill)
  q *= handFactor(a, adv > 0)
  if (isClutch(m)) q *= Math.exp((nerve(m, a) - nerve(m, keeper)) * SHOOTING.nerve)
  if (adv > 0) {
    if (d < 9) q *= activeSetPlay(team, 'powerplay') ? 1.4 : 1.18
    if (keeperUp(m, a.team)) q *= PULL.shot
    q *= MAN_UP[team.tactics.manUp][manDownOf(m, rival.idx)]
    q *= 1 + (team.powerplay - rival.mandown) / 400 // תרגול 6 על 5 מול תרגול 5 על 6
  } else {
    q *= team.edge // הטקטיקה מול ההגנה שלפניה
    if (a.slot === 'LW' || a.slot === 'RW' || quickRelease(a)) q *= team.att.wide
    q *= drillEdge(team.drills.attack, DRILL.attack.shot) * drillEdge(rival.drills.defense, -DRILL.defense.shot)
    if (a.slot === 'CF') q *= centerEdge(team, rival, DRILL.center.shot)
    if (rival.zonalDefense) q *= 1 + zonalEdge(team.zonal) - zonalEdge(rival.zonal)
  }
  q *= 1 + (team.cohesion - 50) / 900 // אימוני טקטיקה
  q *= (1 + a.p.mind.shot) * (1 - keeper.p.mind.guard * 0.4) // שיחות המאמן
  q *= INTENSITY[rival.tactics.intensity].shot
  if (far) {
    q *= rival.def.outside * team.att.farShot
    if (activeSetPlay(team, 'outside')) q *= 1.3
  }
  return clamp(q, 0.02, 0.88)
}

export function passSuccess(m, from, to) {
  const team = m.teams[from.team]
  const opp = m.teams[1 - from.team]
  const dist = hyp(from.x - to.x, from.y - to.y)
  const near = nearestOpponent(m, to)
  let p = TURNOVERS.passBase - dist * TURNOVERS.passDistance + (Math.min(passing(from), 90) - 70) / 3000
  if (near.dist < 1.5) p -= TURNOVERS.passPressure * INTENSITY[opp.tactics.intensity].steal * opp.def.steal
  if (to.slot === 'CF' && manAdvantage(m, from.team) <= 0) {
    p += -TURNOVERS.passToCenter + opp.def.centerPass * TURNOVERS.centerTactic + (duel(to) - duelGuard(near.agent ?? to)) / 900
    if (quickRelease(from)) p += HAND.centerPass
    if (activeSetPlay(team, 'center')) p += 0.05
  }
  let fail = (1 - p) * team.att.risk * steady(from.p) * (1 - from.p.mind.pass)
  if (manAdvantage(m, from.team) <= 0) {
    fail *= drillEdge(team.drills.attack, -DRILL.attack.pass)
    if (to.slot === 'CF') fail *= centerEdge(team, opp, -DRILL.center.pass)
  } else fail *= MAN_DOWN[manDownOf(m, opp.idx)].fail
  return clamp(1 - fail, 0.35, 0.997)
}

// פעולות המגן על מחזיק הכדור. 'stop' = המהלך נעצר, 'free' = עבירה רגילה וזריקה חופשית.
function defenderAction(m, h, near, d, side) {
  const { rng } = m
  const def = near.agent
  const opp = m.teams[def.team]
  const intensity = INTENSITY[opp.tactics.intensity]
  const { att } = m.teams[h.team]
  const inside = d < 4 && side < 3.5
  const adv = manAdvantage(m, h.team)

  let foul = inside ? FOULS.inside : d < 9 ? FOULS.set : FOULS.transition
  foul *= intensity.foul * opp.def.foul
  if (h.slot !== 'CF') foul *= att.drawn
  else if (adv <= 0) foul *= centerEdge(m.teams[h.team], opp, DRILL.center.foul)
  foul *= clamp(1 + (duel(h) - duelGuard(def)) / 130, 0.6, 1.6)
  foul *= clamp(1 - (eff(def, 'composure') - eff(h, 'composure')) / 250, 0.8, 1.2) // משמעת
  foul *= steady(def.p) * (1 - def.p.mind.foul)
  foul *= foulFactor(def.p.stamina) // מגן מותש מושך ומחזיק
  if (activeSetPlay(m.teams[h.team], 'center')) foul *= 1.25
  if (adv > 0) foul *= adv > 1 ? 0 : 0.3
  if (rng.chance(foul)) {
    if (inside && rng.chance(0.11)) m.callPenalty(def, h)
    else m.callExclusion(def, h)
    return 'stop'
  }

  let steal = inside ? TURNOVERS.stealInside : d < 9 ? TURNOVERS.stealSet : TURNOVERS.stealTransition
  steal *= intensity.steal * opp.def.steal * att.risk
  if (adv <= 0) steal *= drillEdge(opp.drills.defense, DRILL.defense.steal)
  else steal *= MAN_DOWN[manDownOf(m, opp.idx)].steal
  steal *= clamp(1 + (eff(def, 'marking') - (inside ? duel(h) : passing(h))) / 130, 0.6, 1.5)
  steal *= steady(h.p) * (1 + def.p.mind.guard)
  if (rng.chance(steal)) {
    m.stealFrom(def, h)
    return 'stop'
  }
  // עבירה רגילה: זריקה חופשית, הכדור מוגן לרגע
  if (rng.chance(0.1 * intensity.foul)) {
    m.ball.protectedUntil = m.time + 1.6
    m.addFx('foul', def.x, def.y) // לסימון של השופט. בלי צליל ובלי אפקט מים
    return 'free'
  }
  return null
}

function shootThreshold(m, h, dist) {
  const sc = Math.min(m.shotClock, m.clock)
  const { att } = m.teams[h.team]
  let t = sc > RULES.SHOT_CLOCK_SECOND ? 0.44 : sc > 12 ? 0.33 : sc > 6 ? 0.21 : sc > 2.6 ? 0.13 : 0
  if (sc > 12) t += att.patience
  if (dist > DIST.six) t /= att.outside
  if (manAdvantage(m, h.team) > 0 && sc > 6) t += 0.07 // ביתרון מספרי מחפשים את הזריקה הנכונה
  return t
}

function bestPass(m, h) {
  const team = m.teams[h.team]
  const here = toAttack(team, h.x, h.y)
  const blur = 0.17 * clamp(1.3 - passing(h) / 220, 0.75, 1.25) // ראיית משחק: פחות טעויות בבחירת המסירה
  const seven = keeperUp(m, h.team)
  let best = null
  for (const a of m.agents) {
    if (a.team !== h.team || a === h || (a.slot === 'GK' && !seven) || !isActive(a)) continue
    const at = toAttack(team, a.x, a.y)
    const gap = hyp(a.x - h.x, a.y - h.y)
    if (gap > 14 || gap < 1.6) continue
    const p = passSuccess(m, h, a)
    let v = goalChance(m, a) + m.rng.next() * blur
    if (a.slot === 'CF' && at.d < 4.5) v += team.att.center + (activeSetPlay(team, 'center') ? 0.2 : 0)
    if (here.d > 10) v += clamp((here.d - at.d) * 0.02, -0.2, 0.2) * (h.slot === 'GK' ? 0.4 + passing(h) / 100 : 1) // הוצאת מתפרצת
    if (a === m.lastPasser) v -= 0.05
    v *= p * p
    if (!best || v > best.v) best = { a, v, p }
  }
  return best
}

export function decide(m, h) {
  const { rng, ball } = m
  const team = m.teams[h.team]
  ball.decisionT = (0.9 + rng.next() * 0.9) * (quickRelease(h) ? HAND.release : 1) * team.att.tempo

  if (h.slot === 'GK' && !keeperUp(m, h.team)) {
    const outlet = bestPass(m, h)
    if (outlet) m.startPass(h, outlet.a, clamp(Math.max(outlet.p, 0.985) + (passing(h) - 60) / 4000, 0.96, 0.998))
    return
  }

  const { u, d } = toAttack(team, h.x, h.y)
  const side = Math.abs(u - 10)
  const dist = hyp(side, d)
  const near = nearestOpponent(m, h)
  if (near.agent && near.dist < 1.6 && m.time > ball.protectedUntil) {
    const call = defenderAction(m, h, near, d, side)
    if (call === 'stop') return
    if (call === 'free') {
      // מחוץ ל-6 מ' מותר לזרוק ישר. בתוך 6 מ' חייבים קודם למסור.
      if (d < DIST.six) ball.mustPass = true
      else if (dist < FREE_THROW.range && rng.chance(FREE_THROW.shoot)) {
        m.say('direct', { player: h.p, team: h.team })
        return m.startShot(h, goalChance(m, h), { direct: true })
      }
    }
  }

  const q = goalChance(m, h)
  const lastChance = Math.min(m.shotClock, m.clock) < 2.4
  const threshold = shootThreshold(m, h, dist) + rng.range(-0.05, 0.05)
  if (!ball.mustPass && ((d < 11 && q > threshold) || (lastChance && d < 17))) {
    m.startShot(h, q)
    return
  }
  const pass = bestPass(m, h)
  if (!pass) return
  const eager = d > 10 ? 0.4 : h.slot === 'CF' ? 0.45 : 0.72
  if (ball.mustPass || pass.v > q * 1.2 || rng.chance(eager)) m.startPass(h, pass.a, pass.p)
}

// תוצאת הזריקה נקבעת ברגע השחרור, והכדור טס לנקודה המתאימה
export function shotOutcome(m, shooter, q, { isPenalty = false, lob = false } = {}) {
  const { rng } = m
  if (rng.chance(q)) return 'goal'
  if (isPenalty) return rng.weighted(['save', 'post', 'miss'], (o) => ({ save: 6, post: 2, miss: 2 })[o])
  const near = nearestOpponent(m, shooter)
  let block = near.dist < 1.8 ? 0.2 : 0.07
  if (near.agent) block *= clamp(Math.exp(blockEdge(near.agent, shooter) * SHOOTING.block), 0.4, 2.2) * (1 + near.agent.p.mind.guard)
  const rival = m.teams[1 - shooter.team]
  if (manAdvantage(m, shooter.team) > 0) block *= (1 + (rival.mandown - 50) / 100) * MAN_DOWN[manDownOf(m, rival.idx)].block // תרגול 5 על 6
  else block *= drillEdge(rival.drills.defense, DRILL.defense.block)
  if (quickRelease(shooter)) block *= HAND.block
  if (lob) block = 0
  return rng.weighted(['save', 'rebound', 'corner', 'miss', 'post', 'block'], (o) =>
    ({ save: 0.38, rebound: 0.1, corner: 0.09, miss: 0.23, post: 0.07, block })[o],
  )
}

export const isFouledOut = (player) => player.fouls >= RULES.MAX_FOULS
