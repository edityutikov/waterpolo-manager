import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_TACTICS } from '../src/data/tactics.js'
import { MatchEngine, runHeadless } from '../src/engine/matchEngine.js'
import { DIST, DT, POOL, RULES, shootoutDecided } from '../src/engine/rules.js'
import { createCareer } from '../src/world/generateWorld.js'
import { autoLineup } from '../src/world/lineup.js'
import { squadOf } from '../src/world/squads.js'

const career = createCareer({ seed: 9, managerName: 'x', clubId: 'isr-1' })
const side = (id) => {
  const players = squadOf(career, id)
  return { club: career.clubs[id], players, lineup: autoLineup(players), tactics: { ...DEFAULT_TACTICS } }
}
const options = (seed = 1) => ({ home: side('hun-1'), away: side('hun-2'), seed })

// מנוע במצב משחק חי, עם כדור אצל שחקן שדה, ובלי החלטות אקראיות
function live(seed = 1, userTeam = 0) {
  const m = new MatchEngine({ ...options(seed), userTeam })
  m.autoPenalty = true // בלי לעצור לבחירת זורק
  while (m.phase !== 'live' || m.ball.mode !== 'held' || m.ball.holder.slot === 'GK') m.step()
  return m
}
const freeze = (m) => (m.ball.decisionT = 1e9)
const run = (m, seconds) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    freeze(m)
    m.step()
  }
}
const defender = (m) => m.agents.find((a) => a.team !== m.possession && a.slot === 'LW')
const untilLive = (m) => {
  while (m.phase !== 'live') m.step()
}

test('משחק שלם: חוקיות בכל רגע, ותוצאה עקבית', () => {
  const m = new MatchEngine(options(3))
  const dirs = new Set()
  while (m.phase !== 'finished') {
    m.step()
    dirs.add(`${m.quarter}:${m.teams[0].dir}`)
    assert.ok(m.shotClock >= 0 && m.shotClock <= RULES.SHOT_CLOCK && m.clock >= 0 && m.clock <= 480)
    for (const t of m.teams) {
      const water = m.agents.filter((a) => a.team === t.idx)
      assert.ok(water.length <= 7 && new Set(water.map((a) => a.p.id)).size === water.length)
      assert.equal(water.filter((a) => a.slot === 'GK' && a.p.position === 'GK').length, 1)
      assert.ok(water.every((a) => a.p.fouls < 3 || a.state === 'excluded'))
    }
    assert.ok(m.agents.every((a) => Number.isFinite(a.x + a.y) && a.x >= 0 && a.x <= 20 && a.y >= -POOL.BEHIND && a.y <= 25 + POOL.BEHIND))
  }
  assert.deepEqual([...dirs], ['1:-1', '2:-1', '3:1', '4:1']) // החלפת צדדים במחצית
  const r = m.result()
  assert.equal(r.quarters.reduce((s, q) => s + q[0], 0), r.home)
  const homeIds = new Set(m.teams[0].roster.map((p) => p.id))
  const goals = Object.entries(r.players).filter(([id]) => homeIds.has(id)).reduce((s, [, p]) => s + p.goals, 0)
  assert.equal(goals, r.home)
})

test('אותו seed נותן אותו משחק', () => {
  assert.deepEqual(runHeadless(options(5)).result(), runHeadless(options(5)).result())
})

test('שעון התקפה: 28 שניות ואז איבוד כדור', () => {
  assert.deepEqual([RULES.SHOT_CLOCK, RULES.SHOT_CLOCK_SECOND, RULES.EXCLUSION_SECONDS], [28, 18, 20])
  const m = live()
  const team = m.possession
  m.shotClock = 28
  run(m, 27.5)
  assert.equal(m.possession, team)
  run(m, 0.6)
  assert.equal(m.possession, 1 - team)
  assert.equal(m.shotClock, 28)
  assert.ok(m.events.some((e) => e.type === 'shotClock' && e.text.startsWith('28 ')))
})

test('ריבאונד התקפי והרחקה: לפחות 18, בלי לקצר שעון גבוה יותר', () => {
  const m = live()
  m.shotClock = 7
  m.gain(m.ball.holder, { rebound: true })
  assert.equal(m.shotClock, 18)
  m.shotClock = 19
  m.gain(m.ball.holder, { rebound: true })
  assert.equal(m.shotClock, 19)
  m.shotClock = 4
  m.callExclusion(defender(m), m.ball.holder)
  assert.equal(m.shotClock, 18)
})

test('הרחקה: 20 שניות משחק ואז חזרה למים', () => {
  const m = live()
  const d = defender(m)
  m.callExclusion(d, m.ball.holder)
  untilLive(m)
  const start = m.clock
  m.shotClock = 28
  run(m, 19.5)
  assert.equal(d.state, 'excluded')
  run(m, 2)
  assert.equal(d.state, 'play')
  assert.ok(start - m.clock <= 22)
})

test('הרחקה מסתיימת מוקדם כשהקבוצה זוכה בכדור', () => {
  const m = live()
  const d = defender(m)
  m.callExclusion(d, m.ball.holder)
  untilLive(m)
  m.gain(m.agents.find((a) => a.team === d.team && a.slot === 'CB'))
  assert.equal(d.timer, 0)
  run(m, 12)
  assert.equal(d.state, 'play')
})

const keeperOf = (m, team) => m.agents.find((a) => a.team === team && a.slot === 'GK')

test('שער מסיים הרחקה', () => {
  const m = live()
  const d = defender(m)
  const by = m.ball.holder
  m.callExclusion(d, by)
  untilLive(m)
  m.scoreGoal({ by, keeper: keeperOf(m, 1 - by.team), assist: null })
  assert.equal(m.teams[by.team].score, 1)
  run(m, 0.2)
  assert.equal(d.state, 'play')
})

test('אישית שלישית: דגל אדום, מחליף נכנס, השחקן לא חוזר', () => {
  const m = live()
  const d = defender(m)
  const out = d.p
  out.fouls = 2
  m.callExclusion(d, m.ball.holder)
  assert.ok(m.events.some((e) => e.type === 'foulOut'))
  untilLive(m)
  m.shotClock = 28
  run(m, 22)
  assert.notEqual(d.p.id, out.id)
  assert.equal(d.state, 'play')
  assert.ok(!m.bench(m.teams[d.team]).includes(out))
  assert.equal(m.requestSub(d.team, d.p.id, out.id), false)
})

test('פנדל נספר כאישית ונזרק מ-5 מטר', () => {
  const m = live()
  const d = defender(m)
  m.callPenalty(d, m.ball.holder)
  assert.equal(d.p.fouls, 1)
  assert.equal(m.phase, 'penalty')
  const clock = m.clock
  while (m.phase === 'penalty') m.step()
  assert.equal(m.clock, clock) // השעון עומד
  assert.ok(m.ball.flight.isPenalty)
  const by = m.ball.flight.by
  const goalY = m.teams[by.team].dir < 0 ? 0 : 25
  assert.equal(DIST.penalty, 5)
  assert.ok(Math.abs(Math.abs(by.y - goalY) - 5) < 1)
  assert.ok(m.events.some((e) => e.type === 'penalty' && e.text.includes('6 המטר')))
})

test('פסק זמן: רק בהחזקת כדור, ורק פעמיים', () => {
  const m = live()
  const other = 1 - m.possession
  assert.ok(m.requestTimeout(other))
  assert.equal(m.requestTimeout(other), false)
  run(m, 1)
  assert.equal(m.phase, 'live')
  m.gain(m.agents.find((a) => a.team === other && a.slot === 'CB'))
  run(m, 0.2)
  assert.equal(m.phase, 'timeout')
  assert.equal(m.teams[other].timeouts, RULES.TIMEOUTS - 1)
  m.teams[other].timeouts = 0
  assert.equal(m.requestTimeout(other), false)
})

test('פסק זמן של המשתמש ממתין לבחירת תרגיל', () => {
  const m = live(1, 0)
  m.gain(m.agents.find((a) => a.team === 0 && a.slot === 'CB'))
  m.requestTimeout(0)
  run(m, 6)
  assert.equal(m.awaiting, 'timeout')
  const t = m.time
  run(m, 2)
  assert.equal(m.time, t)
  m.resume('outside')
  assert.equal(m.phase, 'live')
  assert.deepEqual(m.teams[0].setPlay, { type: 'outside', active: true })
})

test('חילופים: תוך כדי משחק, בעצירה, וחסימת שוער מול שחקן שדה', () => {
  const m = live(1, 0)
  const a = m.agents.find((x) => x.team === 0 && ['LW', 'RW'].includes(x.slot) && x !== m.ball.holder)
  const [in1, in2] = m.bench(m.teams[0]).filter((p) => p.position !== 'GK')
  const keeper = m.bench(m.teams[0]).find((p) => p.position === 'GK')
  assert.equal(m.requestSub(0, a.p.id, keeper.id), false)
  assert.ok(m.requestSub(0, a.p.id, in1.id, 'fly'))
  run(m, 0.2)
  assert.equal(a.state, 'leaving')
  run(m, 15)
  assert.equal(a.p.id, in1.id)

  assert.ok(m.requestSub(0, a.p.id, in2.id, 'stoppage'))
  assert.equal(a.p.id, in1.id)
  untilLive(m)
  m.scoreGoal({ by: m.agents.find((x) => x.team === 1 && x.slot === 'CF'), keeper: keeperOf(m, 0), assist: null })
  assert.equal(a.p.id, in2.id)
})

test('כושר: מי שמשחק מתעייף, מי שעל הספסל מתאושש', () => {
  const m = live()
  const player = m.agents.find((a) => a.slot === 'LW').p
  const rested = m.bench(m.teams[0])[0]
  rested.stamina = 50
  const before = player.stamina
  for (let i = 0; i < 1200; i++) m.step()
  assert.ok(player.stamina < before)
  assert.ok(rested.stamina > 50)
})

test('חטיפות ושערים בטווח הריאליסטי', () => {
  const stats = [11, 12, 13, 14, 15, 16, 17, 18].flatMap((seed) => runHeadless(options(seed)).teams.map((t) => [t.score, t.stats.steals]))
  const mean = (i) => stats.reduce((s, x) => s + x[i], 0) / stats.length
  assert.ok(mean(0) > 9 && mean(0) < 14, `שערים ${mean(0)}`)
  assert.ok(mean(1) > 6 && mean(1) < 11, `חטיפות ${mean(1)}`)
})

test('הכרעת פנדלים: עצירה מוקדמת ומוות פתאומי', () => {
  const s = (n) => Array(n).fill(true)
  assert.equal(shootoutDecided([s(3), s(3)], [3, 0]), true)
  assert.equal(shootoutDecided([s(3), s(3)], [2, 0]), false)
  assert.equal(shootoutDecided([s(5), s(5)], [4, 4]), false)
  assert.equal(shootoutDecided([s(6), s(5)], [5, 4]), false)
  assert.equal(shootoutDecided([s(6), s(6)], [5, 4]), true)
})

test('משחק נוקאאוט בתיקו מוכרע בפנדלים ובמשחק ליגה נשאר תיקו', () => {
  const tie = (knockout) => {
    const m = new MatchEngine({ ...options(4), knockout })
    while (m.phase !== 'live' || m.quarter < 4) m.step()
    m.teams[0].score = m.teams[1].score = 9
    m.clock = 0.05
    m.ball.mode = 'held'
    m.ball.holder ??= m.agents.find((a) => a.slot === 'CB')
    m.ball.flight = null
    let steps = 0
    while (m.phase !== 'finished' && steps++ < 20000) m.step()
    assert.equal(m.phase, 'finished')
    return m.result()
  }
  const cup = tie(true)
  assert.equal(cup.home, 9) // שערי הפנדלים לא נוספים לתוצאה
  assert.equal(cup.away, 9)
  assert.notEqual(cup.shootout[0], cup.shootout[1])
  assert.equal(tie(false).shootout, null)
})
