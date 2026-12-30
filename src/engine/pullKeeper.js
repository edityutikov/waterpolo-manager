import { clamp } from '../world/rng.js'
import { hyp, keeperOf, nearestOpponent, toAttack } from './movement.js'
import { EMPTY, POOL, PULL } from './rules.js'
import { passing } from './skills.js'
import { eff } from './stamina.js'

// שליפת שוער. לכל קבוצה:
// pull = המאמן שלף: בהתקפה השוער עולה לקשת כשחקן שביעי (keeperUp ב-movement.js).
// exposed = השוער רחוק והשער ריק. נשאר נכון גם אחרי איבוד כדור או ביטול, עד שהשוער באמת חוזר.

const margin = (m, team) => team.score - m.teams[1 - team.idx].score

export function canPull(m, team) {
  const diff = margin(m, team)
  return m.quarter === 4 && m.clock <= PULL.window && m.clock > 0 && !m.shootout && m.phase !== 'finished' && diff <= -1 && diff >= -PULL.gap
}

const fromGoal = (m, team) => {
  const k = keeperOf(m, team.idx)
  return hyp(k.x - POOL.W / 2, k.y - (team.dir < 0 ? POOL.L : 0))
}

export function updateExposed(m) {
  for (const team of m.teams) {
    if (!team.pull && !team.exposed) continue
    team.exposed = fromGoal(m, team) > PULL.away
  }
}

// השתנתה התוצאה: שוויון, יתרון או פער גדול מדי מחזירים את השוער
export function settlePull(m) {
  for (const team of m.teams) {
    const diff = margin(m, team)
    if (!team.pull || (diff < 0 && diff >= -PULL.gap)) continue
    team.pull = false
    m.say(diff < 0 ? 'pullLost' : 'pullAuto', { player: keeperOf(m, team.idx).p, team: team.idx })
  }
}

// לפני פנדל נגד: השוער חייב לעמוד בשער
export function sendHome(m, team) {
  if (fromGoal(m, team) > 1.5) {
    const y = team.dir < 0 ? POOL.L - 0.4 : 0.4
    Object.assign(keeperOf(m, team.idx), { x: POOL.W / 2, y, px: POOL.W / 2, py: y, vx: 0, vy: 0 })
  }
  team.exposed = false
}

// מאמן המחשב: בפיגור 1-2 בדקה האחרונה, ומעט מאוחר יותר במשחק ליגה רגיל
export function aiPull(m, team) {
  if (!team.pull && margin(m, team) >= -PULL.ai.gap && m.clock <= (m.big ? PULL.ai.big : PULL.ai.normal)) m.setPull(team.idx, true)
}

// הסיכוי לפגוע בשער ריק: מרחק, לחץ ודיוק. לשוער קובעת ההוצאה שלו.
export function emptyChance(m, a) {
  const { u, d } = toAttack(m.teams[a.team], a.x, a.y)
  const near = nearestOpponent(m, a)
  const skill = a.slot === 'GK' ? passing(a) : eff(a, 'power') * 0.5 + eff(a, 'technique') * 0.5
  let q = EMPTY.base - EMPTY.perMeter * hyp(u - POOL.W / 2, d)
  q *= 0.6 + 0.4 * clamp((near.dist - 0.9) / 1.5, 0, 1)
  return clamp(q * Math.exp((skill - 65) * EMPTY.skill), 0.05, 0.95)
}

// מחזיק הכדור מול שער ריק: זורק כשהסיכוי טוב, או רגע לפני שהשוער חוזר. true = זרק.
export function tryEmptyNet(m, h) {
  const rival = m.teams[1 - h.team]
  if (!rival.exposed || m.ball.mustPass) return false
  const q = emptyChance(m, h)
  const need = h.slot === 'GK' ? EMPTY.shoot.keeper : fromGoal(m, rival) < PULL.away + 4 ? EMPTY.shoot.late : EMPTY.shoot.field
  if (q < need) return false
  if (toAttack(m.teams[h.team], h.x, h.y).d > 9) m.say('emptyShot', { player: h.p, team: h.team })
  m.startShot(h, q)
  return true
}

export function emptyOutcome(m, shooter, q) {
  if (m.rng.chance(q)) return 'goal'
  const near = nearestOpponent(m, shooter)
  return m.rng.weighted(['miss', 'post', 'block'], (o) => ({ miss: 0.7, post: 0.2, block: near.dist < 1.6 ? 0.25 : 0 })[o])
}
