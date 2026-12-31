// מערכי 6 על 5 ו-5 על 6: ברירות מחדל ושמירות, מיקומים במים, טרייד-אוף, תרגול ומאמן היריב
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MAN_DOWN as DOWN_LABELS, MAN_UP as UP_LABELS } from '../src/data/labels.js'
import { DEFAULT_TACTICS, MAN_DOWN_IDS, MAN_UP_IDS } from '../src/data/tactics.js'
import { pickManUp } from '../src/engine/coachAI.js'
import { createUserMatch } from '../src/engine/createMatch.js'
import { goalChance, passSuccess } from '../src/engine/decisions.js'
import { MatchEngine, runHeadless } from '../src/engine/matchEngine.js'
import { POWER_PLAY, manDownOf, toAttack } from '../src/engine/movement.js'
import { BEST_MAN_DOWN, BEST_MAN_UP, MAN_DOWN, MAN_UP } from '../src/engine/rules.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { autoLineup } from '../src/world/lineup.js'
import { squadOf } from '../src/world/squads.js'
import { kickoff, make, valid } from './helpers.js'

const career = kickoff(make({ seed: 7 }))
const side = (id, tactics, more) => {
  const players = squadOf(career, id).map((p) => ({ ...p, sharpness: 80 }))
  return { club: career.clubs[id], players, lineup: autoLineup(players), tactics: { ...DEFAULT_TACTICS, ...tactics }, lockTactics: true, ...more }
}
const at = (m, team, slot) => m.agents.find((a) => a.team === team && a.slot === slot)

// הקבוצה הראשונה בהתקפה מסודרת ביתרון מספרי, אחרי שכולם הגיעו לעמדות
function powerPlay({ manUp = '4-2', manDown = 'zone', out = ['LW'], more, holder = 'LD' } = {}) {
  const m = new MatchEngine({ home: side('hun-4', { manUp }, more), away: side('hun-5', { manDown }), seed: 3 })
  while (m.phase !== 'live') m.step()
  for (const slot of out) Object.assign(at(m, 1, slot), { state: 'excluded', timer: 20 })
  m.gain(at(m, 0, holder))
  Object.assign(m, { timeoutTeam: 0, phase: 'live' })
  // כל אחד במקום, בלי שהמשחק מתקדם
  m.ball.x = at(m, 0, holder).x
  m.ball.y = toAttackY(m, 6)
  settle(m)
  return m
}
const toAttackY = (m, d) => (m.teams[0].dir < 0 ? d : 25 - d)
function settle(m) {
  const step = m.updateBall
  m.updateBall = () => {
    m.ball.x = m.ball.holder.x
    m.ball.y = m.ball.holder.y
  }
  m.tickLive = () => {}
  for (let i = 0; i < 300; i++) m.step()
  m.updateBall = step
  delete m.tickLive
}
const depths = (m, team) => m.agents.filter((a) => a.team === team && a.slot !== 'GK' && a.state === 'play').map((a) => toAttack(m.teams[0], a.x, a.y).d)

test('נתונים: ברירת מחדל 4-2 ואזורית, תוויות לכל מערך, ותשובה טובה לכל אחד', () => {
  assert.deepEqual([DEFAULT_TACTICS.manUp, DEFAULT_TACTICS.manDown], ['4-2', 'zone'])
  assert.deepEqual(UP_LABELS.map((x) => x.id), MAN_UP_IDS)
  assert.deepEqual(DOWN_LABELS.map((x) => x.id), MAN_DOWN_IDS)
  assert.deepEqual([Object.keys(MAN_UP), Object.keys(MAN_DOWN), Object.keys(POWER_PLAY)], [MAN_UP_IDS, MAN_DOWN_IDS, MAN_UP_IDS])
  assert.deepEqual([BEST_MAN_UP, BEST_MAN_DOWN], [{ zone: '3-3', press: '4-2' }, { '4-2': 'zone', '3-3': 'press' }])
})

test('שמירות: v9 בלי השדות מקבלת ברירת מחדל, בחירה נשמרת, וערך לא חוקי נדחה', () => {
  const { manUp, manDown, ...old } = career.tactics
  assert.deepEqual([manUp, manDown], ['4-2', 'zone'])
  const loaded = valid({ ...career, version: 9, tactics: old })
  assert.equal(loaded.version, 10)
  assert.throws(() => valid({ ...career, tactics: old })) // מגרסה 10 הם חובה
  assert.deepEqual(loaded.tactics, career.tactics)
  const set = gameReducer({ slot: 1, career }, { type: 'SET_TACTICS', patch: { manUp: '3-3', manDown: 'press' } }).career
  assert.deepEqual(valid(set).tactics, { ...career.tactics, manUp: '3-3', manDown: 'press' })
  assert.deepEqual([createUserMatch(set).teams.find((t) => !t.isAI).tactics.manUp, createUserMatch(set).teams.find((t) => !t.isAI).tactics.manDown], ['3-3', 'press'])
  for (const bad of [{ manUp: '5-1' }, { manDown: 'double' }, { manUp: null }]) assert.throws(() => valid({ ...career, tactics: { ...career.tactics, ...bad } }))
})

test('במים: ב-4-2 ארבעה קרובים ושניים בקשת, וב-3-3 שלושה ושלושה', () => {
  for (const [manUp, low] of [['4-2', 4], ['3-3', 3]]) {
    const m = powerPlay({ manUp })
    const list = depths(m, 0)
    assert.equal(list.length, 6)
    assert.equal(list.filter((d) => d < 3.4).length, low, `${manUp}: ${list.map((d) => d.toFixed(1))}`)
    assert.equal(list.filter((d) => d > 4.5 && d < 7).length, 6 - low)
  }
})

test('במים: אזורית מכווצת, לחץ יוצא גבוה ואחד יוצא עד המוסר, ו-4 על 6 תמיד מכווץ', () => {
  const mean = (l) => l.reduce((s, v) => s + v, 0) / l.length
  for (const manUp of MAN_UP_IDS) {
    const zone = powerPlay({ manUp })
    const press = powerPlay({ manUp, manDown: 'press' })
    assert.ok(mean(depths(press, 1)) > mean(depths(zone, 1)) + 0.7, `${mean(depths(press, 1))} ${mean(depths(zone, 1))}`)
    assert.ok(Math.max(...depths(zone, 1)) < 5)
    const gap = (m) => Math.min(...m.agents.filter((a) => a.team === 1 && a.slot !== 'GK' && a.state === 'play').map((a) => Math.hypot(a.x - m.ball.holder.x, a.y - m.ball.holder.y)))
    assert.ok(gap(press) < 1.4 && gap(zone) > gap(press) + 0.3, `${gap(press)} ${gap(zone)}`)
    const four = powerPlay({ manUp, manDown: 'press', out: ['LW', 'RW'] })
    assert.equal(manDownOf(four, 1), 'zone')
    assert.ok(Math.max(...depths(four, 1)) < 5)
  }
})

test('פסק זמן ביתרון: ההתקפה וההגנה מתייצבות במערך שנבחר, גם כשמחליפים תוך כדי', () => {
  for (const change of [false, true]) {
    const m = new MatchEngine({ home: side('hun-4', { manUp: change ? '4-2' : '3-3' }), away: side('hun-5', { manDown: 'press' }), seed: 4, userTeam: 0 })
    m.autoPenalty = true
    while (m.phase !== 'live') m.step()
    m.gain(at(m, 0, 'CB'))
    m.callExclusion(at(m, 1, 'LW'), at(m, 0, 'CB'))
    while (m.phase !== 'live') m.step()
    m.requestTimeout(0)
    while (m.awaiting !== 'timeout') m.step()
    if (change) m.setTactics(0, { manUp: '3-3' })
    m.resume(null)
    for (const [slot, [u, d]] of Object.entries(POWER_PLAY['3-3'])) {
      const spot = toAttack(m.teams[0], at(m, 0, slot).x, at(m, 0, slot).y)
      assert.ok(Math.hypot(spot.u - u, spot.d - d) < 0.8, `${slot} ${JSON.stringify(spot)}`)
    }
    assert.ok(depths(m, 1).filter((d) => d > 4).length >= 4)
  }
})

test('3-3: מהקשת קובעת הזריקה מרחוק. לחץ מקשה על המסירה, ואזורית חוסמת יותר', () => {
  // כמה כל ההתקפה מרוויחה מעוצמה: ב-3-3 יש יותר זורקים מרחוק
  const chance = (manUp, boost) => {
    const m = powerPlay({ manUp })
    const mates = m.agents.filter((a) => a.team === 0 && a.slot !== 'GK')
    if (boost) for (const { p } of mates) p.attrs = { ...p.attrs, power: p.attrs.power + 15 }
    return mates.map((a) => goalChance(m, a))
  }
  const gain = (manUp) => {
    const base = chance(manUp, false)
    return chance(manUp, true).reduce((s, q, i) => s + q / base[i], 0) / 6
  }
  assert.ok(gain('3-3') > gain('4-2') + 0.005, `${gain('3-3')} ${gain('4-2')}`)
  const pass = (manDown) => {
    const m = powerPlay({ manUp: '3-3', manDown })
    return passSuccess(m, at(m, 0, 'LD'), at(m, 0, 'CB'))
  }
  assert.ok(pass('press') < pass('zone'))
  assert.ok(MAN_DOWN.zone.block > MAN_DOWN.press.block && MAN_DOWN.press.steal > 1 && MAN_DOWN.press.drain > 1)
})

test('תרגול: "אחד יותר" ו"אחד פחות" משפיעים בכל ארבעת הצמדים', () => {
  for (const manUp of MAN_UP_IDS) {
    for (const manDown of MAN_DOWN_IDS) {
      const m = powerPlay({ manUp, manDown })
      const a = at(m, 0, 'RD')
      const base = goalChance(m, a)
      m.teams[0].powerplay = 100
      assert.ok(Math.abs(goalChance(m, a) / base - 1.125) < 1e-6)
      m.teams[1].mandown = 100
      assert.ok(Math.abs(goalChance(m, a) / base - 1) < 1e-6)
    }
  }
})

test('כיול: לכל מערך יש יריב נוח ויריב קשה, ואין מערך שתמיד מנצח', () => {
  const rate = {}
  for (const manUp of MAN_UP_IDS) {
    for (const manDown of MAN_DOWN_IDS) {
      let [goals, tries] = [0, 0]
      for (let i = 0; i < 22; i++) {
        const [h, a] = i % 2 ? ['hun-4', 'hun-5'] : ['esp-4', 'esp-3']
        for (const t of runHeadless({ home: side(h, { manUp, manDown }), away: side(a, { manUp, manDown }), seed: 700 + i }).teams) {
          goals += t.stats.powerGoals
          tries += t.stats.powerPlays
        }
      }
      rate[`${manUp} ${manDown}`] = goals / tries
    }
  }
  const text = JSON.stringify(rate)
  assert.ok(rate['3-3 zone'] > rate['4-2 zone'], text)
  assert.ok(rate['4-2 press'] > rate['3-3 press'], text)
  assert.ok(rate['4-2 press'] > rate['4-2 zone'], text)
  assert.ok(rate['3-3 zone'] > rate['3-3 press'], text)
  assert.ok(Object.values(rate).every((r) => r > 0.3 && r < 0.55), text)
})

test('מאמן היריב: בחירה לפי הסגל, תגובה רק אחרי שני יתרונות, ושינוי אחד ברבע', () => {
  const picks = Object.keys(career.clubs).map((id) => pickManUp(squadOf(career, id)))
  for (const [key, id] of [['manUp', '3-3'], ['manDown', 'press']]) {
    const share = picks.filter((p) => p[key] === id).length / picks.length
    assert.ok(share > 0.25 && share < 0.7, `${key} ${share}`)
  }
  const m = new MatchEngine({ home: side('hun-4', {}, { lockTactics: false }), away: side('hun-5', {}), seed: 5, userTeam: 1 })
  m.autoPenalty = true
  const [ai, rival] = m.teams
  const think = () => {
    m.coachTimer = 0
    for (let i = 0; i < 400 && m.coachTimer <= 0; i++) m.step()
  }
  while (m.phase !== 'live') m.step()
  const foul = (attackers) => {
    m.callExclusion(at(m, 1 - attackers, 'LW'), at(m, attackers, 'CB'))
    Object.assign(at(m, 1 - attackers, 'LW'), { state: 'play', timer: 0 })
    at(m, 1 - attackers, 'LW').p.fouls = 0
    m.phase = 'live'
    think()
  }
  foul(0)
  assert.equal(ai.tactics.manUp, '4-2') // עוד לא
  foul(0)
  assert.equal(ai.tactics.manUp, '3-3')
  m.setTactics(1, { manDown: 'press', manUp: '3-3' })
  foul(0)
  foul(0)
  assert.equal(ai.tactics.manUp, '3-3') // כבר הגיב ברבע הזה
  foul(1)
  foul(1)
  assert.equal(ai.tactics.manDown, 'press') // ההגנה נספרת בנפרד
  m.quarter++
  think()
  assert.equal(ai.tactics.manUp, '4-2')
  assert.deepEqual([rival.tactics.manUp, rival.tactics.manDown], ['3-3', 'press']) // המשתמש מחליט לבד
})
