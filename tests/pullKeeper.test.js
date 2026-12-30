// שליפת שוער: מתי מותר, איך הוא נספר ושוחה, שער ריק, ביטול אוטומטי ומאמן היריב
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_TACTICS } from '../src/data/tactics.js'
import { createUserMatch } from '../src/engine/createMatch.js'
import { goalChance } from '../src/engine/decisions.js'
import { MatchEngine } from '../src/engine/matchEngine.js'
import { fieldAdvantage, keeperUp, manAdvantage, toAttack } from '../src/engine/movement.js'
import { emptyChance } from '../src/engine/pullKeeper.js'
import { DT, PULL } from '../src/engine/rules.js'
import { autoLineup } from '../src/world/lineup.js'
import { squadOf } from '../src/world/squads.js'
import { kickoff, make } from './helpers.js'

const career = kickoff(make({ seed: 9 }))
const side = (id, more) => {
  const players = squadOf(career, id).map((p) => ({ ...p, sharpness: 80 }))
  return { club: career.clubs[id], players, lineup: autoLineup(players), tactics: { ...DEFAULT_TACTICS }, lockTactics: true, ...more }
}
const at = (m, team, slot) => m.agents.find((a) => a.team === team && a.slot === slot)
const depth = (m, a) => toAttack(m.teams[a.team], a.x, a.y).d
const lines = (m) => m.events.map((e) => e.type)

// רבע רביעי, הקבוצה 0 בפיגור ומחזיקה בכדור
function late({ clock = 90, score = [7, 8], seed = 1, more, ...options } = {}) {
  const m = new MatchEngine({ home: side('hun-4', more), away: side('hun-5', more), seed, userTeam: 0, ...options })
  m.autoPenalty = true
  while (m.phase !== 'live') m.step()
  Object.assign(m, { quarter: 4, clock })
  m.teams.forEach((t, i) => Object.assign(t, { score: score[i], quarters: [score[i], 0, 0, 0] }))
  m.gain(at(m, 0, 'CB'))
  return m
}
// ההתקפה נשארת אצל הקבוצה 0, בלי זריקות ואיבודים
function hold(m, seconds, check) {
  for (let i = 0; i < seconds / DT; i++) {
    Object.assign(m.ball, { decisionT: 9 })
    m.shotClock = 20
    m.step()
    check?.()
  }
}

test('מתי מותר: רבע 4, עד 2:00, בפיגור 1-3. ביטול תמיד', () => {
  const ok = (o) => late(o).snapshot().teams[0].pull.can
  assert.ok(ok({ clock: 120 }) && ok({ score: [5, 8] }) && ok({ clock: 5 }))
  assert.ok(!ok({ clock: 121 }) && !ok({ score: [8, 8] }) && !ok({ score: [9, 8] }) && !ok({ score: [4, 8] }))
  const m = late()
  m.quarter = 3
  assert.equal(m.setPull(0, true), false)
  m.quarter = 4
  assert.equal(m.setPull(1, true), false) // המובילה
  assert.ok(m.setPull(0, true))
  assert.equal(m.setPull(0, true), false)
  assert.ok(m.setPull(0, false))
  assert.deepEqual(lines(m).slice(-2), ['pullOn', 'pullOff'])
})

test('בהתקפה: השוער נספר מקו החצי, מתייצב בקשת, וההגנה מתכנסת', () => {
  const m = late()
  m.setPull(0, true)
  assert.equal(manAdvantage(m, 0), 0)
  let counted = null
  hold(m, 16, () => {
    if (keeperUp(m, 0) && counted === null) counted = depth(m, at(m, 0, 'GK'))
  })
  assert.ok(counted > 12 && counted <= 12.6, `${counted}`)
  assert.deepEqual([manAdvantage(m, 0), manAdvantage(m, 1), fieldAdvantage(m, 0)], [1, -1, 0])
  const d = depth(m, at(m, 0, 'GK'))
  assert.ok(d > 5 && d < 7.2, `${d}`)
  assert.ok(m.teams[0].exposed)
  const chance = goalChance(m, at(m, 0, 'GK'))
  assert.ok(chance > 0.02 && chance < 0.88, `${chance}`)
  const { pull } = m.snapshot().teams[0]
  assert.deepEqual(pull, { on: true, can: true, up: true, exposed: true })
})

test('עם מורחק: 7 על 5 כשהיריבה בחוץ, ו-6 על 6 בלי חור בקשת כשהמורחק שלי', () => {
  for (const [team, adv] of [[1, 2], [0, 0]]) {
    for (const slot of ['LW', 'RD', 'CF']) {
      const m = late()
      m.setPull(0, true)
      hold(m, 14)
      const out = at(m, team, slot)
      Object.assign(out, { state: 'excluded', timer: 99 })
      m.gain(at(m, 0, slot === 'LD' ? 'CB' : 'LD'))
      hold(m, 8, () => {
        out.timer = 99
        assert.ok(m.agents.every((a) => Number.isFinite(a.x) && Number.isFinite(a.y)))
      })
      assert.equal(manAdvantage(m, 0), adv)
      const mine = m.agents.filter((a) => a.team === 0 && a.state === 'play')
      assert.equal(mine.filter((a) => depth(m, a) < 9.5).length, team ? 7 : 6)
      for (const a of mine) for (const b of mine) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 1.2, `${team} ${slot}: ${a.slot} ${b.slot}`)
      assert.equal(m.snapshot().teams[0].stats.powerPlays, 0) // רק הרחקה אמיתית נספרת
    }
  }
})

test('אחרי פסק זמן: השוער ממשיך מקו החצי ישר לקשת, ולא חוזר לשער', () => {
  for (const early of [true, false]) {
    for (const out of [null, 1, 0]) {
      const m = late({ seed: 3 })
      if (early) m.setPull(0, true)
      if (out !== null) Object.assign(at(m, out, 'LW'), { state: 'excluded', timer: 20 })
      m.requestTimeout(0)
      while (m.awaiting !== 'timeout') m.step()
      if (!early) assert.ok(m.setPull(0, true)) // נבחר בחלונית עצמה
      m.resume(null)
      const keeper = at(m, 0, 'GK')
      assert.equal(m.ball.holder, keeper)
      let last = depth(m, keeper)
      assert.ok(last < 13.2 && keeperUp(m, 0), `${last}`)
      let passed = false
      for (let i = 0; i < 6 / DT; i++) {
        if (m.ball.mode === 'held' && m.ball.holder !== keeper) {
          passed = true
          m.ball.decisionT = 9
        }
        m.step()
        if (m.possession !== 0 || m.phase !== 'live') break
        const d = depth(m, keeper)
        assert.ok(d < last + 0.12, `נסוג מ-${last} ל-${d}`)
        last = Math.min(last, d)
      }
      assert.ok(passed && last < 7.5, `${passed} ${last}`)
    }
  }
})

test('איבוד כדור: השער ריק עד שהשוער חוזר, גם אם ביטלו, ואז נסגר', () => {
  const m = late()
  m.setPull(0, true)
  hold(m, 14)
  m.setPull(0, false)
  m.stealFrom(at(m, 1, 'CB'), at(m, 0, 'CB'))
  assert.ok(m.teams[0].exposed && !keeperUp(m, 0))
  const { exposed, up } = m.snapshot().teams[0].pull
  assert.deepEqual([exposed, up], [true, false])
  let t = 0
  while (m.teams[0].exposed && t < 20) {
    m.ball.protectedUntil = Infinity
    m.ball.mustPass = true // בלי זריקה, כדי למדוד את החזרה
    m.ball.decisionT = 9
    m.step()
    t += DT
  }
  assert.ok(t > 4 && t < 14, `${t}`)
  assert.equal(depth(m, at(m, 0, 'GK')) > 20, true)
})

test('שער ריק: היריבה זורקת מרחוק, גם השוער שלה, והשער לא נזקף לשוער', () => {
  const seen = { goal: 0, miss: 0, keeper: 0 }
  for (let seed = 1; seed <= 60; seed++) {
    const m = late({ seed })
    m.setPull(0, true)
    hold(m, 14)
    const by = at(m, 1, seed % 3 ? 'CB' : 'GK')
    m.gain(by, { cause: 'steal' })
    const before = at(m, 0, 'GK').p.stats.conceded
    const from = m.events.length
    while (m.teams[0].exposed && m.phase === 'live' && m.possession === 1) m.step()
    const types = lines(m).slice(from)
    if (types.includes('goalEmpty')) {
      seen.goal++
      assert.equal(m.teams[1].stats.emptyGoals, 1)
      assert.equal(at(m, 0, 'GK').p.stats.conceded, before)
      assert.ok(m.teams[0].pull, 'בפיגור 2 עדיין מותר')
    }
    if (types.includes('emptyMiss')) {
      seen.miss++
      assert.equal(m.ball.only ?? 0, 0) // רק המתגוננת אוספת
      for (let i = 0; i < 200 && m.ball.mode === 'loose'; i++) m.step()
      if (m.phase === 'live') assert.equal(m.possession, 0)
    }
    if (seed % 3 === 0 && types.includes('emptyShot')) seen.keeper++
  }
  assert.ok(seen.goal > 8 && seen.miss > 4 && seen.keeper > 1, JSON.stringify(seen))
  const m = late()
  const cb = at(m, 0, 'CB')
  const chances = [20, 12, 6].map((d) => {
    Object.assign(cb, m.teams[0].dir < 0 ? { x: 10, y: d } : { x: 10, y: 25 - d })
    for (const a of m.agents) if (a.team === 1) a.x = 1
    return emptyChance(m, cb)
  })
  assert.ok(chances[0] < chances[1] && chances[1] < chances[2] && chances[0] > 0.2, `${chances}`)
})

test('ביטול אוטומטי: שוויון, יתרון ופער של 4, עם הודעה. שער שמשאיר בפיגור לא מבטל', () => {
  const score = (m, team) => m.scoreGoal({ by: at(m, team, 'LD'), keeper: at(m, 1 - team, 'GK'), assist: null })
  for (const [start, team, on, line] of [[[7, 8], 0, false, 'pullAuto'], [[6, 8], 0, true, null], [[7, 8], 1, true, null], [[5, 8], 1, false, 'pullLost']]) {
    const m = late({ score: start })
    m.setPull(0, true)
    score(m, team)
    assert.equal(m.teams[0].pull, on, `${start} ${team}`)
    assert.equal(lines(m).at(-1) === line, Boolean(line))
  }
})

test('פנדל נגד: השוער עומד בשער. בדו-קרב אין שליפה', () => {
  const m = late()
  m.setPull(0, true)
  hold(m, 14)
  m.gain(at(m, 1, 'CF'))
  m.callPenalty(at(m, 0, 'CB'), at(m, 1, 'CF'))
  while (m.ball.mode !== 'shot') m.step()
  assert.ok(depth(m, at(m, 0, 'GK')) > 23 && !m.teams[0].exposed && !m.ball.flight.empty)
  const k = late({ knockout: true, score: [7, 8] })
  k.setPull(0, true)
  k.teams[0].score = 8
  k.endQuarter()
  assert.ok(k.shootout && !k.teams[0].pull && !k.snapshot().teams[0].pull.can)
})

test('מאמן היריב: בפיגור 1-2, מ-1:00 במשחק גדול ומ-0:45 בליגה', () => {
  const pulls = (score, clock, big) => {
    const m = late({ score, clock, big, more: { lockTactics: false } })
    for (let i = 0; i < 2 / DT && m.phase === 'live'; i++) {
      m.coachTimer = 0
      m.ball.decisionT = 9
      m.step()
    }
    return m.teams[1].pull
  }
  assert.ok(pulls([8, 7], 58, true) && pulls([8, 6], 58, true) && pulls([8, 7], 44, false))
  assert.ok(!pulls([8, 7], 58, false) && !pulls([8, 7], 70, true) && !pulls([8, 5], 40, true) && !pulls([7, 7], 40, true))
  assert.equal(createUserMatch(career).big, false)
  const cup = career.fixtures.find((f) => f.comp === 'cup' && [f.home, f.away].includes(career.clubId))
  if (cup) assert.equal(createUserMatch({ ...career, date: cup.date }).big, true)
})

test('סיומים אמיתיים: כל משחק מסתיים, והספירות מסתדרות גם עם שערים ריקים', () => {
  let empty = 0
  for (let seed = 1; seed <= 60; seed++) {
    const m = late({ seed, clock: PULL.window, score: [6 + (seed % 2), 8], more: { lockTactics: false } })
    m.goals = []
    for (let i = 0; i < 20000 && m.phase !== 'finished'; i++) {
      if (m.awaiting) m.resume()
      if (!m.teams[0].pull) m.setPull(0, true)
      m.step()
      for (const a of m.agents) assert.ok(Number.isFinite(a.x + a.y + a.p.stamina), `${a.slot}`)
    }
    assert.equal(m.phase, 'finished')
    m.teams.forEach((t, i) => {
      const rival = m.teams[1 - i]
      empty += t.stats.emptyGoals
      const conceded = rival.roster.reduce((s, p) => s + p.stats.conceded, 0)
      assert.ok(conceded + t.stats.emptyGoals <= t.score)
      assert.equal(m.goals.filter((g) => g.team === i && g.kind === 'empty').length, t.stats.emptyGoals)
    })
  }
  assert.ok(empty > 15, `${empty}`)
})
