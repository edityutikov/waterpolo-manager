import { DIST, INTENSITY, POOL, REENTRY, TRANSITION } from './rules.js'
import { clamp } from '../world/rng.js'
import { drainAgent, maxSpeed } from './stamina.js'

// מהיר בהרבה מ-Math.hypot, ונקרא אלפי פעמים בשנייה
export const hyp = (a, b) => Math.sqrt(a * a + b * b)

// "מרחב התקפה": u = רוחב מנקודת המבט של התוקף, d = מרחק מקו השער של היריב.
export function toWorld(team, u, d) {
  return team.dir < 0 ? { x: u, y: d } : { x: POOL.W - u, y: POOL.L - d }
}
export function toAttack(team, x, y) {
  return team.dir < 0 ? { u: x, d: y } : { u: POOL.W - x, d: POOL.L - y }
}

const SET_ATTACK = {
  CF: [10, 2.6],
  LW: [3.6, 3],
  RW: [16.4, 3],
  LD: [4.8, 6.8],
  RD: [15.2, 6.8],
  CB: [10, 7.8],
}
// 6 על 5: מבנה 4-2
const POWER_PLAY = {
  LW: [3.4, 2.4],
  CF: [7.9, 2.3],
  CB: [12.1, 2.3],
  RW: [16.6, 2.4],
  LD: [6.3, 5.8],
  RD: [13.7, 5.8],
}
// בחיסרון מספרי: סדר עדיפות מילוי העמדות מול השער
const ZONE_ORDER = ['CB', 'RD', 'LD', 'CF', 'LW', 'RW']
const ZONE_SPOTS = [
  [10, 2],
  [6, 2.3],
  [14, 2.3],
  [7.8, 4.5],
  [12.2, 4.5],
]
// מי שומר על מי. ההתאמה הדדית ולכן נשמרת גם במעבר מהגנה להתקפה.
export const MARKS = { CF: 'CB', CB: 'CF', LW: 'RD', RD: 'LW', RW: 'LD', LD: 'RW' }
// הכנף ממלאת את המקום של מי שחתך לידה
const FILLS = { LW: 'LD', RW: 'RD' }
// עמדות פתיחה אחרי שער: [u, מרחק מהשער של עצמי]
const KICKOFF = { CB: [10, 11.8], LD: [6, 10.8], RD: [14, 10.8], LW: [2.8, 11.2], RW: [17.2, 11.2], CF: [10, 9.4] }
const START_U = { LW: 2, LD: 5.2, CB: 8.4, CF: 11.6, RD: 14.8, RW: 18 }

export const isActive = (a) => a.state === 'play'

// נקודת ההמתנה באזור ההרחקה, מאחורי קו השער של הקבוצה
export const reentrySpot = (team) => ({ x: REENTRY.x, y: team.dir < 0 ? POOL.L + REENTRY.behind : -REENTRY.behind })
const EDGE = 0.3
const isBehindLine = (a) => a.y < EDGE - 0.01 || a.y > POOL.L - EDGE + 0.01

// המורחק שוחה קודם לאורך קו השער אל הפינה, ורק שם חוצה אותו. כך הוא לא עובר דרך השער.
function exclusionTarget(a, team) {
  const spot = reentrySpot(team)
  if (isBehindLine(a) || a.x < REENTRY.width) return aim(a, spot, 0.9)
  aim(a, { x: spot.x, y: clamp(spot.y, 0.8, POOL.L - 0.8) }, 0.95)
}

export function manAdvantage(m, teamIdx) {
  let diff = 0
  for (const a of m.agents) if (isActive(a)) diff += a.team === teamIdx ? 1 : -1
  return diff
}

export function nearestOpponent(m, agent) {
  let best = null
  let dist = Infinity
  for (const o of m.agents) {
    if (o.team === agent.team || !isActive(o) || o.slot === 'GK') continue
    const dd = hyp(o.x - agent.x, o.y - agent.y)
    if (dd < dist) {
      dist = dd
      best = o
    }
  }
  return { agent: best, dist }
}

function aim(agent, pos, pace) {
  agent.tx = pos.x
  agent.ty = pos.y
  agent.pace = pace
}

export function startLinePosition(team, slot) {
  return slot === 'GK' ? toWorld(team, 10, POOL.L - 0.7) : toWorld(team, START_U[slot], POOL.L - 0.9)
}

function keeperTarget(m, a, team) {
  const goalY = team.dir < 0 ? POOL.L : 0
  const inward = team.dir < 0 ? -1 : 1
  if (m.ball.mode === 'shot' && m.ball.flight.team !== a.team) {
    aim(a, { x: m.ball.flight.to.x * 0.75 + 2.5, y: goalY + inward * 0.6 }, 1.6)
    return
  }
  const far = Math.abs(m.ball.y - goalY) > 12
  // אחרי מסירת הפתיחה מאמצע המגרש הוא חוזר לשער בספרינט
  aim(a, { x: 10 + (m.ball.x - 10) * 0.16, y: goalY + inward * (far ? 2 : 0.7) }, Math.abs(a.y - goalY) > 4 ? 1.35 : 0.8)
}

// ---------- פתיחה אחרי פסק זמן ----------

const TIMEOUT_PACE = 2.6 // בזמן המת שוחים מהר לעמדות

// השוער של התוקפת על קו האמצע, וכל שחקני השדה בעמדות ההתקפה: 6 על 6, או 4-2 ביתרון מספרי
function restartTarget(a, team, adv) {
  const [u, d] = a.slot === 'GK' ? [10, POOL.L / 2] : (adv > 0 ? POWER_PLAY : SET_ATTACK)[a.slot]
  aim(a, toWorld(team, u, d), TIMEOUT_PACE)
}

// פסק הזמן נגמר: כולם במקום, והמורחק באזור ההרחקה. התוקפים קודם, כי המגנים מסתדרים לפיהם.
export function placeRestart(m) {
  const half = POOL.L / 2
  Object.assign(m.ball, { x: 10, y: half, px: 10, py: half })
  for (const a of m.agents) {
    if (a.state === 'excluded') Object.assign(a, reentrySpot(m.teams[a.team]))
    else a.y = clamp(a.y, 2, POOL.L - 2) // מי שעוד בדרך חזרה מההרחקה כבר בתוך המגרש
  }
  for (const attacking of [true, false]) {
    updateTargets(m)
    for (const a of m.agents) {
      if ((a.team === m.timeoutTeam) !== attacking) continue
      Object.assign(a, { x: a.tx, y: a.ty, px: a.tx, py: a.ty, vx: 0, vy: 0 })
    }
  }
}

function attackTarget(m, a, team, adv) {
  const pp = adv > 0 && toAttack(team, m.ball.x, m.ball.y).d < 13
  let [u, d] = (pp ? POWER_PLAY : SET_ATTACK)[a.slot]
  const here = toAttack(team, a.x, a.y)
  const boost = team.att.transition

  if (!pp) {
    u += Math.sin(m.time * 0.55 + a.phase) * 0.7
    d += Math.cos(m.time * 0.4 + a.phase) * 0.45
    if (team.tactics.defense.includes('retreat') && a.slot === 'CB') d += 1.6
    if (team.tactics.attack.includes('wide')) u += (u - 10) * 0.07
    if (team.tactics.attack.includes('drive') && FILLS[a.slot] && m.agents.some((o) => o.team === a.team && o.slot === FILLS[a.slot] && m.time < o.driveUntil)) [u, d] = [u + (10 - u) * 0.15, 5.6]
  }
  if (m.ball.holder === a) {
    const near = nearestOpponent(m, a)
    // נתיב פתוח לשער: ממשיכים לשחות
    if (near.dist > 2.2 && here.d > 3.2) {
      aim(a, toWorld(team, here.u + (10 - here.u) * 0.5, 2.8), here.d > 9 ? 0.95 : 0.8)
      return
    }
  } else if (m.time < a.driveUntil) {
    aim(a, toWorld(team, 10 + (u - 10) * 0.35, team.tactics.attack.includes('drive') ? 2.8 : 3.4), 1)
    return
  }
  const pos = toWorld(team, u, d)
  const dist = hyp(pos.x - a.x, pos.y - a.y)
  aim(a, pos, dist > 3.5 ? TRANSITION.attack * boost : 0.6)
}

// חזרה להגנה: שוחים לנקודה שבין היעד של התוקף לשער, בקצב שלו, ולא רודפים אחרי המיקום הנוכחי שלו
function retreatTarget(a, opp, mark, at, def) {
  const mine = toAttack(opp, a.x, a.y)
  const goal = toAttack(opp, mark.tx, mark.ty)
  const gap = Math.max(1, def.gap)
  const len = hyp(10 - goal.u, goal.d) || 1
  const pos = toWorld(opp, goal.u + ((10 - goal.u) / len) * gap, Math.max(1.2, goal.d - (goal.d / len) * gap))
  const match = (maxSpeed(mark) * mark.pace) / maxSpeed(a)
  const [low, high] = mine.d < at.d - 0.6 ? TRANSITION.match : TRANSITION.chase
  const pace = clamp(mine.d < at.d - 0.6 ? match : match * 1.12, low, high)
  aim(a, pos, pace * def.transition)
}

function defendTarget(m, a, team, rivals, zoneIndex) {
  const opp = m.teams[1 - a.team]
  const { def, tactics } = team
  let spot
  if (zoneIndex >= 0) {
    const [u, d] = ZONE_SPOTS[zoneIndex]
    const ball = toAttack(opp, m.ball.x, m.ball.y)
    spot = toWorld(opp, u + (ball.u - 10) * 0.16, d)
  } else {
    const mark = rivals[MARKS[a.slot]] ?? rivals.CF ?? Object.values(rivals)[0]
    if (!mark) return aim(a, toWorld(opp, 10, 4), 0.6)
    const at = toAttack(opp, mark.x, mark.y)
    // התוקף עדיין בדרך לעמדה שלו: ממשיכים לחזור, ולא מאטים לשמירה צמודה
    const ahead = at.d - toAttack(opp, mark.tx, mark.ty).d
    if (at.d > TRANSITION.line || (at.d > TRANSITION.set && ahead > 1.5)) return retreatTarget(a, opp, mark, at, def)
    let gap = def.gap
    if (at.d < 4.6) gap = Math.min(gap, 0.9)
    gap *= INTENSITY[team.tactics.intensity].gap
    if (m.ball.holder === mark) gap *= 0.75
    const drops = team.dropped.has(mark.slot)
    if (team.drop && !drops && mark.slot !== 'CF') gap *= team.drop.tight
    // עומדים בין התוקף למרכז השער
    const gx = 10 - at.u
    const len = hyp(gx, at.d) || 1
    let u = at.u + (gx / len) * gap
    let d = at.d - (at.d / len) * gap
    if (drops && rivals.CF && rivals.CF !== mark) {
      // עוזב את השחקן שלו ונסוג לעזור על הסנטר. כשהכדור מגיע אליו הוא יוצא חזרה, אבל באיחור.
      const c = toAttack(opp, rivals.CF.x, rivals.CF.y)
      const pull = m.ball.holder === mark ? team.drop.ball : team.drop.pull
      u += (c.u - u) * pull
      d += (c.d + 0.7 - d) * pull
    } else if (tactics.defense.includes('double') && a.slot === 'CF' && rivals.CF && m.ball.holder !== mark) {
      const c = toAttack(opp, rivals.CF.x, rivals.CF.y)
      // יורד רוב הדרך לסנטר, אבל נשאר בטווח חזרה לשומר החוד
      u += (c.u - u) * 0.85
      d += (c.d + 1.1 - d) * 0.85
    }
    if (tactics.defense.includes('zone') && at.d > 4.6) u += (10 - u) * 0.18
    spot = toWorld(opp, u, Math.max(0.9, d))
  }
  const dist = hyp(spot.x - a.x, spot.y - a.y)
  aim(a, spot, dist > 2.6 ? def.transition : 0.72)
}

export function updateTargets(m) {
  const dead = m.phase === 'goal' || m.phase === 'break' || m.phase === 'swimoff' || (m.shootout && !m.penalty)
  const chasers = m.ball.mode === 'loose' ? closestToBall(m) : null

  for (const team of m.teams) {
    const mine = m.agents.filter((a) => a.team === team.idx)
    const rivals = {}
    for (const o of m.agents) if (o.team !== team.idx && isActive(o) && o.slot !== 'GK') rivals[o.slot] = o
    const defending = m.possession !== null && m.possession !== team.idx
    const adv = manAdvantage(m, team.idx)
    const shorthanded = defending && adv < 0
    const zone = shorthanded
      ? ZONE_ORDER.filter((s) => mine.some((a) => a.slot === s && isActive(a)))
      : null

    for (const a of mine) {
      if (a.state === 'excluded') {
        exclusionTarget(a, team)
      } else if (a.state === 'play' && isBehindLine(a)) {
        // חוזר מההרחקה: קודם נכנס ישר למגרש, ורק אז פונה לעמדה
        aim(a, { x: a.x, y: clamp(a.y, 2, POOL.L - 2) }, 1)
      } else if (a.state === 'leaving') {
        aim(a, { x: 0.3, y: team.dir < 0 ? POOL.L - 9 : 9 }, 1)
      } else if (dead) {
        if (m.phase === 'swimoff' && m.sprinters[team.idx] === a) aim(a, m.ball, 1.1)
        else if (m.phase === 'break') aim(a, startLinePosition(team, a.slot), 1.8)
        else if (a.slot === 'GK') aim(a, toWorld(team, 10, POOL.L - 0.7), 1)
        else {
          const [u, own] = KICKOFF[a.slot]
          aim(a, toWorld(team, u, POOL.L - own), m.phase === 'goal' ? 1.8 : 0.9)
        }
      } else if (m.phase === 'penalty') {
        if (m.penalty.shooter === a) aim(a, toWorld(team, 10, DIST.penalty + 0.45), 1.7)
        else if (a.slot === 'GK') aim(a, toWorld(team, 10, POOL.L - 0.4), 1.2)
        else if (m.shootout) aim(a, { x: 1.6 + a.phaseIndex * 1.5 + a.team * 9.3, y: POOL.L / 2 }, 1.5)
        else {
          const shooting = m.teams[m.penalty.shooter.team]
          const i = a.phaseIndex + (a.team === shooting.idx ? 0 : 0.5)
          aim(a, toWorld(shooting, 2.5 + i * 2.6, 7.6 + (a.phaseIndex % 2)), 1.3)
        }
      } else if (m.phase === 'timeout') {
        if (team.idx === m.timeoutTeam) restartTarget(a, team, adv)
        else if (a.slot === 'GK') keeperTarget(m, a, team)
        else {
          const zi = zone ? zone.indexOf(a.slot) : -1
          defendTarget(m, a, team, rivals, zi >= 0 && zi < ZONE_SPOTS.length ? zi : -1)
          a.pace = TIMEOUT_PACE
        }
      } else if (chasers?.includes(a)) {
        aim(a, m.ball, 1.1)
      } else if (a.slot === 'GK') keeperTarget(m, a, team)
      else if (defending) {
        const zi = zone ? zone.indexOf(a.slot) : -1
        defendTarget(m, a, team, rivals, zi >= 0 && zi < ZONE_SPOTS.length ? zi : -1)
      } else attackTarget(m, a, team, adv)
    }
  }
}

function closestToBall(m) {
  return [0, 1].map((t) => {
    let best = null
    let dist = Infinity
    for (const a of m.agents) {
      if (a.team !== t || !isActive(a)) continue
      const d = hyp(a.x - m.ball.x, a.y - m.ball.y)
      if (a.slot === 'GK' && d > 2.2) continue
      if (d < dist) {
        dist = d
        best = a
      }
    }
    return best
  })
}

export function moveAgents(m, dt) {
  const running = m.phase === 'live' || m.phase === 'swimoff'
  for (const a of m.agents) {
    const dx = a.tx - a.x
    const dy = a.ty - a.y
    const dist = hyp(dx, dy)
    const top = maxSpeed(a)
    const speed = Math.min(top * a.pace, dist * 1.6)
    const k = Math.min(1, dt * 3.2)
    a.vx += ((dist > 0.01 ? (dx / dist) * speed : 0) - a.vx) * k
    a.vy += ((dist > 0.01 ? (dy / dist) * speed : 0) - a.vy) * k
    a.x += a.vx * dt
    a.y += a.vy * dt
    if (running) drainAgent(m, a, Math.min(1.1, hyp(a.vx, a.vy) / top), dt)
  }
  separate(m.agents)
  for (const a of m.agents) {
    a.x = clamp(a.x, EDGE, POOL.W - EDGE)
    // רק מורחק עובר את קו השער. מי שחוזר משם יכול רק להתקרב למגרש.
    const out = POOL.BEHIND - 0.7
    a.y = a.state === 'excluded' ? clamp(a.y, -out, POOL.L + out) : clamp(a.y, Math.min(EDGE, a.py), Math.max(POOL.L - EDGE, a.py))
  }
}

// שחקנים לא עולים זה על זה
const MIN_GAP = 0.95
function separate(agents) {
  for (let i = 0; i < agents.length; i++) {
    for (let j = i + 1; j < agents.length; j++) {
      const a = agents[i]
      const b = agents[j]
      const dx = b.x - a.x
      const dy = b.y - a.y
      if (dx > MIN_GAP || dx < -MIN_GAP || dy > MIN_GAP || dy < -MIN_GAP) continue
      const d = hyp(dx, dy)
      if (d >= MIN_GAP) continue
      const push = (MIN_GAP - d) * 0.25
      const nx = d > 0.001 ? dx / d : 1
      const ny = d > 0.001 ? dy / d : 0
      a.x -= nx * push
      a.y -= ny * push
      b.x += nx * push
      b.y += ny * push
    }
  }
}
