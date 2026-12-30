// סבב 1.6: פתיחה אחרי פסק זמן, שיחות מאמן, בחירת זורק בפנדל וסדר הזורקים בדו-קרב
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_TACTICS } from '../src/data/tactics.js'
import { TALKS } from '../src/data/talks.js'
import { MatchEngine } from '../src/engine/matchEngine.js'
import { bestOrder, legalOrder, penaltyChance, shotLevel } from '../src/engine/penalties.js'
import { DT, POOL, RULES } from '../src/engine/rules.js'
import { moodOf, refreshMind } from '../src/engine/talks.js'
import { createCareer } from '../src/world/generateWorld.js'
import { autoLineup } from '../src/world/lineup.js'
import { squadOf } from '../src/world/squads.js'

const career = createCareer({ seed: 9, managerName: 'x', clubId: 'isr-1' })
const side = (id) => {
  const players = squadOf(career, id)
  return { club: career.clubs[id], players, lineup: autoLineup(players), tactics: { ...DEFAULT_TACTICS }, captainId: career.captains[id] }
}
const match = (seed = 1, more = {}) => new MatchEngine({ home: side('hun-1'), away: side('hun-2'), seed, userTeam: 0, ...more })
const until = (m, done, max = 60000) => {
  for (let i = 0; i < max && !done(); i++) m.step()
  assert.ok(done(), 'לא הגענו למצב')
}
const held = (m) => m.phase === 'live' && m.ball.mode === 'held' && m.ball.holder.slot !== 'GK'
function live(seed, more) {
  const m = match(seed, more)
  m.autoPenalty = true
  until(m, () => held(m))
  return m
}
const inWater = (m, team) => m.agents.filter((a) => a.team === team)
const at = (m, team, slot) => m.agents.find((a) => a.team === team && a.slot === slot)
const player = (m, id) => m.teams.flatMap((t) => t.roster).find((p) => p.id === id)

// פסק זמן של קבוצה, עד הרגע שלפני החזרה למים
function timeout(m, team) {
  m.gain(at(m, team, 'CB'))
  m.shotClock = 17
  assert.ok(m.requestTimeout(team))
  until(m, () => m.phase === 'timeout')
}

for (const team of [0, 1]) {
  for (const extra of [false, true]) {
    test(`פסק זמן של ${team ? 'היריבה' : 'המשתמש'}${extra ? ' ב-6 על 5' : ''}: השעונים עומדים, כולם במקום, והשוער מוציא מאמצע המגרש`, () => {
      const m = live(3)
      if (extra) {
        if (m.possession !== team) m.gain(at(m, team, 'CB'))
        m.callExclusion(at(m, 1 - team, 'LW'), at(m, team, 'CB'))
        until(m, () => m.phase === 'live')
      }
      timeout(m, team)
      const out = m.agents.find((a) => a.state === 'excluded')
      assert.equal(Boolean(out), extra)
      const before = [m.clock, m.shotClock, out?.timer]
      if (team === 0) {
        until(m, () => m.awaiting === 'timeout')
        m.resume('outside')
      } else until(m, () => m.phase === 'live')
      // שום שעון לא איבד יותר מהצעד הראשון של המשחק החי
      const lost = [m.clock, m.shotClock, out?.timer].map((v, i) => (before[i] ?? 0) - (v ?? 0))
      assert.ok(lost.every((d) => d >= 0 && d <= DT + 1e-9), `${lost}`)
      const keeper = at(m, team, 'GK')
      assert.equal(m.ball.holder, keeper)
      assert.ok(Math.abs(keeper.y - POOL.L / 2) < 1.2, `שוער ב-${keeper.y}`)
      for (const a of m.agents) if (a.state === 'play' && a !== keeper) assert.ok(Math.hypot(a.x - a.tx, a.y - a.ty) < 1, `${a.team} ${a.slot} ${[a.x, a.y, a.tx, a.ty]}`)
      if (out) assert.ok(out.y < 0 || out.y > POOL.L, 'המורחק נשאר באזור ההרחקה')
      // תוך כשנייה המסירה יוצאת לשחקן חוץ, ולא זריקה
      let steps = 0
      while (m.ball.mode === 'held' && m.ball.holder === keeper && steps++ < 100) m.step()
      assert.ok(steps * DT < 1.2, `${steps * DT}`)
      assert.equal(m.ball.mode, 'pass')
      assert.ok((extra ? ['LD', 'RD'] : ['LD', 'RD', 'CB']).includes(m.ball.flight.receiver.slot), m.ball.flight.receiver.slot)
      const goalY = m.teams[team].dir < 0 ? POOL.L : 0
      for (let i = 0; i < 14 / DT && m.phase === 'live' && m.possession === team; i++) m.step()
      assert.ok(Math.abs(keeper.y - goalY) < Math.abs(POOL.L / 2 - goalY) - 1, 'השוער חוזר לשער')
    })
  }
}

test('פסק זמן: מחליפים נכנסים ישר לעמדה, והשוער לא זורק גם כשהשעון נגמר', () => {
  const m = live(5)
  timeout(m, 0)
  until(m, () => m.awaiting === 'timeout')
  const a = at(m, 0, 'LW')
  const fresh = m.bench(m.teams[0]).find((p) => p.position !== 'GK' && p.position !== 'CF')
  if (m.requestSub(0, a.p.id, fresh.id)) assert.equal(at(m, 0, 'LW').p.id, fresh.id)
  m.shotClock = 0.6
  m.resume(null)
  const keeper = at(m, 0, 'GK')
  while (m.phase === 'live' && m.possession === 0) {
    assert.ok(!(m.ball.mode === 'shot' && m.ball.flight?.by === keeper))
    m.step()
  }
})

test('שיחה: צינון משותף במשחק החי, ובעצירה מסר אחד לכולם ומילה אחת אישית', () => {
  const m = live(2)
  const [a, b] = inWater(m, 0).filter((x) => x.slot !== 'GK').map((x) => x.p.id)
  assert.equal(m.talk(0, 'nope'), false)
  assert.equal(m.talk(0, 'praise', m.bench(m.teams[0])[0].id), false) // לא במים
  assert.equal(m.talk(0, 'praise', inWater(m, 1)[1].p.id), false) // לא שלי
  assert.ok(m.talk(0, 'encourage'))
  assert.equal(m.talk(0, 'praise', a), false)
  assert.ok(m.events.some((e) => /^talk/.test(e.type)))
  const { talk } = m.snapshot().teams[0]
  assert.ok(talk.wait === 150 && !talk.stop && ['good', 'meh', 'bad'].includes(talk.last.tone))
  assert.equal(Object.values(talk.last.counts).reduce((x, y) => x + y), inWater(m, 0).length)
  m.gameTime += 150
  assert.ok(m.talk(0, 'praise', a))
  assert.ok(player(m, a).talks.solo && !player(m, b).talks.solo)

  timeout(m, 0)
  assert.equal(m.talk(0, 'calm'), false) // עוד לא התחיל
  until(m, () => m.awaiting === 'timeout')
  assert.ok(m.talk(0, 'calm') && m.talk(0, 'calm', a))
  assert.ok(!m.talk(0, 'calm') && !m.talk(0, 'calm', b))
  assert.ok(player(m, b).talks.team.k > 0)
  assert.ok(m.teams.every((t) => t.roster.every((p) => p.mental >= -10 && p.mental <= 10)))
})

test('שיחה: ההשפעה לפי המסר, רבע ממנה כשהוא לא מתאים, הפוכה כשהוא נכשל, ונגמרת בזמן', () => {
  const m = live(2)
  const p = at(m, 0, 'LW').p
  const mind = (id, good, k) => {
    p.talks = { team: { id, good, k, until: m.gameTime + 90 }, solo: null }
    refreshMind(m)
    return p.mind
  }
  assert.deepEqual([mind('encourage', true, 1).shot, mind('encourage', true, 0.25).shot, mind('encourage', false, 1).shot], [0.05, 0.0125, -0.025])
  assert.ok(mind('push', true, 1).speed > 0 && p.mind.drain > 0 && p.mind.foul < 0)
  assert.ok(mind('push', false, 1).speed < 0 && p.mind.drain > 0) // המחיר נשאר גם בכישלון
  for (const { id } of TALKS) mind(id, true, 1)
  m.gameTime += 91
  refreshMind(m)
  assert.equal(p.talks.team, null)
  assert.ok(p.mind.shot === 0 && p.mind.speed === 0 && p.mind.foul === 0)
})

test('התגובה תלויה במצב: הרגע לשחקן על 2 עבירות עובד, נזיפה במי שמשחק מצוין נכשלת', () => {
  const tones = (id, prepare) => {
    const list = []
    for (let seed = 1; seed <= 12; seed++) {
      const m = live(seed)
      const a = at(m, 0, 'LW')
      prepare(m, a.p)
      assert.ok(m.talk(0, id, a.p.id))
      list.push(m.teams[0].lastTalk.tone)
    }
    return (tone) => list.filter((x) => x === tone).length
  }
  assert.ok(tones('calm', (m, p) => (p.fouls = 2))('good') >= 11)
  assert.ok(tones('scold', (m, p) => Object.assign(p.stats, { goals: 5, shots: 5, seconds: 900 }))('bad') >= 11)
  assert.ok(tones('push', (m, p) => (p.stamina = 25))('bad') >= 8)
})

test('קפטן וניסיון: קפטן במים מרגיע בפיגור, קבוצה בלי קפטן עובדת רגיל', () => {
  const m = live(4)
  const captain = m.teams[0].captainId
  assert.ok(captain)
  m.teams[0].score = 1
  m.teams[1].score = 6
  const p = inWater(m, 0).find((a) => a.p.id !== captain).p
  p.experience = 10
  const form = (captainId) => {
    m.teams[0].captainId = captainId
    refreshMind(m)
    return p.mind.form
  }
  const calm = form(at(m, 0, 'CB').p.id)
  assert.ok(form(null) < calm && form(null) > 0.96 && calm < 1)
  p.experience = 99
  assert.ok(form(null) > 0.999)
  const none = match(7, { home: { ...side('hun-1'), captainId: null } })
  none.autoPenalty = true
  until(none, () => {
    if (none.awaiting) {
      none.talk(0, 'encourage')
      none.snapshot()
      none.resume()
    }
    return none.phase === 'finished'
  })
  assert.equal(none.snapshot().teams[0].captainId, null)
})

test('מאמן היריבה מדבר רק בפסקי זמן ובהפסקות, ובלי הודעות', () => {
  const m = match(6)
  m.autoPenalty = true
  let spoke = 0
  until(m, () => {
    if (m.awaiting) m.resume()
    const mine = m.teams[1].roster.filter((p) => p.talks.team)
    if (mine.length) spoke++
    assert.ok(m.quarter > 1 || m.teams.some((t) => t.timeouts < RULES.TIMEOUTS) || !mine.length)
    return m.phase === 'finished'
  })
  assert.ok(spoke > 0)
  assert.ok(!m.events.some((e) => /^(talk|solo)/.test(e.type)))
})

test('מורל בסוף המשחק: 1 עד 3 נקודות אחרי שיחות טובות, ו-1- אחרי כישלונות', () => {
  assert.deepEqual([-9, -2, 0, 1, 4, 8, 40].map((mood) => moodOf({ mood }) + 0), [-1, 0, 0, 0, 1, 2, 3])
  const m = live(2)
  m.teams[0].roster.forEach((p, i) => (p.mood = i % 2 ? 4 : -8))
  const { players } = m.result()
  assert.ok(m.teams[0].roster.every((p, i) => players[p.id].mood === (i % 2 ? 1 : -1)))
})

// ---------- פנדלים ----------

test('פנדל שלי: המשחק מחכה לבחירה, הנבחר זורק רק מקו 5 המטר, ובלי בחירה זורק המומלץ', () => {
  const run = (pick) => {
    const m = live(1)
    m.autoPenalty = false
    m.callPenalty(at(m, 1, 'LW'), at(m, 0, 'CF'))
    assert.equal(m.awaiting, 'penalty')
    const { takers } = m.snapshot().penalty
    assert.ok(takers.length === 6 && takers.every((p, i) => i === 0 || p.shot <= takers[i - 1].shot))
    const id = pick(takers)
    m.resume(id)
    until(m, () => m.phase !== 'penalty')
    const { flight } = m.ball
    assert.ok(flight.isPenalty)
    const goalY = m.teams[0].dir < 0 ? 0 : POOL.L
    assert.ok(Math.abs(Math.abs(flight.by.y - goalY) - 5) < 0.8, `${flight.by.y}`)
    return [flight.by.p.id, takers]
  }
  const [last, takers] = run((list) => list.at(-1).id)
  assert.equal(last, takers.at(-1).id)
  assert.equal(run(() => null)[0], takers[0].id)
  assert.equal(run(() => 'nobody')[0], takers[0].id)

  const auto = live(1)
  auto.callPenalty(at(auto, 1, 'LW'), at(auto, 0, 'CF'))
  assert.equal(auto.awaiting, null)
  const rival = live(1)
  rival.autoPenalty = false
  rival.callPenalty(at(rival, 0, 'LW'), at(rival, 1, 'CF'))
  assert.equal(rival.awaiting, null) // פנדל של היריבה לא עוצר
})

test('סיכוי בפנדל: העמדה במים לא משנה, וניסיון ומצב מנטלי כן', () => {
  const m = live(1)
  const [shooter, keeper] = [at(m, 0, 'CB').p, at(m, 1, 'GK').p]
  const base = penaltyChance(shooter, keeper)
  assert.ok(base > 0.5 && base < 0.92)
  assert.ok(shotLevel({ ...shooter, experience: 90 }) > shotLevel({ ...shooter, experience: 10 }))
  assert.ok(shotLevel({ ...shooter, mental: 8 }) > shotLevel({ ...shooter, mental: -8 }))
  assert.ok(shotLevel({ ...shooter, stamina: 100 }) > shotLevel({ ...shooter, stamina: 20 }))
})

// משחק נוקאאוט בתיקו, עד המסך של סדר הזורקים
function tied(seed = 4, prepare = () => {}) {
  const m = match(seed, { knockout: true })
  m.autoPenalty = true
  until(m, () => {
    if (m.awaiting) m.resume()
    return m.phase === 'live' && m.quarter === 4 && m.ball.mode === 'held'
  })
  prepare(m)
  m.teams[0].score = m.teams[1].score = 9
  m.clock = 0.05
  until(m, () => m.awaiting === 'shootout')
  return m
}

test('דו-קרב: הסדר והשוער שנבחרו, כולל מהספסל, וגם במוות פתאומי', () => {
  const m = tied()
  const { order: view } = m.snapshot()
  assert.ok(view.size === 5 && view.pool.length > 6 && view.keepers.length === 2)
  const water = new Set(inWater(m, 0).map((a) => a.p.id))
  const bench = view.pool.filter((p) => !water.has(p.id)).slice(0, 2)
  const order = [...bench, ...view.pool.filter((p) => water.has(p.id)).slice(-3)].map((p) => p.id)
  const keeper = view.keepers[1].id
  m.resume({ order, keeper })
  assert.equal(at(m, 0, 'GK').p.id, keeper)
  assert.ok(order.every((id) => inWater(m, 0).some((a) => a.p.id === id)))
  assert.equal(new Set(inWater(m, 0).map((a) => a.p.id)).size, inWater(m, 0).length)
  assert.equal(m.requestSub(0, order[0], view.pool.find((p) => !order.includes(p.id)).id), false)
  const shots = [[], []]
  let last = null
  until(m, () => {
    const f = m.ball.flight
    if (f?.isPenalty && f !== last) {
      last = f
      shots[f.by.team].push(f.by.p.id)
      // מאריכים את הדו-קרב למוות פתאומי
      if (m.shootout.shots[0].length < 7) m.shootout.goals = [0, 0]
    }
    return m.phase === 'finished'
  })
  assert.ok(shots[0].length >= 5)
  shots[0].forEach((id, i) => assert.equal(id, order[i % 5]))
  const rival = bestOrder(m.teams[1]).order
  assert.ok(shots[1].slice(0, 5).every((id) => m.shootout.order[1].includes(id)) && rival.length === 5)
})

test('דו-קרב: פצוע ומי שיצא ב-3 עבירות לא זורקים, ובחירה לא חוקית הופכת להמלצה', () => {
  const m = tied(4, (x) => {
    const [a, b] = x.bench(x.teams[0]).filter((p) => p.position !== 'GK')
    a.hurt = true
    b.fouls = 3
  })
  const team = m.teams[0]
  const { pool } = m.snapshot().order
  assert.ok(pool.every((p) => !p.hurt && p.fouls < 3))
  const best = bestOrder(team)
  const out = team.roster.find((p) => p.hurt).id
  for (const choice of [null, {}, { order: best.order.slice(0, 4) }, { order: [out, ...best.order.slice(1)] }, { order: Array(5).fill(best.order[0]) }, { order: best.order, keeper: 'x' }]) assert.deepEqual(legalOrder(team, choice), best)
})

test('דו-קרב: פחות מ-5 כשירים, והרשימה חוזרת על עצמה', () => {
  const m = tied(4, (x) => {
    const water = new Set(inWater(x, 0).map((a) => a.p))
    for (const p of x.teams[0].roster) if (!water.has(p) && p.position !== 'GK') p.fouls = 3
    for (const slot of ['LW', 'RW', 'CF']) at(x, 0, slot).p.fouls = 3
  })
  assert.equal(m.snapshot().order.size, 3)
  m.resume()
  assert.equal(m.shootout.order[0].length, 3)
  until(m, () => m.phase === 'finished')
  assert.notEqual(...m.result().shootout)
})
