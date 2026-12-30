// קפטן, מנהיגות וניסיון בעולם: בחירה, עזיבה, מורל וצמיחה
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createUserMatch } from '../src/engine/createMatch.js'
import { MatchEngine } from '../src/engine/matchEngine.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { stopReason } from '../src/world/advance.js'
import { advanceDay } from '../src/world/advanceDay.js'
import { captainBlock, captainCandidates, captainOf, isCaptain, leaveBlow, settleCaptains } from '../src/world/captain.js'
import { gainExperience, growLeadership, startTraits, youthExperience } from '../src/world/experience.js'
import { bookFriendly, playPrepGame, simGame, startPrep } from '../src/world/prep.js'
import { quickSim } from '../src/world/quickSim.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { squadOf, userFixture } from '../src/world/squads.js'
import { returnBlock } from '../src/world/youth.js'
import { kickoff, make, mine, playDay, playSeason, rich, valid } from './helpers.js'

const act = (career, action) => gameReducer({ slot: 1, career }, action).career
const mean = (list) => list.reduce((s, x) => s + x, 0) / list.length
const others = (c, id) => mean(squadOf(c, c.clubId).filter((p) => p.id !== id).map((p) => p.morale))
// הקפטן שלי משוחרר באמצע העונה
function without(c = kickoff(rich())) {
  const id = captainOf(c)
  return [act({ ...c, captainOpen: false }, { type: 'RELEASE_PLAYER', playerId: id }), id]
}

test('קריירה חדשה: לכל קבוצה יש קפטן מהסגל, והבחירה שלי פתוחה עד סוף המשחק הרשמי הראשון', () => {
  const c = kickoff(make())
  for (const id of Object.keys(c.clubs)) assert.equal(captainOf(c, id), captainCandidates(squadOf(c, id))[0].id)
  assert.equal(captainBlock(c), null)
  const pick = captainCandidates(mine(c))[3].id
  const next = act(c, { type: 'SET_CAPTAIN', playerId: pick })
  assert.ok(isCaptain(next, next.players[pick]))
  valid(next)
  // לא שחקן של קבוצה אחרת, ולא מהנוער
  const rival = squadOf(c, Object.keys(c.clubs).find((x) => x !== c.clubId))[0]
  for (const id of [rival.id, c.youth.u18[0].id, 'nobody']) assert.equal(act(next, { type: 'SET_CAPTAIN', playerId: id }), next)
  const played = playDay(next)
  assert.match(captainBlock(played), /לכל העונה/)
  assert.equal(act(played, { type: 'SET_CAPTAIN', playerId: captainCandidates(mine(c))[0].id }), played)
})

test('הקפטן עוזב באמצע העונה: המורל יורד לפי המנהיגות, הודעה דחופה, עצירה בדילוג, ואפשר לבחור מחדש', () => {
  const start = kickoff(rich())
  const captain = start.players[captainOf(start)]
  const [c, id] = without(start)
  assert.equal(captainOf(c), null)
  assert.equal(leaveBlow({ leadership: 50 }), 8)
  assert.equal(leaveBlow({ leadership: 90 }), 11)
  assert.ok(Math.abs(others(start, id) - others(c, id) - leaveBlow(captain)) < 0.01)
  assert.ok(c.inbox.some((m) => m.kind === 'captain' && m.text.includes('דחוף') && m.text.includes(captain.name)))
  assert.equal(stopReason({ ...start, date: '2026-08-01' }, { ...c, date: '2026-08-01' }), 'captain')
  valid(c)
  // שחקן אחר שעוזב לא נוגע במורל
  const plain = act(start, { type: 'RELEASE_PLAYER', playerId: mine(start).find((p) => p.id !== id && p.position !== 'GK').id })
  assert.ok(!plain.inbox.some((m) => m.kind === 'captain') && captainOf(plain) === id)
  const next = act(c, { type: 'SET_CAPTAIN', playerId: captainCandidates(mine(c))[0].id })
  assert.ok(captainOf(next) && captainBlock(next) !== null)
  valid(next)
})

test('בלי קפטן: משחק חי, סימולציה, משחק הכנה ושבועות קדימה עובדים כרגיל', () => {
  const [c] = without()
  const m = createUserMatch(c)
  assert.equal(m.teams[m.userTeam].captainId, null)
  for (let i = 0; i < 60000 && m.phase !== 'finished'; i++) {
    if (m.awaiting) {
      m.talk(m.userTeam, 'encourage')
      m.snapshot()
      m.resume()
    }
    m.step()
  }
  assert.equal(m.phase, 'finished')
  const after = advanceDay(c, m.result())
  valid(after)
  assert.equal(captainOf(after), null) // הבחירה נשארת פתוחה גם אחרי משחק
  assert.equal(captainBlock(after), null)
  valid(playDay(playDay(after)))

  // משחק הכנה לפני פתיחת העונה
  const [free] = without(rich())
  const booked = startPrep(bookFriendly(free, 0, 'u18'))
  const game = booked.prep[0].games[0]
  assert.ok(simGame(booked, game).home >= 0)
  assert.ok(createUserMatch(booked, game) instanceof MatchEngine)
  valid(playPrepGame(booked, game.id))
})

test('קבוצת מחשב ממנה קפטן חדש לבד, ופרישה לא פוגעת במורל', () => {
  const c = make()
  const club = Object.keys(c.clubs).find((x) => x !== c.clubId)
  const gone = (x, id) => ({ ...x, players: Object.fromEntries(Object.entries(x.players).filter(([key]) => key !== id)) })
  const theirs = captainOf(c, club)
  const a = settleCaptains(c, gone(c, theirs))
  assert.ok(captainOf(a, club) && captainOf(a, club) !== theirs && a.inbox.length === c.inbox.length)
  const id = captainOf(c)
  const b = settleCaptains(c, gone(c, id), new Set([id]))
  assert.equal(captainOf(b), null)
  assert.equal(others(b, id), others(c, id))
  assert.match(b.inbox[0].text, /פרש/)
  valid(b.lineup.bench.includes(id) || Object.values(b.lineup.starters).includes(id) ? { ...b, lineup: { ...b.lineup, bench: b.lineup.bench.filter((x) => x !== id), starters: Object.fromEntries(Object.entries(b.lineup.starters).map(([s, x]) => [s, x === id ? null : x])) } } : b)
})

test('אי אפשר להחזיר את הקפטן לנוער', () => {
  const c = make()
  const id = captainOf(c)
  const young = { ...c, players: { ...c.players, [id]: { ...c.players[id], age: 17 } } }
  assert.match(returnBlock(young, young.players[id]), /קפטן/)
})

test('קפטן מנהיג ששיחק מרכך את נפילת המורל אחרי הפסד: 1-3 נקודות במקום 3', () => {
  const drop = (leadership) => {
    const start = kickoff(make())
    const id = captainOf(start)
    const calm = Object.fromEntries(Object.entries(start.players).map(([key, p]) => [key, { ...p, morale: 60, leadership: key === id ? leadership : p.leadership }]))
    const c = { ...start, players: calm }
    const f = userFixture(c)
    const list = []
    for (let seed = 1; list.length < 8 && seed < 200; seed++) {
      const r = quickSim(squadOf(c, f.home), squadOf(c, f.away), seed)
      const lost = f.home === c.clubId ? r.home < r.away : r.away < r.home
      if (!lost || !r.players[id]?.played) continue
      const after = advanceDay({ ...c, seed }, r)
      // מי ששיחק מקבל גם +1 על המשחק, לפני עדכוני השבוע
      list.push(mean(mine(c).filter((p) => r.players[p.id]?.played).map((p) => 60 + 1 - after.players[p.id].morale)))
    }
    return mean(list)
  }
  const [none, strong] = [drop(30), drop(99)]
  assert.ok(none - strong > 1 && none - strong < 2.5, `${none} ${strong}`)
})

test('ניסיון: גיל קובע את ההתחלה, הצמיחה לפי דקות וחשיבות המשחק, ומשחקי הכנה לא נספרים', () => {
  const at = (age) => mean(Array.from({ length: 200 }, (_, i) => startTraits({ id: `t${i}`, name: 'א', age, overall: 60 }).experience))
  assert.ok(Math.abs(at(17) - 8) < 2 && Math.abs(at(25) - 42) < 2 && Math.abs(at(35) - 84) < 2, `${[17, 25, 35].map(at)}`)
  const gain = (comp, seconds = 16 * 60, from = 30) => gainExperience(from, seconds, comp) - from
  assert.ok(Math.abs(gain('cup') / gain('league') - 1.5) < 0.05 && Math.abs(gain('euro') / gain('league') - 2) < 0.05 && gain('euro') === gain('playoff'))
  assert.ok(gain('league', 4 * 60) < gain('league') / 3 && gain('league', 16 * 60, 90) < gain('league') / 3)
  assert.ok(youthExperience(10) > 10 && youthExperience(10) - 10 < gain('league', 16 * 60, 10))
  assert.deepEqual([growLeadership(50, 32), growLeadership(50, 33), growLeadership(99, 20)], [51, 50, 99])

  const c = make()
  const booked = startPrep(bookFriendly(c, 0, 'u18'))
  const after = playPrepGame(booked, booked.prep[0].games[0].id)
  for (const p of mine(after)) assert.equal(p.experience, c.players[p.id].experience)
})

test('עונה שלמה והמעבר לבאה: לכל קבוצה קפטן מהסגל שלה, והבחירה נפתחת מחדש', () => {
  const c = playSeason(make({ seed: 3 }))
  valid(c)
  const next = startNextSeason({ ...c, youth: { ...c.youth, u18: c.youth.u18.filter((p) => p.age < 18) } })
  valid(next)
  assert.equal(next.captainOpen, true)
  for (const [clubId, id] of Object.entries(next.captains)) {
    if (id === null) assert.equal(clubId, next.clubId)
    else assert.equal(next.players[id].clubId, clubId)
  }
})

test('סימולציה מהירה: קבוצה מנוסה עם קפטן חזק מנצחת מעט יותר, וממוצע השערים לא זז', () => {
  const c = make()
  const [a, b] = [squadOf(c, 'hun-4'), squadOf(c, 'hun-5')]
  const run = (home, captains) => {
    const games = Array.from({ length: 600 }, (_, i) => quickSim(home, b, i + 1, { neutral: true, captains }))
    return [mean(games.map((g) => g.home - g.away)), mean(games.map((g) => g.home + g.away))]
  }
  const old = a.map((p) => ({ ...p, experience: 90, leadership: 95 }))
  const kids = a.map((p) => ({ ...p, experience: 10, leadership: 10 }))
  const [strong, total] = run(old, [captainOf(c, 'hun-4'), null])
  const [weak, less] = run(kids, [null, null])
  assert.ok(strong > weak && strong - weak < 3, `${strong} ${weak}`)
  assert.ok(Math.abs(total - less) < 0.8, `${total} ${less}`)
})
