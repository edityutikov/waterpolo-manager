import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_TACTICS } from '../src/data/tactics.js'
import { decide } from '../src/engine/decisions.js'
import { MatchEngine } from '../src/engine/matchEngine.js'
import { MARKS, toAttack } from '../src/engine/movement.js'
import { DIST } from '../src/engine/rules.js'
import { drainAgent, maxSpeed } from '../src/engine/stamina.js'
import { counterOdds, counterShotChance, openCounter } from '../src/engine/transition.js'
import { createCareer } from '../src/world/generateWorld.js'
import { autoLineup } from '../src/world/lineup.js'
import { squadOf } from '../src/world/squads.js'

const career = createCareer({ seed: 9, managerName: 'x', clubId: 'isr-1' })
const side = (id, tactics) => {
  const players = squadOf(career, id)
  return { club: career.clubs[id], players, lineup: autoLineup(players), tactics: { ...DEFAULT_TACTICS, ...tactics }, lockTactics: true }
}
const match = (seed, home, away) => new MatchEngine({ home: side('hun-1', home), away: side('hun-2', away), seed })
const depth = (m, a, team = a.team) => toAttack(m.teams[team], a.x, a.y).d
const field = (m, team) => m.agents.filter((a) => a.team === team && a.slot !== 'GK' && a.state === 'play')

// התקפה מסודרת, ואז מגן חוטף. size > 0 פותח מתפרצת בגודל נתון.
function steal(seed, size = 0, home, away) {
  const m = match(seed, home, away)
  const set = () => m.phase === 'live' && m.ball.mode === 'held' && m.ball.holder.slot !== 'GK' && m.clock > 60 && m.agents.every((a) => a.state === 'play') && depth(m, m.ball.holder) < 9
  while (!set()) m.step()
  const winner = field(m, 1 - m.possession).find((a) => a.slot === 'LW')
  m.gain(winner)
  if (size) openCounter(m, winner, 'steal', size)
  return { m, winner }
}

test('מעבר רגיל: המגנים חוזרים בצד השער, ואף אחד לא עוקף את כולם', () => {
  const rows = { 2: [], 4: [], 6: [], 8: [] }
  let ahead = 0
  for (const seed of [1, 2, 3, 4, 5]) {
    const m = match(seed)
    let prev = null
    let start = 0
    let seen = new Set([2, 4, 6, 8])
    while (m.phase !== 'finished') {
      m.step()
      if (m.phase !== 'live' || m.possession === null || m.counter || m.agents.some((a) => a.state !== 'play')) {
        prev = null
        seen = new Set([2, 4, 6, 8])
        continue
      }
      if (prev !== null && prev !== m.possession) {
        start = m.time
        seen = new Set()
      }
      prev = m.possession
      for (const t of [2, 4, 6, 8]) {
        if (seen.has(t) || m.time < start + t) continue
        seen.add(t)
        const guards = Object.fromEntries(field(m, 1 - m.possession).map((a) => [a.slot, depth(m, a, m.possession)]))
        const mine = field(m, m.possession).map((a) => [a.slot, depth(m, a)])
        rows[t].push(mine.filter(([slot, d]) => guards[MARKS[slot]] > d + 0.3).length)
        ahead += mine.filter(([, d]) => d < Math.min(...Object.values(guards))).length >= 2
      }
    }
  }
  let n = 0
  for (const [t, list] of Object.entries(rows)) {
    const beaten = list.reduce((s, x) => s + x, 0) / list.length
    n += list.length
    assert.ok(list.length > 100 && beaten < 0.6, `אחרי ${t} שניות עקפו ${beaten}`) // לפני התיקון: 5.4 מתוך 6
  }
  assert.ok(ahead / n < 0.08, `שני תוקפים לפני כל ההגנה: ${ahead / n}`) // לפני התיקון: 0.88
})

// מריץ מתפרצת עד שהיא נגמרת, ומחזיר מה קרה
function play(seed, size) {
  const { m } = steal(seed, size)
  const events = m.events.length
  const { team, start } = m.counter
  let type = null
  let slowest = Infinity
  while (m.counter) {
    m.step()
    if (m.counter?.type) {
      type = m.counter.type
      const h = m.ball.holder
      if (m.counter?.runners.includes(h) && depth(m, h) > DIST.six) slowest = Math.min(slowest, Math.hypot(h.vx, h.vy) / maxSpeed(h))
    }
  }
  const shot = m.ball.mode === 'shot' ? m.ball.flight : null
  return { m, type, team, slowest, shot, seconds: m.time - start, from: shot && depth(m, shot.by), said: m.events.slice(events).map((e) => e.type) }
}

test('מתפרצות 1 על 0, 2 על 1 ו-3 על 2: מהלך רצוף שנגמר בזריקה מקרוב', () => {
  const TYPES = { 1: ['1v0'], 2: ['1v0', '2v1'], 3: ['1v0', '2v1', '3v2'] }
  for (const size of [1, 2, 3]) {
    const runs = Array.from({ length: 40 }, (_, i) => play(100 + i, size))
    const real = runs.filter((r) => r.type)
    const shots = real.filter((r) => r.shot)
    assert.ok(real.length >= 20, `${size}: נפתחו ${real.length}`)
    assert.ok(real.some((r) => r.type === TYPES[size].at(-1)), `${size}: הסוג המלא הופיע`)
    assert.ok(shots.length >= real.length * 0.5, `${size}: ${shots.length} זריקות מתוך ${real.length}`)
    for (const r of real) {
      assert.ok(TYPES[size].includes(r.type) && r.said.includes(`counter${r.type}`))
      assert.ok(r.seconds < 18.5)
      assert.ok(r.slowest > 0.3, `לא עוצרים באמצע: ${r.slowest}`)
      if (!r.shot) continue
      assert.ok(r.shot.counter === r.type && r.shot.by.team === r.team && r.from < 7.1)
    }
    // 1 על 0 נזרק מ-4 עד 5 מטר בערך
    if (size === 1) assert.ok(shots.filter((r) => r.from > 3.4 && r.from < 5.2).length > shots.length * 0.7)
  }
})

test('1 על 0: סיכוי גבוה לשער, ושוער טוב באחד על אחד מוריד אותו', () => {
  const { m } = steal(7, 1)
  const a = m.counter.runners[0]
  const keeper = m.agents.find((x) => x.team !== a.team && x.slot === 'GK')
  Object.assign(a, { x: 10, y: m.teams[a.team].dir < 0 ? 4.5 : 20.5 })
  const chance = (oneOnOne) => {
    keeper.p.attrs = { ...keeper.p.attrs, oneOnOne }
    return counterShotChance(m, a, '1v0')
  }
  assert.ok(chance(70) > 0.45 && chance(70) > chance(95) + 0.05)
  assert.ok(counterShotChance(m, a, '1v0') > counterShotChance(m, a, '3v2'))
})

test('עבירה מאחור של מגן רודף: פנדל בתוך 6 מטר, הרחקה מחוץ לו', () => {
  const foul = (d) => {
    const { m } = steal(11, 1)
    const h = m.counter.runners[0]
    const def = field(m, 1 - h.team)[0]
    const up = m.teams[h.team].dir < 0
    m.gain(h)
    for (const a of field(m, 1 - h.team)) a.y = up ? 22 : 3
    Object.assign(h, { x: 10, y: up ? d : 25 - d })
    Object.assign(def, { x: 10.5, y: up ? d + 0.9 : 25 - d - 0.9 })
    m.counter.type = '1v0'
    m.ball.protectedUntil = 0
    m.ball.decisionT = 0
    m.rng.chance = () => true
    m.updateBall()
    return { m, def }
  }
  const inside = foul(5.5)
  assert.equal(inside.m.phase, 'penalty')
  assert.equal(inside.m.counter, null)
  const outside = foul(8)
  assert.equal(outside.def.state, 'excluded')
  assert.equal(outside.m.counter, null)
})

test('הסיכוי למתפרצת: טקטיקה, מהירות, עייפות ומסירת היציאה', () => {
  const odds = (change = () => {}, cause = 'steal', home = {}, away = {}) => {
    const { m, winner } = steal(21)
    m.setTactics(winner.team, { ...DEFAULT_TACTICS, defense: ['zone'], ...home })
    m.setTactics(1 - winner.team, { ...DEFAULT_TACTICS, defense: ['zone'], ...away })
    const all = m.agents.map((a) => a.p)
    for (const p of all) p.attrs = { ...p.attrs }
    const by = cause === 'save' ? m.agents.find((a) => a.team === winner.team && a.slot === 'GK') : winner
    const mine = field(m, winner.team).map((a) => a.p)
    const theirs = field(m, 1 - winner.team).map((a) => a.p)
    change({ by: by.p, mine, theirs })
    return counterOdds(m, by, cause)
  }
  const base = odds()
  assert.ok(base > 0.02 && base < 0.3)
  assert.ok(odds(undefined, 'steal', { attack: ['counter'] }) > base * 1.3)
  assert.ok(odds(undefined, 'steal', {}, { defense: ['press'] }) > base * 1.3)
  assert.ok(odds(undefined, 'steal', {}, { defense: ['retreat'] }) < base * 0.5)
  assert.ok(odds(({ mine }) => mine.forEach((p) => (p.attrs.speed = Math.min(99, p.attrs.speed + 15)))) > base * 1.1)
  assert.ok(odds(({ mine }) => mine.forEach((p) => (p.stamina = 25))) < base * 0.8)
  assert.ok(odds(({ theirs }) => theirs.forEach((p) => (p.stamina = 25))) > base * 1.2)
  const outlet = (v) => odds(({ by }) => (by.attrs.outlet = v), 'save')
  assert.ok(outlet(90) > outlet(50) * 1.5)
})

test('ספרינט במתפרצת שורף יותר כושר', () => {
  const { m } = steal(31, 2)
  const a = m.counter.runners[0]
  const burn = () => {
    a.p.stamina = 90
    drainAgent(m, a, 1, 1)
    return 90 - a.p.stamina
  }
  const sprint = burn()
  m.counter = null
  assert.ok(sprint > burn() * 1.5)
})

test('עבירה רגילה: זריקה ישירה רק מחוץ ל-6 מטר, ובתוכו חייבים למסור', () => {
  const spots = { direct: [], shots: [] }
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const m = match(seed)
    const { startShot } = m
    m.startShot = function (shooter, q, options = {}) {
      if (options.direct) spots.direct.push(depth(m, shooter))
      assert.ok(options.isPenalty || !m.ball.mustPass, 'לא זורקים לפני מסירה')
      return startShot.call(this, shooter, q, options)
    }
    while (m.phase !== 'finished') m.step()
    assert.equal(m.events.filter((e) => e.type === 'direct').length, spots.direct.length)
    spots.shots.push(...spots.direct.splice(0))
  }
  assert.ok(spots.shots.length > 5 && spots.shots.every((d) => d >= DIST.six))

  const { m } = steal(41)
  const h = m.ball.holder
  m.ball.mustPass = true
  m.shotClock = 1 // גם בסוף השעון מוסרים ולא זורקים
  Object.assign(h, { x: 10, y: m.teams[h.team].dir < 0 ? 3 : 22 })
  decide(m, h)
  assert.notEqual(m.ball.mode, 'shot')
  m.gain(field(m, h.team).find((a) => a !== h))
  assert.equal(m.ball.mustPass, false)
})

test('איזון: 1 עד 4 מתפרצות לקבוצה בממוצע, 10-12 שערים ו-7-10 חטיפות', () => {
  const ids = Object.keys(career.clubs)
  const teams = Array.from({ length: 48 }, (_, i) => {
    const m = new MatchEngine({ home: side(ids[i]), away: side(ids[i + 8]), seed: 300 + i })
    while (m.phase !== 'finished') m.step()
    return m.teams
  }).flat()
  const mean = (f) => teams.reduce((s, t) => s + f(t), 0) / teams.length
  const [counters, goals, steals] = [mean((t) => t.stats.counters), mean((t) => t.score), mean((t) => t.stats.steals)]
  assert.ok(counters > 1 && counters < 4, `מתפרצות ${counters}`)
  assert.ok(goals > 9.5 && goals < 12.5, `שערים ${goals}`)
  assert.ok(steals > 7 && steals < 10, `חטיפות ${steals}`)
  assert.ok(teams.every((t) => t.stats.counterGoals <= t.stats.counters))
})
