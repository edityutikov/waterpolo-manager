// כלי כיול ידני ל-6 על 5: כל ארבעת הצמדים, או צמד אחד. הבית תמיד תוקף במערך הראשון ומגן במערך השני, וכך גם החוץ.
// node tests/calibrateManUp.js 4-2 zone [משחקים]
import { DEFAULT_TACTICS } from '../src/data/tactics.js'
import { runHeadless } from '../src/engine/matchEngine.js'
import { createCareer } from '../src/world/generateWorld.js'
import { autoLineup } from '../src/world/lineup.js'
import { squadOf } from '../src/world/squads.js'

const [, , manUp, manDown, n = 120] = process.argv
const career = createCareer({ seed: 7, managerName: 'x', clubId: 'isr-1' })
const side = (id) => {
  const players = squadOf(career, id).map((p) => ({ ...p, sharpness: 78 }))
  return { club: career.clubs[id], players, lineup: autoLineup(players), tactics: { ...DEFAULT_TACTICS, manUp, manDown }, lockTactics: true, captainId: career.captains[id] }
}
const pairs = [['hun-4', 'hun-5'], ['esp-3', 'esp-4'], ['ita-4', 'ita-5'], ['isr-3', 'isr-4']]
const s = { pp: 0, goals: 0, all: 0, steals: 0, arc: 0, stamina: 0 }
for (let i = 0; i < n; i++) {
  const [h, a] = pairs[i % 4]
  const m = runHeadless({ home: side(i % 8 < 4 ? h : a), away: side(i % 8 < 4 ? a : h), seed: 5000 + i * 31 })
  for (const t of m.teams) {
    s.pp += t.stats.powerPlays
    s.goals += t.stats.powerGoals
    s.all += t.score
    s.steals += t.stats.steals
    s.stamina += Math.min(...t.roster.map((p) => p.stamina))
  }
}
const rate = s.goals / s.pp
const per = (v) => (v / n / 2).toFixed(2)
console.log(`${manUp} מול ${manDown}: ${(100 * rate).toFixed(1)}% ±${(100 * Math.sqrt((rate * (1 - rate)) / s.pp)).toFixed(1)} מתוך ${s.pp}. לקבוצה: שערים ${per(s.all)}, חטיפות ${per(s.steals)}, רעננות מזערית ${per(s.stamina)}`)
