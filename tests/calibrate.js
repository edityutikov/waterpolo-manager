// כלי כיול ידני. כל תרחיש רץ בנפרד, ואפשר להריץ כמה במקביל:
// node tests/calibrate.js equal|weak|gap|topgap|midgap|attack:center|attack:center+wide|defense:zone+retreat|intensity:calm|manUp:3-3|manDown:press
// GAMES=30 מקצר את תרחישי הטקטיקה ל-60 משחקים. הכושר הוא של אמצע עונה: פותחים 82 וספסל 66.
// משווה את המנוע המלא לסימולציה המהירה לפי פער בין הקבוצות.
import { pickBaseTactics } from '../src/engine/coachAI.js'
import { runHeadless } from '../src/engine/matchEngine.js'
import { DEFAULT_TACTICS } from '../src/data/tactics.js'
import { GAME_SPEED } from '../src/engine/rules.js'
import { createCareer } from '../src/world/generateWorld.js'
import { autoLineup, teamStrength } from '../src/world/lineup.js'
import { expectedGoals } from '../src/world/quickSim.js'
import { createRng } from '../src/world/rng.js'
import { squadOf } from '../src/world/squads.js'

const career = createCareer({ seed: 7, managerName: 'x', clubId: 'isr-1' })
const rng = createRng(1)
const side = (id, tactics) => {
  const lineup = autoLineup(squadOf(career, id))
  const first = new Set(Object.values(lineup.starters))
  const players = squadOf(career, id).map((p) => ({ ...p, sharpness: first.has(p.id) ? 82 : 66 }))
  return { club: career.clubs[id], players, lineup, tactics: tactics ?? pickBaseTactics(players, rng), lockTactics: Boolean(tactics), captainId: career.captains[id] }
}

function batch(label, pairs, n, homeTactics) {
  const s = { goals: [0, 0], q: [0, 0], shots: 0, excl: 0, out: 0, pen: 0, pp: 0, ppg: 0, steals: 0, counters: 0, counterGoals: 0, viol: 0, saves: 0, wins: 0, draws: 0, real: 0, subs: 0, lowStamina: 0 }
  let games = 0
  for (const [h, a] of pairs) {
    for (let i = 0; i < n; i++) {
      const home = side(h, homeTactics)
      const away = side(a, homeTactics ? DEFAULT_TACTICS : undefined)
      const m = runHeadless({ home, away, seed: 1000 + games * 77 })
      if (m.phase !== 'finished') throw new Error('match did not finish')
      games++
      m.teams.forEach((t, k) => {
        s.goals[k] += t.score
        s.shots += t.stats.shots
        s.pp += t.stats.powerPlays
        s.ppg += t.stats.powerGoals
        s.steals += t.stats.steals
        s.counters += t.stats.counters
        s.counterGoals += t.stats.counterGoals
        s.excl += t.roster.reduce((x, p) => x + p.fouls, 0)
        s.out += t.roster.filter((p) => p.fouls >= 3).length
        s.saves += t.roster.reduce((x, p) => x + p.stats.saves, 0)
        s.lowStamina += Math.min(...t.roster.map((p) => p.stamina))
      })
      s.pen += m.events.filter((e) => e.type === 'penalty').length
      s.viol += m.events.filter((e) => e.type === 'shotClock').length
      s.subs += m.events.filter((e) => e.type === 'sub').length
      s.wins += m.teams[0].score > m.teams[1].score
      s.draws += m.teams[0].score === m.teams[1].score
      s.real += m.time / GAME_SPEED / 60
      const hs = teamStrength(home.players, home.lineup)
      const as = teamStrength(away.players, away.lineup)
      s.q[0] += expectedGoals(hs, as)
      s.q[1] += expectedGoals(as, hs)
    }
  }
  const per = (v, d = games * 2) => (v / d).toFixed(1)
  console.log(
    label.padEnd(26),
    `goals ${per(s.goals[0], games)}-${per(s.goals[1], games)} (quick ${per(s.q[0], games)}-${per(s.q[1], games)})`,
    `W/D ${s.wins}/${s.draws}/${games}`,
    `| team avg: shots ${per(s.shots)} excl ${per(s.excl)} out ${per(s.out)} pp ${per(s.ppg)}/${per(s.pp)} saves ${per(s.saves)} steals ${per(s.steals)} counters ${per(s.counterGoals)}/${per(s.counters)}`,
    `| game: pen ${per(s.pen, games)} viol ${per(s.viol, games)} subs ${per(s.subs, games)} minStam ${per(s.lowStamina)} real ${per(s.real, games)}m`,
  )
}

const pair = [['esp-3', 'esp-4'], ['esp-4', 'esp-3']]
// הקבוצה הראשונה עם הטקטיקה הנבדקת, מול יריבה שווה עם ברירת המחדל
const variant = (key, value) => batch(`${key} ${value}`, pair, Number(process.env.GAMES ?? 60), { ...DEFAULT_TACTICS, [key]: Array.isArray(DEFAULT_TACTICS[key]) ? value.split('+') : value })
const SCENARIOS = {
  equal: () => batch('equal (hun 4-5)', [['hun-4', 'hun-5'], ['hun-5', 'hun-4']], 40),
  weak: () => batch('equal weak (isr 3-4)', [['isr-3', 'isr-4'], ['isr-4', 'isr-3']], 40),
  gap: () => batch('big gap (isr 1-8)', [['isr-1', 'isr-8']], 25),
  topgap: () => batch('big gap (ita 1-8)', [['ita-1', 'ita-8']], 25),
  midgap: () => batch('mid gap (cro 3-6)', [['cro-3', 'cro-6']], 25),
}
for (const name of process.argv.slice(2)) {
  if (name.includes(':')) variant(...name.split(':'))
  else SCENARIOS[name]()
}
