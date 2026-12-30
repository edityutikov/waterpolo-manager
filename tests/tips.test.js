// המלצות עוזר המאמן: תלות בדירוג, צינון, תזמון, פעולות, סגירה והשתקה
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createUserMatch } from '../src/engine/createMatch.js'
import { TIP, TIP_LEVELS } from '../src/engine/tips.js'
import { kickoff, make, withStaff } from './helpers.js'

const match = (level, seed = 1) => {
  const m = createUserMatch(withStaff(kickoff(make({ seed })), level ? { assistant: level } : {}))
  m.autoPenalty = true
  return m
}
const at = (m, team, slot) => m.agents.find((a) => a.team === team && a.slot === slot)
// משחק חי, אחרי הצינון הראשון, בלי המלצה פתוחה
function ready(level, seed) {
  const m = match(level, seed)
  while (m.phase !== 'live') m.step()
  Object.assign(m, { gameTime: 700, quarter: 2 })
  for (const t of m.teams) for (const p of t.roster) p.fouls = 0
  return m
}
// השנייה הבאה של המשחק החי
function second(m) {
  const now = Math.floor(m.gameTime)
  for (let i = 0; i < 400 && Math.floor(m.gameTime) === now; i++) m.step()
}
const goals = (m, team, list) => m.goals.push(...list.map((g) => ({ team, slot: 'LD', far: false, kind: 'open', at: m.gameTime, ...g })))
const show = (m) => (second(m), m.tips.current)

test('לפי הדירוג: בלי עוזר כלום, 1-2 רק עייפות ועבירות שלי, 3-5 הכול. צינון ומכסה נשמרים', () => {
  const smart = new Set()
  for (const level of [0, 1, 2, 3, 4, 5]) {
    for (let seed = 1; seed <= 2; seed++) {
      const m = match(level, seed)
      const seen = []
      while (m.phase !== 'finished') {
        if (m.awaiting) m.resume()
        m.showTip(0.03)
        m.step()
        const { current } = m.tips
        if (current && current.id !== seen.at(-1)?.id) seen.push({ id: current.id, at: m.gameTime, text: current.text })
      }
      const { max, gap } = TIP_LEVELS[level]
      assert.ok(seen.length <= max, `רמה ${level}: ${seen.length}`)
      assert.equal(new Set(seen.map((x) => x.id)).size, seen.length)
      for (let i = 1; i < seen.length; i++) assert.ok(seen[i].at - seen[i - 1].at >= Math.max(150, gap) - 1)
      for (const x of seen) {
        assert.ok(x.text.length <= 62, x.text)
        if (level < 3) assert.match(x.id, /^(fouls|tired):/)
        else smart.add(x.id.split(':')[0])
      }
    }
  }
  assert.ok(smart.size >= 3, [...smart].join())
  assert.ok(TIP_LEVELS.slice(1).every((x) => x.gap >= 150 && x.max <= 5))
})

test('כל סוג המלצה עולה מהמצב שלו, והפעולה שלה עובדת', () => {
  const run = (setup, id, check) => {
    const m = ready(5)
    const { userTeam: me } = m
    setup(m, me, 1 - me)
    const tip = show(m)
    assert.ok(tip?.id.startsWith(id), `${id}: ${tip?.id}`)
    assert.ok(m.snapshot().tip.current.label)
    check(m, m.applyTip(), me, tip)
    assert.equal(m.tips.current, null)
  }
  run((m, me, rival) => goals(m, rival, [{}, {}, {}]), 'run', (m, tab, me) => assert.ok(m.teams[me].timeoutPending || m.phase === 'timeout'))
  run((m, me, rival) => {
    m.teams[me].timeouts = 0
    goals(m, rival, [{}, {}, {}])
  }, 'run', (m, tab) => assert.equal(tab, 'talk'))
  run((m, me, rival) => {
    m.setTactics(rival, { manUp: '3-3' })
    goals(m, rival, [{ kind: 'power' }, { kind: 'power' }])
  }, 'short', (m, tab, me) => assert.equal(m.teams[me].tactics.manDown, 'press'))
  run((m, me, rival) => {
    m.setTactics(me, { defense: ['zone'] })
    goals(m, rival, [{ far: true }, { far: true }])
    goals(m, me, [{}])
    goals(m, rival, [{ far: true }])
  }, 'outside', (m, tab, me) => assert.deepEqual(m.teams[me].tactics.defense, ['press']))
  run((m, me, rival) => goals(m, rival, [{ slot: 'CF' }, { slot: 'CF' }]), 'center', (m, tab, me) => assert.ok(m.teams[me].tactics.defense.includes('double')))
  run((m, me, rival) => (at(m, rival, 'CB').p.fouls = 2), 'rival', (m, tab, me) => assert.ok(m.teams[me].tactics.attack.includes('center')))
  run((m, me, rival) => (at(m, rival, 'CF').p.fouls = 2), 'rival', (m, tab, me) => assert.ok(m.teams[me].tactics.attack.includes('drive')))
  run((m, me) => (at(m, me, 'LW').p.fouls = 2), 'fouls', (m, tab, me) => {
    assert.equal(tab, null)
    assert.equal(at(m, me, 'LW').p.talks.solo.id, 'calm')
  })
  run((m, me) => {
    at(m, me, 'LW').p.fouls = 2
    m.teams[me].talkReady = 9999
  }, 'fouls', (m, tab) => assert.equal(tab, 'subs'))
  run((m, me) => (at(m, me, 'LW').p.stamina = 30), 'tired', (m, tab) => assert.equal(tab, 'subs'))
})

test('דקה אחרונה: שומרים את המקום לתזכורת על השוער, והיא מפעילה את השליפה', () => {
  const m = ready(5)
  const me = m.userTeam
  Object.assign(m, { quarter: 4, clock: 200 })
  m.teams[me].score = 5
  m.teams[1 - me].score = 6
  at(m, me, 'LW').p.fouls = 2
  assert.equal(show(m), null)
  m.clock = 59
  assert.equal(show(m).id, 'pull')
  m.applyTip()
  assert.ok(m.teams[me].pull)
  const basic = ready(2)
  Object.assign(basic, { quarter: 4, clock: 50 })
  basic.teams[basic.userTeam].score = 5
  basic.teams[1 - basic.userTeam].score = 6
  assert.equal(show(basic), null)
})

test('זמן תצוגה: 60 שניות משחק ולפחות 11 שניות אמת, גם ב-x4. עצירה סוגרת', () => {
  const open = () => {
    const m = ready(5)
    at(m, m.userTeam, 'LW').p.fouls = 2
    assert.ok(show(m))
    m.tips.current.valid = () => true
    return m
  }
  const m = open()
  const start = m.gameTime
  m.showTip(5) // x4: עברו רק 5 שניות אמת
  while (m.gameTime < start + TIP.seconds + 5) m.step()
  assert.ok(m.tips.current, 'רצפת הזמן האמיתי עוד לא עברה')
  m.showTip(6.5)
  second(m)
  assert.equal(m.tips.current, null)
  const slow = open()
  slow.showTip(TIP.hold + 1) // x1: הרצפה עברה, אבל עוד לא 60 שניות משחק
  second(slow)
  assert.ok(slow.tips.current)
  slow.endQuarter()
  assert.equal(slow.tips.current, null)
})

test('סגירה והשתקה: מה שנסגר לא חוזר, השתקה מיידית, והמלצה שאיבדה טעם נעלמת', () => {
  const m = ready(5)
  const me = m.userTeam
  at(m, me, 'LW').p.fouls = 2
  const { id } = show(m)
  m.dismissTip()
  m.gameTime += 400
  at(m, me, 'LW').p.fouls = 2
  second(m)
  assert.notEqual(m.tips.current?.id, id)

  const quiet = ready(5)
  at(quiet, me, 'LW').p.fouls = 2
  assert.ok(show(quiet))
  quiet.muteTips(true)
  assert.equal(quiet.snapshot().tip.current, null)
  at(quiet, me, 'RW').p.fouls = 2
  quiet.gameTime += 400
  assert.equal(show(quiet), null)
  quiet.muteTips(false)
  assert.ok(show(quiet))

  const gone = ready(5)
  at(gone, me, 'LW').p.fouls = 2
  assert.ok(show(gone))
  gone.replace(at(gone, me, 'LW'), gone.bench(gone.teams[me]).find((p) => p.position !== 'GK'))
  second(gone)
  assert.equal(gone.tips.current, null)
})
