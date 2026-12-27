import { TACTIC_SPOTS, tacticsClash } from '../data/tactics.js'
import { manAdvantage } from './movement.js'

const SHOOT = ({ attrs }) => attrs.power + attrs.technique

// מי מתוקפי הקשת הכי פחות מסוכן: אותו כדאי לעזוב, ומהצד החלש כדאי לעזור
export function weakestShooters(at) {
  const threat = (slot) => (at[slot] ? SHOOT(at[slot]) : 0)
  const spot = TACTIC_SPOTS.reduce((best, slot) => (threat(slot) < threat(best) ? slot : best))
  return { spot, side: threat('RW') + threat('RD') < threat('LW') + threat('LD') ? 'right' : 'left' }
}

// מוסיף טקטיקה לרשימה: מחליף את מי שסותר, ומשאיר לכל היותר שתיים
const withTactic = (list, id) => (list.includes(id) ? list : [id, ...list.filter((x) => !tacticsClash(x, id))].slice(0, 2))

// התגובה של ההגנה למה שהיריבה עושה בהתקפה
export function answerAttack(base, attack) {
  let list = base
  if (attack.includes('outside') || attack.includes('wide')) list = withTactic(list.filter((id) => id !== 'double'), 'press')
  if (attack.includes('drive') && list.includes('press')) list = withTactic(list, 'zone')
  if (attack.includes('center')) list = withTactic(list, 'double')
  if (attack.includes('counter')) list = withTactic(list, 'retreat')
  return list
}

// ההתקפה נשארת נאמנה לסגל, ומוסיפה את מה ששובר את ההגנה שמולה
export function answerDefense(base, defense) {
  if (defense.includes('press')) return withTactic(base, 'drive')
  if (defense.includes('zone') || defense.includes('spot')) return withTactic(base, 'outside')
  if (defense.includes('double') || defense.includes('wings')) return withTactic(base, 'wide')
  return base
}

// מאמן היריב: חילופים לפי רעננות, שינוי טקטיקה לפי התוצאה, ופסקי זמן
export function runCoachAI(m, team) {
  const opp = m.teams[1 - team.idx]
  const diff = team.score - opp.score
  const left = (4 - m.quarter) * 480 + m.clock

  for (const a of m.agents) {
    if (a.team !== team.idx || a.slot === 'GK' || a.state !== 'play') continue
    const tired = a.p.stamina < 52
    const inTrouble = a.p.fouls === 2 && m.quarter <= 2
    if (!tired && !inTrouble) continue
    const fresh = m.bestBench(team, a.slot)
    if (fresh && fresh.stamina > a.p.stamina + 20) m.requestSub(team.idx, a.p.id, fresh.id, 'fly')
  }

  if (team.lockTactics) return
  let plan
  if (left < 600 && diff <= -2) plan = { intensity: 'aggressive', defense: ['press'], attack: diff <= -4 ? ['counter', 'drive'] : ['center', 'drive'] }
  else if (left < 480 && diff >= 3) plan = { intensity: 'calm', defense: ['retreat'], attack: ['patient'] }
  else {
    const { attack, defense } = team.baseTactics
    plan = {
      intensity: 'balanced',
      // ברבע הראשון משחקים לפי התוכנית, ואחר כך מתאימים את ההתקפה להגנה שמולה
      attack: m.quarter === 1 ? attack : answerDefense(attack, opp.tactics.defense),
      defense: answerAttack(defense, opp.tactics.attack),
    }
  }
  const inWater = Object.fromEntries(m.agents.filter((a) => a.team === opp.idx).map((a) => [a.slot, a.p]))
  m.setTactics(team.idx, { ...plan, ...weakestShooters(inWater) })

  const powerPlay = m.possession === team.idx && manAdvantage(m, team.idx) > 0
  if (team.timeouts > 0 && powerPlay && ((m.quarter === 4 && Math.abs(diff) <= 2) || (m.quarter === 2 && m.clock < 90))) {
    team.nextSetPlay = 'powerplay'
    m.requestTimeout(team.idx)
  }
}

const DEFENSES = { press: 6, zone: 4, wings: 3, side: 3, spot: 3, retreat: 2, double: 1 }

// טקטיקת בסיס ליריב לפי הסגל: סנטר חזק ← משחק לסנטר, זורקים ← מרחוק, מהירים ← מתפרצות, ועוד. לפעמים שתיים.
export function pickBaseTactics(players, rng) {
  const top = (pos, attr) => Math.max(...players.filter((p) => pos.includes(p.position)).map((p) => p.attrs[attr]))
  const field = players.filter((p) => p.position !== 'GK')
  const mean = (f) => field.reduce((s, p) => s + f(p), 0) / field.length
  const lefty = Math.max(0, ...field.filter((p) => p.hand === 'left').map((p) => p.overall))
  const options = [
    { id: 'center', v: top(['CF'], 'strength') - 4 },
    { id: 'outside', v: top(['LD', 'RD', 'CB'], 'power') },
    { id: 'counter', v: top(['LW', 'RW'], 'speed') - 2 },
    { id: 'drive', v: top(['LD', 'RD'], 'speed') + 4 },
    { id: 'wide', v: Math.max(lefty + 5, top(['LW', 'RW'], 'technique') - 1) },
    { id: 'patient', v: mean((p) => p.attrs.passing + p.attrs.composure) / 2 + mean((p) => p.age) - 18 },
  ]
  const average = options.reduce((s, o) => s + o.v, 0) / options.length
  options.push({ id: 'normal', v: average + 2 })
  for (const o of options) o.v += rng.range(0, 8)
  options.sort((a, b) => b.v - a.v)
  const [first] = options
  const second = options.find((o) => !tacticsClash(first.id, o.id) && o !== first)
  const attack = second && rng.chance(0.5) ? [first.id, second.id] : [first.id]

  const shape = rng.weighted(Object.keys(DEFENSES), (id) => DEFENSES[id])
  const extras = ['retreat', 'double'].filter((id) => id !== shape && !tacticsClash(shape, id))
  const defense = extras.length && rng.chance(0.35) ? [shape, rng.pick(extras)] : [shape]
  return { attack, defense, intensity: 'balanced', side: 'right', spot: 'CB' }
}
