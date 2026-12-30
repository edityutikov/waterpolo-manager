import { clamp } from '../world/rng.js'
import { hyp, isActive, nearestOpponent, toAttack, toWorld } from './movement.js'
import { COUNTER, DIST, EMPTY, INTENSITY, SHOOTING } from './rules.js'
import { handFactor, passing, saveSkill, shotSkill, steady } from './skills.js'
import { maxSpeed } from './stamina.js'

/**
 * מתפרצות. m.counter מתאר מתפרצת פעילה:
 * team, runners (רצים קדימה), back (מגנים שנשארו מאחור), caught (מגן -> הרגע שבו יסתובב),
 * type: null עד חצי המגרש, ואז '1v0' | '2v1' | '3v2' לפי המיקומים בפועל.
 */
const RUNNER_LANES = { 1: [10], 2: [7, 13], 3: [5, 10, 15] }
const TYPE_BY_GUARDS = ['1v0', '2v1', '3v2']

const mean = (list) => list.reduce((s, x) => s + x, 0) / (list.length || 1)
const field = (m, teamIdx) => m.agents.filter((a) => a.team === teamIdx && a.slot !== 'GK' && isActive(a))
const spot = (m, teamIdx, a) => toAttack(m.teams[teamIdx], a.x, a.y)

// הרצים: מי שכבר מקדימה, ומי שמהיר ורענן
function pickRunners(m, teamIdx, except) {
  const score = (a) => spot(m, teamIdx, a).d - maxSpeed(a) * 6
  return field(m, teamIdx).filter((a) => a !== except).sort((a, b) => score(a) - score(b))
}

// הסיכוי שחילוף ההחזקה הזה ייפתח כמתפרצת
export function counterOdds(m, winner, cause) {
  const team = m.teams[winner.team]
  const rival = m.teams[1 - winner.team]
  const runners = pickRunners(m, team.idx, winner).slice(0, 3)
  const edge = mean(runners.map(maxSpeed)) / mean(field(m, rival.idx).map(maxSpeed)) - 1
  const p =
    COUNTER.open[cause] * Math.exp(edge * COUNTER.speed) * Math.exp((passing(winner) - 65) * COUNTER.pass) *
    team.att.counter * rival.att.exposed * rival.def.counter * (rival.exposed ? EMPTY.counter : 1)
  return clamp(p, 0, 0.85)
}

// נקרא ברגע חילוף ההחזקה. size: מספר הרצים (לבדיקות).
export function openCounter(m, winner, cause, size = 0) {
  if (!size) {
    if (m.clock < COUNTER.minClock || spot(m, winner.team, winner).d < COUNTER.half) return
    if (!m.rng.chance(counterOdds(m, winner, cause))) return
  }
  const n = size || m.rng.weighted([1, 2, 3], (k) => COUNTER.mix[k - 1])
  const runners = pickRunners(m, winner.team, winner).slice(0, n)
  if (runners.length < n) return
  const rival = m.teams[1 - winner.team]
  const defenders = field(m, rival.idx).sort((a, b) => spot(m, winner.team, a).d - spot(m, winner.team, b).d)
  const back = defenders.slice(0, n - 1)
  const caught = new Map(
    defenders.slice(n - 1).map((a) => [a, m.time + m.rng.range(...COUNTER.react) * rival.def.react]),
  )
  m.counter = { team: winner.team, thrower: winner, runners, back, caught, type: null, start: m.time, passes: 0, sprinters: new Set(runners) }
}

const goalSideCount = (m, c, d) => field(m, 1 - c.team).filter((a) => spot(m, c.team, a).d < d).length

function track(m, c) {
  c.runners = c.runners.filter(isActive)
  c.back = c.back.filter(isActive)
  if (c.runners.length === 0 || m.time - c.start > 18) return (m.counter = null)
  const depths = c.runners.map((a) => spot(m, c.team, a).d)
  if (!c.type) {
    if (Math.min(...depths) > COUNTER.half) return
    // חצי המגרש: היתרון נקבע לפי מי שבאמת הגיע
    const guards = goalSideCount(m, c, mean(depths))
    if (guards >= c.runners.length) return (m.counter = null)
    c.type = TYPE_BY_GUARDS[guards]
    c.runners = c.runners.map((a, i) => [a, depths[i]]).sort((a, b) => a[1] - b[1]).slice(0, guards + 1).map(([a]) => a)
    c.sprinters = new Set(c.runners)
    m.teams[c.team].stats.counters++
    m.say(`counter${c.type}`, { player: c.runners[0].p, other: c.runners[1]?.p, team: c.team })
    return
  }
  // ההגנה חזרה בזמן: ממשיכים חלק ל-6 על 6
  const front = m.ball.holder && c.runners.includes(m.ball.holder) ? spot(m, c.team, m.ball.holder).d : Math.min(...depths)
  if (front > DIST.six && goalSideCount(m, c, front) >= c.runners.length) {
    m.say('counterStopped', { team: 1 - c.team })
    m.counter = null
  }
}

function aim(a, pos, pace) {
  a.tx = pos.x
  a.ty = pos.y
  a.pace = pace
}

// נקרא אחרי updateTargets ומחליף את היעדים של מי שמשתתף במתפרצת
export function counterTargets(m) {
  if (!m.counter) return
  if (m.phase !== 'live' || m.possession !== m.counter.team) {
    m.counter = null
    return
  }
  track(m, m.counter)
  const c = m.counter
  if (!c) return
  const team = m.teams[c.team]
  const { holder } = m.ball

  const lanes = RUNNER_LANES[c.runners.length]
  const ordered = [...c.runners].sort((a, b) => spot(m, c.team, a).u - spot(m, c.team, b).u)
  ordered.forEach((a, i) => aim(a, toWorld(team, lanes[i], 3.6), a === holder ? COUNTER.dribble : COUNTER.sprint))

  // המגנים שנשארו: אחד על הכדור, והשני בין שני האחרים
  const lead = holder && c.runners.includes(holder) ? holder : c.runners[0]
  const ball = spot(m, c.team, lead)
  const others = c.runners.filter((a) => a !== lead).map((a) => spot(m, c.team, a))
  c.back.forEach((a, i) => {
    const side = others.length ? mean(others.map((o) => o.u)) : 10
    const d = clamp(ball.d - 2.4, 2.4, 11)
    const u = i === 0 ? ball.u + (10 - ball.u) * 0.35 + (side - ball.u) * 0.12 : side + (10 - side) * 0.3
    aim(a, toWorld(team, u, d), 1)
  })

  // מי שנתפס: קודם מסתובב, ואז רודף אחרי הרץ הקרוב
  for (const [a, until] of c.caught) {
    if (!isActive(a)) continue
    if (m.time < until) aim(a, { x: a.x, y: a.y }, 0.4)
    else {
      const mark = c.runners.reduce((best, r) => (hyp(r.x - a.x, r.y - a.y) < hyp(best.x - a.x, best.y - a.y) ? r : best))
      const at = spot(m, c.team, mark)
      const mine = spot(m, c.team, a)
      // רק מי שיש לו סיכוי להשיג דופק ספרינט. השאר חוזרים לעמדות.
      if (mine.d - at.d > 7) continue
      c.sprinters.add(a)
      aim(a, toWorld(team, at.u + (10 - at.u) * 0.15, Math.max(1, at.d - 1)), COUNTER.recover)
    }
  }
}

const passOdds = (from, to) => clamp(0.955 + (passing(from) - 65) / 500 - hyp(from.x - to.x, from.y - to.y) * 0.004, 0.8, 0.985)

export function counterShotChance(m, a, type) {
  const keeper = m.agents.find((o) => o.team !== a.team && o.slot === 'GK')
  const near = nearestOpponent(m, a)
  const { d } = spot(m, a.team, a)
  let q = COUNTER.finish[type]
  q *= Math.exp((shotSkill(a, false) - saveSkill(keeper, false, true)) * SHOOTING.skill)
  q *= handFactor(a, false)
  q *= 0.7 + 0.3 * clamp((near.dist - 0.9) / 1.5, 0, 1)
  q *= 1 - Math.max(0, d - DIST.penalty) * 0.07
  q *= (1 + a.p.mind.shot) * (1 - keeper.p.mind.guard * 0.4)
  return clamp(q, 0.1, 0.9)
}

// ההחלטה של מחזיק הכדור בזמן מתפרצת: בלי עצירות ובלי סיבובי מסירות
export function decideCounter(m, h) {
  const c = m.counter
  const { rng, ball } = m
  ball.decisionT = 0.2
  const { d } = spot(m, h.team, h)
  const near = nearestOpponent(m, h)
  const deadline = Math.min(m.shotClock, m.clock) < 1.2

  if (!c.runners.includes(h)) {
    // מסירת היציאה: כשהרץ מגיע לחצי, כשלוחצים, או כשמחכים יותר מדי
    const to = c.runners.reduce((best, r) => (spot(m, c.team, r).d < spot(m, c.team, best).d ? r : best))
    if (c.type || near.dist < 1.3 || m.time - c.start > 6) m.startPass(h, to, passOdds(h, to))
    return
  }

  if (near.agent && near.dist < 1.5 && m.time > ball.protectedUntil) {
    const behind = spot(m, h.team, near.agent).d > d + 0.2
    const intensity = INTENSITY[m.teams[1 - h.team].tactics.intensity]
    if (behind && rng.chance(COUNTER.behindFoul * intensity.foul * steady(near.agent.p) * (1 - near.agent.p.mind.foul))) {
      if (d <= DIST.six) m.callPenalty(near.agent, h)
      else m.callExclusion(near.agent, h)
      return
    }
    if (!behind && rng.chance(COUNTER.frontSteal * intensity.steal)) return m.stealFrom(near.agent, h)
  }

  const type = c.type ?? '3v2'
  const shoot = () => m.startShot(h, counterShotChance(m, h, type), { counter: type })
  if (deadline && d < 14) return shoot()
  const mates = c.runners.filter((a) => a !== h && spot(m, c.team, a).d < 9)
  if (mates.length && d < 8.5 && c.passes < c.runners.length - 1) {
    const open = (a) => nearestOpponent(m, a).dist
    const mate = mates.reduce((best, a) => (open(a) > open(best) ? a : best))
    // המגן יצא אל הכדור והחבר פנוי ממנו: מסירה חדה. אחרת הזורק הולך עד הסוף.
    if (near.dist < 3 && open(mate) > near.dist + 0.3) {
      c.passes++
      return m.startPass(h, mate, passOdds(h, mate))
    }
  }
  const range = c.passes > 0 ? DIST.six : 4.9
  if (d <= range || (d < 7 && near.dist < 1.2)) shoot()
}
