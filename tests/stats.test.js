// סטטיסטיקה חיה לשתי הקבוצות, ציון משחק, מצטיין, ומדי התרגול במנוע
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NEW_DRILLS, noUnits } from '../src/data/training.js'
import { createUserMatch } from '../src/engine/createMatch.js'
import { goalChance, passSuccess } from '../src/engine/decisions.js'
import { DRILL, drillEdge } from '../src/engine/rules.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { migrateCareer } from '../src/state/migrate.js'
import { SAVE_VERSION } from '../src/world/generateWorld.js'
import { parseImport } from '../src/state/saves.js'
import { visibleHeight } from '../src/ui/viewport.js'
import { notify } from '../src/world/inbox.js'
import { quickSim } from '../src/world/quickSim.js'
import { MIN_RATED_SECONDS, bestPlayer, liveRating, matchRating } from '../src/world/rating.js'
import { squadOf, userFixture } from '../src/world/squads.js'
import { trainWeek } from '../src/world/training.js'
import { make, valid, withStaff } from './helpers.js'

const finish = (m) => {
  for (let i = 0; i < 60000 && m.phase !== 'finished'; i++) {
    if (m.awaiting) m.resume()
    m.step()
  }
  assert.equal(m.phase, 'finished')
  return m
}
const sum = (list, key) => list.reduce((s, p) => s + p.stat[key], 0)

test('סטטיסטיקה: 15 שחקנים בכל קבוצה, והמספרים של שתי הקבוצות מסתדרים זה עם זה', () => {
  const total = { turnovers: 0, steals: 0, drawn: 0, blocks: 0 }
  for (const seed of [1, 2, 3]) {
    const m = finish(createUserMatch(make({ seed })))
    const { teams } = m.snapshot()
    teams.forEach((t, k) => {
      const rival = teams[1 - k]
      assert.equal(t.roster.length, 15)
      assert.equal(sum(t.roster, 'goals'), t.score)
      assert.deepEqual([t.stats.goals, t.stats.saves], [t.score, sum(t.roster, 'saves')])
      assert.equal(sum(t.roster, 'conceded'), rival.score)
      assert.equal(sum(t.roster, 'drawn'), rival.stats.fouls)
      assert.ok(sum(rival.roster, 'steals') <= t.stats.turnovers)
      assert.ok(t.stats.saves + rival.score + t.stats.blocks <= rival.stats.shots + rival.stats.penalties)
      assert.ok(t.stats.powerGoals <= t.stats.powerPlays && t.stats.penaltyGoals <= t.stats.penalties && t.stats.counterGoals <= t.stats.counters)
      assert.ok(t.roster.every((p) => p.position === 'GK' || p.stat.saves + p.stat.conceded === 0))
      for (const key of Object.keys(total)) total[key] += sum(t.roster, key)
    })
    // השורה של כל שחקן מגיעה גם לתוצאה, וממנה לעונה
    const result = m.result()
    for (const p of teams.flatMap((t) => t.roster)) assert.equal(result.players[p.id].turnovers, p.stat.turnovers)
  }
  assert.ok(Object.values(total).every((v) => v > 5), JSON.stringify(total))
  assert.ok(total.turnovers / 6 > 5 && total.turnovers / 6 < 16, `${total.turnovers / 6}`)
})

test('פנדל בזמן יתרון מספרי לא נספר כשער ב"אחד יותר"', () => {
  const m = createUserMatch(make())
  while (m.phase !== 'live' || !m.ball.holder) m.step()
  const by = m.ball.holder
  const keeper = m.agents.find((a) => a.team !== by.team && a.slot === 'GK')
  const team = m.teams[by.team]
  m.scoreGoal({ by, keeper, isPenalty: true, powerPlay: false, assist: null })
  assert.deepEqual([team.stats.penaltyGoals, team.stats.powerGoals, keeper.p.stats.conceded, by.p.stats.goals], [1, 0, 1, 1])
})

test('ציון: 1 עד 10, כל פעולה מזיזה בכיוון הנכון, ומי שלא שיחק בלי ציון', () => {
  const line = { goals: 1, shots: 3, assists: 1, drawn: 1, steals: 1, blocks: 1, turnovers: 1, saves: 0, conceded: 0, exclusions: 1, played: true }
  const rate = (extra) => matchRating({ ...line, ...extra }, false, 0, 0)
  const base = rate({})
  for (const key of ['goals', 'assists', 'drawn', 'steals', 'blocks']) assert.ok(rate({ [key]: 4, shots: 8 }) > rate({ shots: 8 }), key)
  for (const key of ['turnovers', 'exclusions']) assert.ok(rate({ [key]: 4 }) < base, key)
  assert.ok(rate({ shots: 12 }) < base)
  const keeper = (saves, conceded) => matchRating({ ...line, goals: 0, shots: 0, saves, conceded }, true, conceded, 0)
  assert.ok(keeper(22, 8) > keeper(18, 12) && keeper(18, 12) > keeper(10, 20))
  assert.deepEqual([rate({ goals: 30, shots: 30 }), rate({ turnovers: 60 })], [10, 1])
  // משחק מדומה: בלי השדות החדשים, והציון תקין
  assert.equal(matchRating({ goals: 0, assists: 0, saves: 0, exclusions: 0 }, false, 9, 0), 6)
  assert.equal(liveRating({ position: 'CF', stat: { ...line, seconds: 0 } }, 0), null)
})

test('סף 2 דקות: פחות מ-120 שניות במים אין ציון, בכל מקום. מ-120 ומעלה יש', () => {
  const line = { goals: 6, shots: 6, assists: 2, drawn: 0, steals: 0, blocks: 0, turnovers: 0, saves: 0, conceded: 0, exclusions: 0, played: true }
  const p = (id, seconds, goals = 6) => ({ id, position: 'LW', stat: { ...line, goals, seconds } })
  assert.equal(MIN_RATED_SECONDS, 120)
  assert.deepEqual([0, 119.9, 120, 600].map((s) => liveRating(p('a', s), 0) !== null), [false, false, true, true])
  // מי ששיחק פחות מ-2 דקות לא יכול להיות מצטיין, גם עם יותר שערים
  assert.equal(bestPlayer([{ score: 6, roster: [p('short', 119)] }, { score: 1, roster: [p('long', 121, 1)] }]).player.id, 'long')

  // "יכולת אחרונה": ההופעה והשערים נספרים, הציון רק מ-2 דקות
  const c = make()
  const f = userFixture(c)
  const result = quickSim(squadOf(c, f.home), squadOf(c, f.away), 1)
  const [short, long] = Object.values(c.lineup.starters).filter((id) => c.players[id].position !== 'GK')
  Object.assign(result.players[short], { seconds: 119, played: true, goals: 1 })
  Object.assign(result.players[long], { seconds: 120, played: true })
  const next = gameReducer({ slot: 1, career: c }, { type: 'FINISH_DAY', day: c.day, result }).career
  assert.deepEqual([next.players[short].ratings.length, next.players[short].season.apps, next.players[short].season.goals], [0, 1, 1])
  assert.equal(next.players[long].ratings.length, 1)
  valid(next)
})

test('זמן במים: סופר רק שעון משחק, לשתי הקבוצות, ובסוף משחק הסכום הוא עד 7 שחקנים כפול 32 דקות', () => {
  const m = createUserMatch(make())
  const total = () => m.teams.map((t) => t.roster.reduce((s, p) => s + p.stats.seconds, 0))
  let dead = 0
  for (let i = 0; i < 60000 && m.phase !== 'finished'; i++) {
    if (m.awaiting) m.resume()
    const [before, clock] = [total(), m.clock]
    m.step()
    if (m.clock !== clock) continue
    dead++
    assert.deepEqual(total(), before, 'השעון עומד, והזמן במים לא נספר')
  }
  assert.ok(dead > 100)
  const full = 7 * 32 * 60
  for (const t of total()) assert.ok(t > full * 0.9 && t < full + 1e-6, `${t}`)
  const { teams } = m.snapshot()
  for (const t of teams) {
    for (const p of t.roster) assert.equal(liveRating(p, 0) === null, p.stat.seconds < 120)
    assert.ok(t.roster.some((p) => p.stat.seconds >= 120) && t.roster.some((p) => p.stat.seconds < 120))
  }
})

test('מצטיין: הציון הגבוה משתי הקבוצות, ובשוויון מהמנצחת', () => {
  const stat = { goals: 2, shots: 4, assists: 0, drawn: 0, steals: 0, blocks: 0, turnovers: 0, saves: 0, conceded: 0, exclusions: 0, played: true }
  const p = (id, extra) => ({ id, position: 'LW', stat: { ...stat, ...extra } })
  const best = (a, b, score = [10, 10]) => bestPlayer([{ score: score[0], roster: a }, { score: score[1], roster: b }]).player.id
  assert.equal(best([p('a')], [p('b', { goals: 5, shots: 5 })], [12, 9]), 'b')
  assert.equal(best([p('a', { goals: 20 })], [p('b', { goals: 20 })], [9, 10]), 'b')
  assert.equal(best([p('a', { goals: 9, seconds: 0 })], [p('b')]), 'b')
})

test('תרגול התקפה, הגנה וסנטר: ניטרלי ב-50, ומשנה את המנוע בכיוון הנכון ב-6 על 6', () => {
  assert.deepEqual([drillEdge(50, 0.2), drillEdge(100, 0.2), drillEdge(100, -0.2)], [1, 1.2, 0.8])
  assert.ok(Object.values(DRILL).every((d) => Object.values(d).every((x) => x <= 0.2)))
  const c = make()
  const m = createUserMatch({ ...c, training: { ...c.training, attack: 80, defense: 70, center: 60 } })
  const [us, rival] = [m.teams[m.userTeam], m.teams[1 - m.userTeam]]
  assert.deepEqual([us.drills, rival.drills], [{ attack: 80, defense: 70, center: 60 }, NEW_DRILLS])
  while (m.phase !== 'live' || m.ball.holder?.team !== m.userTeam || m.ball.holder.slot === 'GK') {
    if (m.awaiting) m.resume()
    m.step()
  }
  const h = m.ball.holder
  const cf = m.agents.find((a) => a.team === m.userTeam && a.slot === 'CF')
  const mate = m.agents.find((a) => a.team === m.userTeam && !['CF', 'GK'].includes(a.slot) && a !== h)
  // הסנטר 3 מ' מהשער, כדי שהסיכוי לא יהיה בגבול התחתון
  Object.assign(cf, { x: 10, y: us.dir < 0 ? 3 : 22 })
  const at = (mineDrills, rivalDrills, f) => {
    us.drills = { ...NEW_DRILLS, ...mineDrills }
    rival.drills = { ...NEW_DRILLS, ...rivalDrills }
    return f()
  }
  const chance = (a) => () => goalChance(m, a)
  const pass = (from, to) => () => passSuccess(m, from, to)
  assert.ok(at({ attack: 100 }, {}, chance(mate)) >= at({}, {}, chance(mate)))
  assert.ok(at({ attack: 100 }, {}, chance(cf)) > at({}, {}, chance(cf)))
  assert.ok(at({}, { defense: 100 }, chance(cf)) < at({}, {}, chance(cf)))
  assert.ok(at({ center: 100 }, {}, chance(cf)) > at({}, {}, chance(cf)))
  assert.ok(at({ attack: 100 }, {}, pass(h, mate)) >= at({}, {}, pass(h, mate)))
  if (h !== cf) assert.ok(at({ center: 100 }, {}, pass(h, cf)) >= at({}, { center: 100 }, pass(h, cf)))
  assert.equal(at({ center: 100 }, { center: 100 }, chance(cf)), at({}, {}, chance(cf))) // הסנטר נמדד מול היריבה
})

test('שלושת המדים החדשים: יחידה אחת מתייצבת ב-60, שתיים ב-80 וארבע ב-90', () => {
  for (const key of ['attack', 'defense', 'center']) {
    for (const [units, level] of [[0, 50], [1, 60], [2, 80], [4, 90]]) {
      let c = withStaff(make(), { assistant: 1 })
      c = { ...c, training: { ...c.training, units: { ...noUnits(), [key]: units } } }
      for (let i = 0; i < 160; i++) c = { ...c, training: trainWeek({ ...c, day: 1 }).training }
      assert.ok(Math.abs(c.training[key] - level) < 2.5, `${key} ${units}: ${c.training[key]}`)
    }
  }
})

test('שמירת גרסה 6 קיימת: מדים חסרים מתחילים ב-50, אין הודעות חדשות, ומה שקיים נשאר', () => {
  const c = make()
  const old = { ...structuredClone(c), version: 6 }
  for (const key of ['attack', 'defense', 'center']) delete old.training[key]
  delete old.unread
  const loaded = parseImport(JSON.stringify({ career: old }))
  assert.equal(loaded.version, SAVE_VERSION)
  assert.deepEqual([loaded.training.attack, loaded.training.defense, loaded.training.center], [50, 50, 50])
  assert.ok(loaded.unread <= 2) // רק הודעות ההמרה
  const kept = migrateCareer({ ...c, version: 6, unread: 7, training: { ...c.training, attack: 88 } })
  assert.equal(kept.training.attack, 88)
  assert.ok(kept.unread >= 7)
})

test('הודעות: המונה עולה עם כל הודעה, מתאפס בפתיחה, ונשמר', () => {
  const act = (career, action) => gameReducer({ slot: 1, career }, action).career
  let c = make()
  const start = c.unread
  c = notify(notify(c, 'youth', 'א'), 'youth', 'ב')
  assert.equal(c.unread, start + 2)
  assert.equal(valid(c).unread, start + 2)
  c = act(c, { type: 'READ_INBOX' })
  assert.equal(c.unread, 0)
  assert.equal(act(c, { type: 'READ_INBOX' }), c)
  for (let i = 0; i < 60; i++) c = notify(c, 'youth', `${i}`)
  assert.equal(c.unread, 40)
  valid(c)
})

test('גובה המסך: הקטן מבין המידות, ובלי להתכווץ בהקלדה או בהגדלה', () => {
  const win = (innerHeight, height, scale = 1) => ({ innerHeight, visualViewport: { height, scale } })
  const doc = (tagName) => ({ activeElement: tagName ? { tagName } : null })
  assert.equal(visibleHeight(win(360, 330.4), doc()), 330)
  assert.equal(visibleHeight(win(330, 360), doc('BUTTON')), 330)
  assert.equal(visibleHeight(win(360, 140), doc('INPUT')), 360)
  assert.equal(visibleHeight(win(360, 180, 2), doc()), 360)
  assert.equal(visibleHeight({ innerHeight: 360 }, doc()), 360)
})
