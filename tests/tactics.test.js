// טקטיקות: כללי השילוב, מה כל אחת עושה למנוע, ומי נסוג פנימה
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ATTACK_TACTICS, DEFENSE_TACTICS, SPOT_LABELS } from '../src/data/labels.js'
import { DEFAULT_TACTICS, MAX_TACTICS, TACTIC_SPOTS, droppedSlots, tacticsClash, toggleTactic, validChoice } from '../src/data/tactics.js'
import { answerAttack, answerDefense, pickBaseTactics } from '../src/engine/coachAI.js'
import { createUserMatch } from '../src/engine/createMatch.js'
import { MatchEngine, runHeadless } from '../src/engine/matchEngine.js'
import { MARKS, toAttack } from '../src/engine/movement.js'
import { ATTACK, DEFENSE, PAIR_SHARE, blend } from '../src/engine/rules.js'
import { tacticEdge } from '../src/world/quickSim.js'
import { createRng } from '../src/world/rng.js'
import { autoLineup } from '../src/world/lineup.js'
import { squadOf } from '../src/world/squads.js'
import { make, kickoff } from './helpers.js'

const autoLineupOf = (career, id) => autoLineup(squadOf(career, id))
const ATT = ATTACK_TACTICS.map((t) => t.id)
const DEF = DEFENSE_TACTICS.map((t) => t.id)
const choices = (ids) => [...ids.map((a) => [a]), ...ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b]))].filter((list) => validChoice(list, ids))

test('7 טקטיקות התקפה ו-7 הגנה, ולכל אחת מספרים במנוע', () => {
  assert.equal(ATT.length, 7)
  assert.equal(DEF.length, 7)
  assert.deepEqual(Object.keys(ATTACK).sort(), [...ATT].sort())
  assert.deepEqual(Object.keys(DEFENSE).sort(), [...DEF].sort())
  assert.ok(validChoice(DEFAULT_TACTICS.attack, ATT) && validChoice(DEFAULT_TACTICS.defense, DEF))
  assert.deepEqual(Object.keys(SPOT_LABELS).sort(), [...TACTIC_SPOTS].sort())
})

test('סתירות: רגילה לבד, מתפרצות מול סבלנית, מערך אחד, וכפולה רק עם מי שמתאימה לה', () => {
  for (const id of ATT.filter((x) => x !== 'normal')) assert.ok(tacticsClash('normal', id) && tacticsClash(id, 'normal'))
  assert.ok(tacticsClash('counter', 'patient'))
  const shapes = ['press', 'zone', 'wings', 'side', 'spot']
  for (const a of shapes) for (const b of shapes) assert.equal(tacticsClash(a, b), a !== b)
  assert.ok(tacticsClash('retreat', 'press'))
  assert.deepEqual(DEF.filter((id) => id !== 'double' && !tacticsClash('double', id)).sort(), ['press', 'retreat', 'side', 'spot'])
  assert.equal(choices(ATT).length, 7 + 14)
  assert.equal(choices(DEF).length, 7 + 8)
  for (const bad of [[], ['x'], ['center', 'center'], ['center', 'wide', 'drive'], 'center', null, ['normal', 'wide']]) assert.equal(validChoice(bad, ATT), false)
})

test('לחיצות: מכל מצב חוקי, כל לחיצה מביאה למצב חוקי', () => {
  for (const ids of [ATT, DEF]) {
    for (const list of choices(ids)) {
      for (const id of ids) {
        const next = toggleTactic(list, id)
        assert.ok(validChoice(next, ids), `${list} + ${id} = ${next}`)
        if (!list.includes(id)) assert.ok(next.includes(id))
      }
    }
  }
  assert.deepEqual(toggleTactic(['center'], 'wide'), ['center', 'wide'])
  assert.deepEqual(toggleTactic(['center', 'wide'], 'drive'), ['wide', 'drive']) // השלישית מחליפה את הוותיקה
  assert.deepEqual(toggleTactic(['counter', 'wide'], 'patient'), ['wide', 'patient']) // מחליפה את הסותרת
  assert.deepEqual(toggleTactic(['center', 'wide'], 'center'), ['wide'])
  assert.deepEqual(toggleTactic(['wide'], 'wide'), ['normal'])
  for (const id of DEF) assert.deepEqual(toggleTactic([id], id), [id]) // תמיד נשארת הגנה
})

test('שילוב: כל טקטיקה פועלת ב-75%, ולכן זוג הוא פשרה', () => {
  assert.equal(PAIR_SHARE, 0.75)
  assert.equal(blend(DEFENSE, ['press']), DEFENSE.press)
  const both = blend(DEFENSE, ['retreat', 'double'])
  assert.ok(Math.abs(both.steal - (1 + 0.75 * (0.7 - 1 + (0.95 - 1)))) < 1e-9)
  assert.ok(Math.abs(both.centerPass - 0.75 * DEFENSE.double.centerPass) < 1e-9)
  for (const [table, ids] of [[ATTACK, ATT], [DEFENSE, DEF]]) {
    for (const list of choices(ids)) for (const v of Object.values(blend(table, list))) assert.ok(Number.isFinite(v) && v > -0.5 && v < 2.6, `${list} ${v}`)
  }
})

test('מי נסוג פנימה: כנפיים, צד או עמדה אחת, לפי הבחירה', () => {
  const dropped = (defense, extra) => [...droppedSlots({ ...DEFAULT_TACTICS, defense, ...extra })].sort()
  assert.deepEqual(dropped(['press']), [])
  assert.deepEqual(dropped(['wings']), ['LW', 'RW'])
  assert.deepEqual(dropped(['side'], { side: 'right' }), ['RD', 'RW'])
  assert.deepEqual(dropped(['side', 'double'], { side: 'left' }), ['LD', 'LW'])
  for (const spot of TACTIC_SPOTS) assert.deepEqual(dropped(['spot'], { spot }), [spot])
})

test('בבריכה: השומר של מי שעוזבים עומד קרוב יותר לסנטר, והאחרים נשארים', () => {
  const career = kickoff(make())
  // מרחק ממוצע של כל שומר מהסנטר היריב, בהתקפות מסודרות של היריבה
  const distances = (tactics) => {
    const side = (id) => ({ club: career.clubs[id], players: squadOf(career, id), lineup: createLineup(id), tactics: DEFAULT_TACTICS, lockTactics: true })
    const m = new MatchEngine({ home: side('isr-1'), away: side('isr-2'), seed: 5 })
    m.setTactics(0, tactics)
    const sum = {}
    const count = {}
    for (let i = 0; i < 9000 && m.phase !== 'finished'; i++) {
      if (m.awaiting) m.resume()
      m.step()
      if (m.phase !== 'live' || m.possession !== 1 || m.counter || m.agents.some((a) => a.state !== 'play')) continue
      const at = Object.fromEntries(m.agents.map((a) => [`${a.team}${a.slot}`, a]))
      const depth = (a) => toAttack(m.teams[1], a.x, a.y).d
      if (depth(at['1CF']) > 4 || depth(at['1CB']) > 9.5) continue
      for (const slot of TACTIC_SPOTS) {
        const def = at[`0${MARKS[slot]}`]
        if (m.ball.holder === at[`1${slot}`]) continue
        sum[slot] = (sum[slot] ?? 0) + Math.hypot(def.x - at['1CF'].x, def.y - at['1CF'].y)
        count[slot] = (count[slot] ?? 0) + 1
      }
    }
    return Object.fromEntries(TACTIC_SPOTS.map((s) => [s, sum[s] / count[s]]))
  }
  const createLineup = (id) => (id === 'isr-1' ? career.lineup : autoLineupOf(career, id))
  const base = distances(DEFAULT_TACTICS)
  for (const [tactics, slots] of [
    [{ defense: ['wings'] }, ['LW', 'RW']],
    [{ defense: ['side'], side: 'right' }, ['RD', 'RW']],
    [{ defense: ['side'], side: 'left' }, ['LD', 'LW']],
    [{ defense: ['spot'], spot: 'CB' }, ['CB']],
    [{ defense: ['spot'], spot: 'RD' }, ['RD']],
  ]) {
    const now = distances({ ...DEFAULT_TACTICS, ...tactics })
    for (const slot of TACTIC_SPOTS) {
      const label = `${JSON.stringify(tactics)} ${slot}: ${base[slot].toFixed(1)} -> ${now[slot].toFixed(1)}`
      if (slots.includes(slot)) assert.ok(now[slot] < base[slot] - 1, label)
      else assert.ok(now[slot] > base[slot] - 1, label)
    }
  }
})

test('משחק חי: כל שילוב רץ עד הסוף, גם כשמחליפים באמצע', () => {
  const m = createUserMatch(kickoff(make()))
  const plans = [...choices(ATT).map((attack) => ({ attack })), ...choices(DEF).map((defense) => ({ defense }))]
  let i = 0
  for (let step = 0; step < 60000 && m.phase !== 'finished'; step++) {
    if (m.awaiting) m.resume()
    if (step % 250 === 0) m.setTactics(m.userTeam, { ...plans[i % plans.length], side: i % 2 ? 'left' : 'right', spot: TACTIC_SPOTS[i++ % 5] })
    m.step()
  }
  assert.equal(m.phase, 'finished')
  assert.ok(i >= plans.length, `${i}`)
  for (const t of m.teams) assert.ok(t.roster.every((p) => Number.isFinite(p.stamina) && p.stamina >= 0 && p.stamina <= 100))
})

test('מאמן היריב: בוחר טקטיקות חוקיות, לפעמים שתיים, ומגיב בלי לסתור את עצמו', () => {
  const career = kickoff(make())
  const rng = createRng(3)
  const seen = new Set()
  let pairs = 0
  let total = 0
  for (const id of Object.keys(career.clubs)) {
    for (let i = 0; i < 6; i++) {
      const plan = pickBaseTactics(squadOf(career, id), rng)
      assert.ok(validChoice(plan.attack, ATT) && validChoice(plan.defense, DEF), JSON.stringify(plan))
      for (const x of [...plan.attack, ...plan.defense]) seen.add(x)
      pairs += plan.attack.length === MAX_TACTICS
      total++
      for (const list of choices(ATT)) assert.ok(validChoice(answerAttack(plan.defense, list), DEF), `${plan.defense} ${list}`)
      for (const list of choices(DEF)) assert.ok(validChoice(answerDefense(plan.attack, list), ATT), `${plan.attack} ${list}`)
    }
  }
  assert.equal(seen.size, 14) // כל הטקטיקות בשימוש
  assert.ok(pairs / total > 0.25 && pairs / total < 0.7, `${pairs / total}`)
})

test('סימולציה מהירה: הטקטיקה משנה עד 6% לכל כיוון', () => {
  let changed = 0
  for (const a of choices(ATT)) {
    for (const d of choices(DEF)) {
      const edge = tacticEdge(a, d)
      assert.ok(edge >= 0.94 && edge <= 1.06, `${a} ${d} ${edge}`)
      changed += edge !== 1
    }
  }
  assert.ok(changed > 100)
  assert.equal(tacticEdge(['normal'], ['press']), 1)
})

test('כיול: משחק שווה עם בחירות המחשב נשאר ביעדים', () => {
  const career = kickoff(make({ seed: 7 }))
  const rng = createRng(1)
  const total = { goals: 0, steals: 0, counters: 0 }
  const games = 16
  for (let i = 0; i < games; i++) {
    const ids = i % 2 ? ['hun-4', 'hun-5'] : ['esp-3', 'esp-4']
    const [home, away] = ids.map((id) => {
      const players = squadOf(career, id).map((p) => ({ ...p, sharpness: 80 }))
      return { club: career.clubs[id], players, lineup: autoLineupOf(career, id), tactics: pickBaseTactics(players, rng) }
    })
    for (const t of runHeadless({ home, away, seed: 300 + i }).teams) {
      total.goals += t.score
      total.steals += t.stats.steals
      total.counters += t.stats.counters
    }
  }
  const per = (k) => total[k] / games / 2
  // היעד הוא 10-12 שערים, 7-10 חטיפות ו-1-4 מתפרצות לקבוצה. הטווח כאן רחב יותר, כי המדגם קטן.
  assert.ok(per('goals') > 9 && per('goals') < 13.5, `${per('goals')}`)
  assert.ok(per('steals') > 6 && per('steals') < 11, `${per('steals')}`)
  assert.ok(per('counters') > 0.8 && per('counters') < 4.2, `${per('counters')}`)
})
