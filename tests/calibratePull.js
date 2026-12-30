// כלי כיול ידני לשליפת שוער: אותו מצב סיום עם השליפה ובלעדיה.
// node tests/calibratePull.js 60 -1 [ריצות]  = דקה לסיום, פיגור של שער
import { DEFAULT_TACTICS } from '../src/data/tactics.js'
import { MatchEngine } from '../src/engine/matchEngine.js'
import { createCareer } from '../src/world/generateWorld.js'
import { autoLineup } from '../src/world/lineup.js'
import { squadOf } from '../src/world/squads.js'

const [, , clock, diff, n = 1500] = process.argv.map((v, i) => (i > 1 ? Number(v) : v))
const career = createCareer({ seed: 7, managerName: 'x', clubId: 'isr-1' })
const side = (id) => {
  const players = squadOf(career, id).map((p) => ({ ...p, sharpness: 78, stamina: 70 }))
  return { club: career.clubs[id], players, lineup: autoLineup(players), tactics: DEFAULT_TACTICS, lockTactics: true, captainId: career.captains[id] }
}
const sides = ['hun-4', 'hun-5', 'esp-3', 'esp-4'].map((id) => side(id))
function play(i, pull) {
  const [h, a] = i % 4 < 2 ? [0, 1] : [2, 3]
  const m = new MatchEngine({ home: sides[i % 2 ? a : h], away: sides[i % 2 ? h : a], seed: 100 + i * 13 })
  while (m.phase !== 'live') m.step()
  m.teams.forEach((t, k) => Object.assign(t, { score: k ? 8 : 8 + diff, quarters: [8, 0, 0, 0] }))
  Object.assign(m, { quarter: 4, clock })
  while (m.phase !== 'finished') {
    if (pull && !m.teams[0].pull) m.setPull(0, true)
    m.step()
  }
  const [us, them] = m.teams
  return { saved: us.score >= them.score, won: us.score > them.score, scored: us.score - 8 - diff, against: them.score - 8, empty: them.stats.emptyGoals, tries: m.events.filter((e) => e.type === 'emptyShot').length }
}
for (const pull of [false, true]) {
  const s = {}
  for (let i = 0; i < n; i++) for (const [k, v] of Object.entries(play(i, pull))) s[k] = (s[k] ?? 0) + Number(v)
  const p = (k) => ((100 * s[k]) / n).toFixed(1)
  console.log(`${clock} שניות, ${diff}, ${pull ? 'שוער בחוץ' : 'רגיל    '}: תיקו או ניצחון ${p('saved')}%, ניצחון ${p('won')}%. שערים ל-100 סיומים: בעד ${p('scored')}, נגד ${p('against')} (לשער ריק ${p('empty')} מתוך ${p('tries')} ניסיונות רחוקים)`)
}
