import { manAdvantage } from './movement.js'

// מאמן היריב: חילופים לפי עייפות, שינוי טקטיקה לפי התוצאה, ופסקי זמן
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

  const t = team.tactics
  if (team.lockTactics) return
  if (left < 600 && diff <= -2) {
    t.intensity = 'aggressive'
    t.defense = 'press'
    t.attack = diff <= -4 ? 'counter' : 'center'
  } else if (left < 480 && diff >= 3) {
    t.intensity = 'calm'
    t.defense = 'retreat'
    t.attack = 'normal'
  } else {
    t.intensity = 'balanced'
    t.attack = team.baseTactics.attack
    // מותקפים דרך הסנטר? מכפילים שמירה. מרחוק? לוחצים.
    t.defense =
      opp.tactics.attack === 'center' ? 'double' : opp.tactics.attack === 'outside' ? 'press' : team.baseTactics.defense
  }

  const powerPlay = m.possession === team.idx && manAdvantage(m, team.idx) > 0
  if (team.timeouts > 0 && powerPlay && ((m.quarter === 4 && Math.abs(diff) <= 2) || (m.quarter === 2 && m.clock < 90))) {
    team.nextSetPlay = 'powerplay'
    m.requestTimeout(team.idx)
  }
}

// טקטיקת בסיס ליריב לפי הסגל: סנטר חזק ← משחק לסנטר, זורקים ← מרחוק, מהירים ← מתפרצות
export function pickBaseTactics(players, rng) {
  const top = (pos, attr) => Math.max(...players.filter((p) => pos.includes(p.position)).map((p) => p.attrs[attr]))
  const options = [
    { attack: 'center', v: top(['CF'], 'strength') - 4 },
    { attack: 'outside', v: top(['LD', 'RD', 'CB'], 'power') },
    { attack: 'counter', v: top(['LW', 'RW'], 'speed') - 2 },
    { attack: 'normal', v: 0 },
  ]
  options[3].v = (options[0].v + options[1].v + options[2].v) / 3 + 1
  for (const o of options) o.v += rng.range(0, 6)
  options.sort((a, b) => b.v - a.v)
  return { attack: options[0].attack, defense: rng.pick(['press', 'press', 'zone', 'retreat']), intensity: 'balanced' }
}
