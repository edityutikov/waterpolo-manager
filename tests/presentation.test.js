import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { avatarOf } from '../src/art/avatar.js'
import { crestOf, initialsOf, inkOn } from '../src/art/crest.js'
import { soundsFor } from '../src/audio/matchSounds.js'
import { CLUBS } from '../src/data/clubs.js'
import { createUserMatch } from '../src/engine/createMatch.js'
import { DT, GAME_SPEED, POOL } from '../src/engine/rules.js'
import { createProjection } from '../src/render/projection.js'
import { REFEREE_HEIGHT, SIGNAL_SECONDS, SPEED, createReferees, refereeTargets } from '../src/render/referees.js'
import { make, kickoff } from './helpers.js'

test('היטל הבריכה: הכול בתוך המסך, לרוחב, ובלי שיקוף', () => {
  for (const [w, h] of [[590, 318], [652, 358], [560, 258], [1056, 828]]) {
    const v = createProjection(w, h)
    for (const y of [-1.1, POOL.L + 1.1]) assert.ok(v.X(y) >= 0 && v.X(y) <= w, `שער בתוך ${w}x${h}`)
    for (const x of [0, POOL.W]) assert.ok(v.Y(x) >= 0 && v.Y(x) <= h, `שפה בתוך ${w}x${h}`)
    assert.ok(v.X(POOL.L) - v.X(0) > v.Y(0) - v.Y(POOL.W), 'הבריכה רחבה מגובהה')
    assert.ok(v.sy / v.sx >= 0.6 - 1e-9 && v.sy / v.sx <= 0.92 + 1e-9)
    // מי שתוקף לכיוון y=0 שוחה שמאלה, וימינו (x גדול) נמצא למעלה: סיבוב ולא שיקוף
    assert.ok(v.X(2) < v.X(20) && v.Y(18) < v.Y(2))
    assert.ok(v.Y(10, 1) < v.Y(10), 'גובה מעל המים מצויר למעלה')
  }
})

test('הבריכה ממלאת את רוחב האזור שלה בגדלי הטלפון', () => {
  for (const [w, h] of [[590, 318], [652, 358]]) {
    const v = createProjection(w, h)
    assert.ok((POOL.L + 2.2) * v.sx > w * 0.9)
  }
})

test('סמלים: 64 שונים, קבועים, ולא תלויים ביוקרה המשתנה', () => {
  const key = (c) => [c.shield, c.pattern, c.charge].join()
  assert.equal(CLUBS.length, 64)
  assert.equal(new Set(CLUBS.map((c) => key(crestOf(c)))).size, 64)
  for (const club of CLUBS) {
    const crest = crestOf(club)
    assert.deepEqual(crestOf({ ...club, prestige: 10 }), crest)
    assert.match(crest.initials, /^[\u05d0-\u05eaA-Z]{1,4}$/, club.name)
  }
  assert.equal(crestOf(CLUBS.find((c) => c.prestige >= 95)).stars, 3)
})

test('ראשי תיבות: מילות מועדון מושמטות, לועזית נשמרת, ושם חריג לא מפיל', () => {
  assert.equal(initialsOf('BVSC'), 'BVSC')
  assert.equal(initialsOf('גבעת חיים'), 'גח')
  assert.equal(initialsOf('מכבי חיפה'), 'חי')
  assert.equal(initialsOf('הפועל'), 'הפ')
  assert.equal(initialsOf('אס"א ת"א'), 'את')
  assert.equal(initialsOf('הכוכב האדום'), 'כא')
  assert.equal(initialsOf('  "" '), '?')
  assert.equal(inkOn('#ffffff'), '#071723')
  assert.equal(inkOn('#111827'), '#ffffff')
})

test('פורטרטים: קבועים לשחקן, מגוונים, ומזדקנים בלי להחליף פנים', () => {
  const players = Object.values(make().players)
  const faces = players.map((p) => avatarOf(p))
  assert.deepEqual(avatarOf(players[0]), faces[0])
  assert.ok(new Set(faces.map((f) => JSON.stringify(f))).size > players.length * 0.99)
  for (const p of players.slice(0, 50)) {
    const young = avatarOf({ ...p, age: 18 })
    const old = avatarOf({ ...p, age: 38 })
    for (const k of ['skin', 'hair', 'eyes', 'width', 'jaw', 'nose']) assert.equal(young[k], old[k])
    assert.equal(young.grey, 0)
    assert.equal(old.lines, 2)
  }
})

test('צלילי המשחק: משרוקית, צופר, תשואות והתזה', () => {
  const names = (events, fx = []) => soundsFor(events.map((e) => ({ team: null, ...e })), fx, 0).map(([n]) => n)
  assert.deepEqual(names([{ type: 'start' }]), ['whistle'])
  assert.deepEqual(names([{ type: 'exclusion' }]), ['whistle'])
  assert.deepEqual(names([{ type: 'penalty' }]), ['whistle'])
  assert.deepEqual(names([{ type: 'shotClock' }]), ['horn'])
  assert.deepEqual(names([{ type: 'quarterEnd' }]), ['horn'])
  assert.deepEqual(names([{ type: 'steal' }]), [])
  assert.deepEqual(names([], [{ type: 'foul', size: 1 }]), []) // עבירה רגילה שקטה: רק השופט מסמן
  assert.deepEqual(soundsFor([{ type: 'goalFar', team: 0 }], [], 0)[1], ['crowd', { happy: true }])
  assert.deepEqual(soundsFor([{ type: 'goal', team: 1 }], [], 0)[1], ['crowd', { happy: false }])
  const fx = [{ type: 'splash', size: 0.5 }, { type: 'goal', size: 1.6 }, { type: 'whistle', size: 1 }]
  assert.deepEqual(soundsFor([], fx, 0), [['splash', { size: 1.6 }]])
})

test('במשחק מלא נשמעים כל סוגי הצלילים, ומספר התשואות שווה למספר השערים', () => {
  const m = createUserMatch(kickoff(make()))
  const heard = {}
  let seen = 0
  for (let i = 0; i < 60000 && m.phase !== 'finished'; i++) {
    if (m.awaiting) m.resume()
    m.step()
    for (const [name] of soundsFor(m.events.slice(seen), m.fx.splice(0), m.userTeam)) heard[name] = (heard[name] ?? 0) + 1
    seen = m.events.length
  }
  assert.equal(m.phase, 'finished')
  assert.equal(heard.crowd, m.teams[0].score + m.teams[1].score)
  assert.ok(heard.whistle > heard.crowd && heard.horn >= 4 && heard.splash > 20)
})

test('השתקה נשמרת ב-localStorage, ובלי מגע ראשון לא מושמע כלום', async () => {
  const data = new Map([['wpm-muted', '1']])
  globalThis.localStorage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }
  const sound = await import('../src/audio/sound.js?fresh')
  assert.equal(sound.isMuted(), true)
  let calls = 0
  const off = sound.subscribeMuted(() => calls++)
  sound.setMuted(false)
  assert.equal(data.get('wpm-muted'), '0')
  assert.equal(calls, 1)
  off()
  sound.play('whistle') // אין AudioContext: לא נזרקת שגיאה
  sound.unlock()
  delete globalThis.localStorage
})

test('manifest: עברית, רוחב, נתיבים יחסיים ואייקונים בגודל המוצהר', () => {
  const root = new URL('../public/', import.meta.url)
  const m = JSON.parse(readFileSync(new URL('manifest.webmanifest', root), 'utf8'))
  assert.equal(m.name, "מנג'ר כדורמים")
  assert.deepEqual([m.display, m.orientation, m.lang, m.dir], ['standalone', 'landscape', 'he', 'rtl'])
  assert.deepEqual([m.start_url, m.scope], ['./', './'])
  assert.ok(m.icons.some((i) => i.purpose === 'maskable'))
  for (const icon of m.icons) {
    assert.ok(!icon.src.startsWith('/'), 'נתיב מוחלט נשבר בתת-תיקייה')
    const png = readFileSync(new URL(icon.src, root))
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, icon.sizes)
  }
})

const fakeEngine = (y, possession, dir = -1) => ({ ball: { x: 10, y }, possession, teams: [{ dir }, { dir: -dir }] })

test('שופטים: מוביל לפני הכדור ואחורי מאחוריו, והתפקידים מתחלפים עם כיוון ההתקפה', () => {
  assert.deepEqual(refereeTargets(fakeEngine(12, null)), [12, 12])
  const up = refereeTargets(fakeEngine(12, 0)) // תוקפים לכיוון y=0: העליון מוביל
  assert.deepEqual(up, [9, 17])
  const down = refereeTargets(fakeEngine(12, 1)) // כיוון הפוך: התחתון מוביל
  assert.deepEqual(down, [7, 15])
  for (const t of [refereeTargets(fakeEngine(0, 0)), refereeTargets(fakeEngine(POOL.L, 1))]) assert.ok(t.every((y) => y >= 1 && y <= POOL.L - 1))
})

test('שופטים: מחוץ למים, זזים בצורה חלקה, והקרוב לאירוע עוצר לרגע', () => {
  const refs = createReferees(false)
  const [top, bottom] = refs.refs
  assert.ok(top.x > POOL.W && bottom.x < 0)
  const engine = fakeEngine(2, 0)
  const tick = (now, fx = []) => refs.update(engine, fx, now, now)
  tick(0)
  let before = top.y
  for (let t = 0.05; t < 2.4; t += 0.05) {
    tick(t)
    assert.ok(Math.abs(top.y - before) <= SPEED * 0.05 + 1e-9, 'בלי קפיצות')
    before = top.y
  }
  assert.ok(top.y < POOL.L / 2)
  tick(2.4, [{ type: 'whistle', x: 18, y: 5 }]) // ליד הדופן העליונה
  assert.ok(top.until === 2.4 + SIGNAL_SECONDS && bottom.until === 0)
  const stopped = top.y
  tick(2.5)
  assert.equal(top.y, stopped)
  tick(2.6, [{ type: 'splash', x: 1, y: 5 }])
  assert.equal(bottom.until, 0)
  tick(2.7, [{ type: 'foul', x: 1, y: 5 }])
  assert.ok(bottom.until > 2.7)
  for (let t = 2.8; t < 5; t += 0.05) tick(t)
  assert.ok(top.y < stopped)
})

test('שופטים: מואצים ומושהים עם שעון המשחק, ולא נתקעים בסימון כשהמשחק מתרחק', () => {
  const run = (rate) => {
    const refs = createReferees(false)
    for (let now = 0; now <= 1.001; now += 1 / 60) refs.update(fakeEngine(2, 0), [], now, now * rate)
    return POOL.L / 2 - refs.refs[0].y
  }
  assert.equal(run(0), 0)
  assert.ok(run(3) > run(1) * 1.8 && run(12) > 9, `${run(1)} ${run(3)} ${run(12)}`)
  const refs = createReferees(false)
  refs.update(fakeEngine(12.5, null), [], 0, 0)
  refs.update(fakeEngine(1, 0), [{ type: 'whistle', x: 18, y: 12 }], 0.02, 0.05)
  const before = refs.refs[0].y
  refs.update(fakeEngine(1, 0), [], 0.1, 0.3)
  assert.ok(refs.refs[0].until > 0.1 && refs.refs[0].y < before)
})

test('שופטים: אחרי שער שניהם חוזרים לקו האמצע לפני שהמשחק נפתח מחדש', () => {
  assert.deepEqual(refereeTargets({ ...fakeEngine(1, 0), phase: 'goal' }), [POOL.L / 2, POOL.L / 2])
  const m = createUserMatch(kickoff(make()))
  const refs = createReferees(false)
  let goals = 0
  let started = null
  for (let i = 0; goals < 6 && i < 60000 && m.phase !== 'finished'; i++) {
    if (m.awaiting) m.resume()
    const was = m.phase
    m.step()
    const time = i * DT
    if (was === 'goal' && m.phase === 'live' && started) {
      goals++
      for (const [k, r] of refs.refs.entries()) {
        assert.ok(Math.abs(r.y - POOL.L / 2) < 1, `שופט ${k}: ${r.y}`)
        assert.ok(r.walk > started[k] || Math.abs(r.y - POOL.L / 2) < 0.1) // הולך, לא קופץ
      }
    }
    if (was !== 'goal' && m.phase === 'goal') started = refs.refs.map((r) => r.walk)
    refs.update(m, m.fx.splice(0), time / GAME_SPEED, time)
  }
  assert.equal(goals, 6)
})

test('שופטים: במתפרצת המוביל רץ עם הרץ הראשון, ובמשחק שלם הוא לא מפגר אחרי הכדור', () => {
  const counter = { runners: [{ y: 14 }, { y: 9 }] }
  assert.deepEqual(refereeTargets({ ...fakeEngine(18, 0), counter }), [7.5, 23])
  assert.deepEqual(refereeTargets({ ...fakeEngine(6, 1), counter }), [1, 15.5])
  for (const speed of [1, 4]) {
    const m = createUserMatch(kickoff(make()))
    const refs = createReferees(false)
    const steps = Math.round((GAME_SPEED * speed) / 60 / DT * 100) / 100 // צעדי מנוע לפריים
    let owed = 0
    let far = 0
    let frames = 0
    for (let i = 0; m.phase !== 'finished' && i < 60000; i++) {
      for (owed += steps; owed >= 1; owed--) {
        if (m.awaiting) m.resume()
        m.step()
      }
      refs.update(m, m.fx.splice(0), i / 60, m.time)
      if (m.phase !== 'live') continue
      frames++
      // אף שופט לא קרוב לכדור
      if (Math.min(...refs.refs.map((r) => Math.abs(r.y - m.ball.y))) > 7) far++
    }
    assert.ok(frames > 1000 && far / frames < 0.03, `x${speed}: ${far}/${frames}`)
  }
})

test('המנוע מסמן גם עבירה רגילה, והשופטים נשארים בתוך המסך', () => {
  const m = createUserMatch(kickoff(make()))
  let fouls = 0
  for (let i = 0; i < 60000 && m.phase !== 'finished'; i++) {
    if (m.awaiting) m.resume()
    m.step()
    fouls += m.fx.splice(0).filter((f) => f.type === 'foul').length
  }
  assert.ok(fouls > 0)
  for (const [w, h] of [[590, 318], [560, 258], [1056, 828]]) {
    const v = createProjection(w, h)
    for (const ref of createReferees(false).refs) {
      const feet = v.Y(ref.x)
      assert.ok(feet - REFEREE_HEIGHT * v.unit >= 0 && feet <= h, `שופט בתוך ${w}x${h}`)
    }
  }
})
