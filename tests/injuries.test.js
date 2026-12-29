import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EFFECTS } from '../src/data/staff.js'
import { MAX_SESSIONS, MIN_SESSIONS, loadLevel, loadOf, noUnits } from '../src/data/training.js'
import { createUserMatch } from '../src/engine/createMatch.js'
import { runHeadless } from '../src/engine/matchEngine.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { INJURIES, MATCH_RISK, MAX_DAYS, aggravate, daysText, healDays, returnRange, rollInjuries, weeksText } from '../src/world/injuries.js'
import { nextDate, restDays } from '../src/world/calendar.js'
import { autoLineup, healthyLineup, isValidLineup, lineupIds, matchSquad, swapPlayers } from '../src/world/lineup.js'
import { quickSim } from '../src/world/quickSim.js'
import { createRng } from '../src/world/rng.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { MIN_FIT, canPlay, hasEnoughFit, isDoubtful, isFit, squadOf } from '../src/world/squads.js'
import { trainPlayer, trainWeek } from '../src/world/training.js'
import { sellBlock } from '../src/world/transfers.js'
import { make, mine, playDay, playSeason, valid, withStaff, at, fresh, kickoff } from './helpers.js'

const hurt = (c, ids, days = 14) => {
  const players = { ...c.players }
  for (const id of ids) players[id] = { ...players[id], injury: { type: 'sprain', days } }
  const next = { ...c, players }
  return { ...next, lineup: healthyLineup(c.lineup, squadOf(next, c.clubId)) }
}
const act = (career, action) => gameReducer({ slot: 1, career }, action).career

test('עומס: יותר אימונים = יותר התקדמות וסיכון, פחות התאוששות ומורל', () => {
  for (let n = MIN_SESSIONS; n < MAX_SESSIONS; n++) {
    const [a, b] = [loadOf(n), loadOf(n + 1)]
    assert.ok(b.progress > a.progress && b.risk > a.risk && b.recovery < a.recovery && b.morale <= a.morale)
  }
  assert.deepEqual([3, 4, 5, 6, 7, 8, 9, 10].map((n) => loadLevel(n).name), ['קל', 'קל', 'רגיל', 'רגיל', 'אינטנסיבי', 'אינטנסיבי', 'קיצוני', 'קיצוני'])

  const c = kickoff(make())
  assert.equal(act(c, { type: 'SET_SESSIONS', sessions: 9 }).training.sessions, 9)
  for (const bad of [2, 11, 5.5, '6', undefined]) assert.equal(act(c, { type: 'SET_SESSIONS', sessions: bad }), c)

  const even = { ...c, date: at(c, 'league', 1) } // מורל זז כל שבוע שני
  const after = (sessions) => {
    const next = playDay(act(even, { type: 'SET_SESSIONS', sessions }))
    const starter = next.players[c.lineup.starters.LW]
    return { ...starter, drill: trainWeek({ ...c, training: { ...c.training, sessions, units: { ...noUnits(), mandown: Math.floor(sessions / 3) } } }).training.mandown }
  }
  const [low, high] = [after(3), after(10)]
  assert.ok(low.stamina > high.stamina && low.morale > high.morale && low.drill < high.drill)
  const young = { ...mine(c).find((p) => p.position === 'LW'), age: 18, potential: 95 }
  const power = (progress) => trainPlayer(young, { shooting: 1 }, createRng(1), progress).attrs.power
  assert.ok(power(1.42) > power(0.6))
})

test('פציעות: גם בסיכון מרבי נשארים 13 כשירים ושוער כשיר בכל קבוצה', () => {
  const start = kickoff(make())
  const c = rollInjuries(start, 'x', () => 1)
  let total = 0
  for (const id of Object.keys(c.clubs)) {
    const squad = squadOf(c, id)
    const fit = squad.filter(isFit)
    total += squad.length - fit.length
    assert.ok(hasEnoughFit(fit), id)
    assert.ok(squad.filter((p) => p.injury).every((p) => p.injury.days >= 1 && p.injury.days <= MAX_DAYS))
  }
  assert.ok(total > 200, `${total}`)
  assert.ok(c.inbox.some((m) => m.kind === 'injury'))
  // סיבוב נוסף לא עובר את הרצפה
  const twice = rollInjuries({ ...c, date: at(c, 'league', 1) }, 'x', () => 1)
  for (const id of Object.keys(twice.clubs)) assert.ok(squadOf(twice, id).filter(isFit).length >= MIN_FIT)
})

test('פצוע יוצא מהטופס, לא ניתן לשיבוץ, והספסל מתקצר בלי שוער מחליף', () => {
  const c = kickoff(make())
  const { CF, GK } = c.lineup.starters
  const outside = mine(c).filter((p) => !lineupIds(c.lineup).includes(p.id)).map((p) => p.id)
  const now = hurt(c, [CF, GK, ...outside])
  assert.ok(isValidLineup(now.lineup, mine(now)))
  assert.equal(lineupIds(now.lineup).length, 13)
  assert.equal(now.lineup.bench.length, 6)
  assert.notEqual(now.lineup.starters.GK, GK)
  for (const id of [CF, GK, ...outside]) assert.ok(!lineupIds(now.lineup).includes(id))
  assert.equal(swapPlayers(now.lineup, now.lineup.starters.CF, CF, mine(now)), null)
  valid(now)

  const m = createUserMatch(now)
  assert.equal(m.teams[m.userTeam].roster.length, 13)
  const squad = mine(now)
  const side = { club: c.clubs[c.clubId], players: matchSquad(squad, now.lineup), lineup: now.lineup, tactics: c.tactics }
  assert.equal(runHeadless({ home: side, away: side, seed: 4 }).phase, 'finished')
  assert.ok(quickSim(squad, squadOf(now, 'isr-2'), 1).home >= 0)
})

test('זמנים: ימים עד 10, ומעבר לזה שבועות', () => {
  assert.deepEqual([1, 2, 3].map(weeksText), ['שבוע', 'שבועיים', '3 שבועות'])
  assert.deepEqual([1, 2, 7, 10, 14, 35].map(daysText), ['יום', 'יומיים', '7 ימים', '10 ימים', 'שבועיים', '5 שבועות'])
})

test('החלמה: הימים יורדים לפי לוח השנה, עוברים ל"בספק" ב-3 האחרונים, והמחלים חוזר רק למקום פנוי', () => {
  const c = withStaff(kickoff(make()), { doctor: 5 }) // כמעט בלי עיכובים
  const { CF } = c.lineup.starters
  const gap = restDays(c)
  const now = hurt(c, [CF], gap + 2)
  const doubt = healDays(now, now)
  assert.equal(doubt.players[CF].injury.days, 2)
  assert.ok(isDoubtful(doubt.players[CF]) && !isFit(doubt.players[CF]) && canPlay(doubt.players[CF]))
  assert.match(doubt.inbox[0].text, /בספק/)
  const later = { ...doubt, date: nextDate(c) }
  const done = healDays(later, later)
  assert.equal(done.players[CF].injury, null)
  assert.match(done.inbox[0].text, /החלים/)
  // הספסל כבר מלא: ההרכב נשאר כמו שהוא
  assert.deepEqual(healthyLineup(done.lineup, mine(done)), done.lineup)
  // ספסל קצר: המחלים ממלא את המקום
  const outside = mine(c).filter((p) => !lineupIds(c.lineup).includes(p.id)).map((p) => p.id)
  const short = hurt(c, [CF, ...outside], 1)
  assert.equal(short.lineup.bench.length, 7)
  const lineup = healthyLineup(short.lineup, mine(healDays(short, short)))
  assert.equal(lineup.bench.length, 8)
  assert.deepEqual(lineup.starters, short.lineup.starters)
})

test('בספק: מחוץ לטופס עד שהמאמן משבץ, 10% פחות, וסיכון להחמרה לפי הרופא', () => {
  const c = kickoff(make())
  const { CF } = c.lineup.starters
  const now = hurt(c, [CF], 2)
  valid(now)
  assert.ok(!lineupIds(now.lineup).includes(CF))
  const lineup = swapPlayers(now.lineup, now.lineup.starters.CF, CF, mine(now))
  assert.equal(lineup.starters.CF, CF)
  const picked = { ...now, lineup }
  assert.ok(isValidLineup(lineup, mine(picked)))
  valid(picked)
  const m = createUserMatch(picked)
  const healthy = createUserMatch(c)
  const find = (x) => x.teams[x.userTeam].roster.find((p) => p.id === CF)
  assert.ok(Math.abs(find(m).attrs.power / find(healthy).attrs.power - 0.9) < 0.01)
  // אחרי המועד צריך לבחור שוב
  assert.ok(!lineupIds(healthyLineup(lineup, mine(picked))).includes(CF))

  const worse = (levels) => {
    let count = 0
    for (let seed = 0; seed < 300; seed++) {
      const x = { ...withStaff(picked, levels), seed }
      const next = aggravate(x, new Set([CF]))
      if (next.players[CF].injury.days > 2) count++
      assert.equal(aggravate(x, new Set()), x) // מי שנח לא מחמיר
    }
    return count / 300
  }
  const [none, best] = [worse({}), worse({ doctor: 5 })]
  assert.ok(Math.abs(none - EFFECTS.doctor.aggravate[0]) < 0.08 && Math.abs(best - EFFECTS.doctor.aggravate[5]) < 0.06, `${none} ${best}`)
})

test('חומרה: כ-50% קלות, 40% בינוניות ו-10% קשות, במשכים שהוגדרו', () => {
  const count = { light: 0, medium: 0, severe: 0 }
  const range = { light: [3, 7], medium: [8, 21], severe: [28, 42] }
  let total = 0
  for (let seed = 1; seed <= 6; seed++) {
    const c = make({ seed })
    // בלי צוות ההחלמה ארוכה ב-25%
    const bare = { ...c, staff: Object.fromEntries(Object.keys(c.clubs).map((id) => [id, {}])) }
    for (const p of Object.values(rollInjuries(bare, 'x', () => 0.2).players)) {
      if (!p.injury) continue
      const { grade } = INJURIES[p.injury.type]
      count[grade]++
      total++
      const factor = EFFECTS.doctor.healing[0] * EFFECTS.physio.healing[0]
      assert.ok(p.injury.days >= Math.floor(range[grade][0] * factor) && p.injury.days <= Math.ceil(range[grade][1] * factor), `${grade} ${p.injury.days}`)
    }
  }
  assert.ok(total > 600)
  assert.ok(Math.abs(count.light / total - 0.5) < 0.07 && Math.abs(count.medium / total - 0.4) < 0.07 && Math.abs(count.severe / total - 0.1) < 0.05, JSON.stringify(count))
})

test('רופא ופיזיותרפיסט: פחות פציעות, החלמה קצרה יותר וצפי מדויק יותר', () => {
  const run = (levels) => {
    let count = 0
    let days = 0
    for (let seed = 1; seed <= 60; seed++) {
      const c = withStaff(make(), levels)
      const hurtNow = mine(rollInjuries({ ...c, seed }, 'x', () => 0.15)).filter((p) => p.injury)
      count += hurtNow.length
      days += hurtNow.reduce((s, p) => s + p.injury.days, 0)
    }
    return { count, mean: days / count }
  }
  const [none, physio, doctor] = [run({}), run({ physio: 5 }), run({ doctor: 5 })]
  assert.ok(physio.count < none.count * 0.75, `${none.count} ${physio.count}`)
  assert.ok(doctor.mean < none.mean * 0.75, `${none.mean} ${doctor.mean}`)
  const p = { ...mine(make())[3], injury: { type: 'groin', days: 20 } }
  const range = (levels) => returnRange(withStaff(make(), levels), p)
  const width = (levels) => range(levels)[1] - range(levels)[0]
  assert.deepEqual(range({ doctor: 5 }), [20, 20])
  assert.ok(width({}) > width({ doctor: 2 }) && width({ doctor: 2 }) > 0)
  for (const levels of [{}, { doctor: 1 }, { doctor: 3 }]) assert.ok(range(levels)[0] <= 20 && range(levels)[1] >= 20)
})

test('פציעת מגע במשחק חי: נדירה, מוציאה את השחקן, מחליף נכנס, והפציעה נשמרת', () => {
  const start = kickoff(make())
  let found = null
  let matches = 0
  for (let seed = 1; seed <= 60 && !found; seed++) {
    const m = createUserMatch({ ...start, seed })
    while (m.phase !== 'finished') {
      m.step()
      if (m.phase === 'break') m.resume()
    }
    matches++
    const result = m.result()
    assert.ok(result.hurt.length <= 2)
    if (result.hurt.some((id) => start.players[id].clubId === start.clubId)) found = { m, result }
  }
  assert.ok(found, `אין פציעה ב-${matches} משחקים`)
  const id = found.result.hurt.find((x) => start.players[x].clubId === start.clubId)
  const team = found.m.teams[found.m.userTeam]
  const player = team.roster.find((p) => p.id === id)
  assert.ok(player.hurt && found.m.agents.every((a) => a.p.id !== id))
  assert.ok(found.m.events.some((e) => ['hurtDuel', 'hurtBlock'].includes(e.type) && e.text.includes(player.name.split(' ').at(-1))))
  const next = gameReducer({ slot: 1, career: start }, { type: 'FINISH_DAY', date: start.date, result: found.result }).career
  assert.ok(next.inbox.some((x) => x.kind === 'injury' && x.text.includes(player.name)))
  assert.ok(!next.players[id].injury || INJURIES[next.players[id].injury.type].contact)
  valid(next)
})

test('מכירה נחסמת כשהיא תשאיר פחות מ-13 כשירים או בלי שוער כשיר', () => {
  const c = kickoff(make())
  const field = mine(c).filter((p) => p.position !== 'GK')
  const now = hurt(c, field.slice(0, 4).map((p) => p.id))
  assert.match(sellBlock(now, now.players[field[6].id]), /13 כשירים/)
  assert.equal(sellBlock(now, now.players[field[0].id]), null) // פצוע אפשר למכור
})

test('שכיחות: 4-7 פציעות לקבוצה בעונה בעומס רגיל, והרבה יותר בעומס קיצוני', () => {
  // שיעור צפוי מכל הסיכונים של עונה: 38 שבועות אימונים וכ-26 משחקים עם 13 משתתפים
  const perSeason = (sessions) => 38 * 17 * loadOf(sessions).risk + 26 * 13 * MATCH_RISK
  for (const sessions of [5, 6]) assert.ok(perSeason(sessions) >= 4 && perSeason(sessions) <= 7, `${perSeason(sessions)}`)
  assert.ok(perSeason(10) > perSeason(6) * 2)
  // ובפועל, לפי ההודעות: המשתמש מקבל הודעה על כל פציעה
  let count = 0
  const seasons = [1, 2, 3, 4, 5, 6, 7, 8]
  for (const seed of seasons) playSeason(withStaff(make({ seed }), { physio: 1 }), (c, before) => (count += fresh(c, before).filter((m) => / נפצע: /.test(m.text)).length))
  assert.ok(count / seasons.length >= 3.5 && count / seasons.length <= 7.5, `${count / seasons.length}`)
})

test('עונה בעומס קיצוני: השמירה תקינה בכל מועד, יש יותר פציעות, והפגרה מרפאת', () => {
  const season = (sessions) => {
    let count = 0
    const end = playSeason(act(make({ seed: 5 }), { type: 'SET_SESSIONS', sessions }), (c) => {
      assert.ok(isValidLineup(c.lineup, mine(c)))
      assert.ok(hasEnoughFit(mine(c).filter(isFit)))
      count += mine(c).filter((p) => p.injury).length
      if (sessions === 10) valid(c)
    })
    return { end, count }
  }
  const extreme = season(10)
  assert.ok(extreme.count > season(3).count)
  const next = startNextSeason(extreme.end)
  assert.ok(Object.values(next.players).every(isFit))
  assert.equal(next.lineup.bench.length, 8)
  assert.deepEqual(Object.keys(autoLineup(mine(next)).starters).length, 7)
  valid(next)
})
