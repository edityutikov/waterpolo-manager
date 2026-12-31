// ארון תארים, שיאים וסטטיסטיקת קריירה. העיקר: כל משחק נספר פעם אחת, גם במהלך העונה, גם בסופה וגם אחרי המעבר.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createUserMatch } from '../src/engine/createMatch.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { winnerOf } from '../src/world/cups.js'
import { friendlyRivals } from '../src/world/prep.js'
import { careerStats } from '../src/world/players.js'
import { clubRecords, leagueRecords, recordsOf } from '../src/world/records.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { graduates, promoteYouth, releaseGraduates, returnToYouth, youthPlayers } from '../src/world/youth.js'
import { at, kickoff, make, mine, playDay, playSeason, rich, target, valid } from './helpers.js'

const act = (career, action) => gameReducer({ slot: 1, career }, action).career
const next = (c) => startNextSeason(releaseGraduates(c, graduates(c).map((p) => p.id)))
const senior = (p) => (p.marks ? p.elsewhere?.season : p.season) ?? { apps: 0, goals: 0, saves: 0 }
const everyone = (c) => [...Object.values(c.players), ...youthPlayers(c)]
const KEYS = ['apps', 'goals', 'saves']

// ספירה עצמאית: מה נוסף לכל שחקן בכל יום, מחוץ לקוד שנבדק
function counter() {
  const club = {}
  const career = {}
  return {
    club,
    career,
    watch(after, before) {
      const was = new Map(everyone(before).map((p) => [p.id, p]))
      for (const p of Object.values(after.players)) {
        const old = was.get(p.id)
        if (!old || old.marks) continue
        const add = KEYS.map((k) => senior(p)[k] - senior(old)[k])
        career[p.id] = (career[p.id] ?? [0, 0, 0]).map((v, i) => v + add[i])
        if (old.clubId === after.clubId && add[0]) club[p.id] = (club[p.id] ?? [0, 0, 0]).map((v, i) => v + add[i])
      }
    },
  }
}
const legendsOf = (c) => Object.fromEntries(Object.entries(c.legends).map(([id, x]) => [id, KEYS.map((k) => x[k])]))

test('אגדות המועדון וסטטיסטיקת הקריירה: בלי כפילות לאורך שתי עונות, עם רכישה בחורף ומעבר לנוער ובחזרה', () => {
  const count = counter()
  let c = rich(8e6, { clubId: 'hun-1' })
  let bought = null
  let kid = null
  for (let year = 0; year < 2; year++) {
    while (c.date < c.calendar.at(-1).date) {
      const before = c
      c = playDay(c)
      count.watch(c, before)
      assert.deepEqual(legendsOf(c), count.club, c.date)
      if (year === 0 && !bought && c.date >= at(c, 'winter', 0)) {
        const p = target(c, {})
        const after = act(c, { type: 'MAKE_OFFER', playerId: p.id, amount: Math.round((p.value * 2) / 500) * 500 })
        if (after !== c) [c, bought] = [after, p]
      }
      if (year === 0 && !kid && c.date >= at(c, 'league', 4)) {
        kid = c.youth.u18.find((p) => p.age === 17 && p.position !== 'GK')
        c = promoteYouth(c, kid.id)
        // חזק מספיק כדי לשחק
        c = { ...c, players: { ...c.players, [kid.id]: { ...c.players[kid.id], overall: 95, potential: 95, attrs: Object.fromEntries(Object.keys(kid.attrs).map((key) => [key, 95])) } } }
      }
      if (year === 0 && c.players[kid?.id]?.season.apps >= 4 && c.date < at(c, 'league', 12)) {
        c = returnToYouth(c, kid.id)
        assert.ok(youthPlayers(c).some((p) => p.id === kid.id))
      }
    }
    valid(c)
    const totals = new Map(everyone(c).map((p) => [p.id, careerStats(p)]))
    const shown = [clubRecords(c), leagueRecords(c)]
    const end = c
    c = valid(next(c))
    // מעבר העונה לא מוסיף ולא מוריד כלום
    assert.deepEqual(legendsOf(c), count.club)
    assert.deepEqual(shown.map(strip), [clubRecords(c), leagueRecords(c)].map(strip))
    for (const p of everyone(c)) {
      assert.deepEqual(KEYS.map((k) => careerStats(p)[k]), count.career[p.id] ?? [0, 0, 0], p.id)
      if (totals.has(p.id)) assert.deepEqual(careerStats(p), totals.get(p.id))
      assert.ok(p.season.apps === 0 && p.elsewhere === undefined)
    }
    assert.ok(Object.values(end.legends).every((x) => x.goals >= x.base) && Object.values(c.legends).every((x) => x.goals === x.base))
  }
  assert.ok(c.legends[bought.id].goals < careerStats(c.players[bought.id] ?? { ...bought, past: [99, 999, 999] }).goals)
  assert.ok(count.career[kid.id][0] >= 4)
})
// base הוא מונה פנימי שמתאפס במעבר
const strip = (x) => JSON.parse(JSON.stringify(x, (key, v) => (key === 'base' ? undefined : v)))

test('שיאי המועדון והליגה תואמים לספירה ישירה מהמשחקים של שתי עונות', () => {
  let c = make({ seed: 11, clubId: 'hun-2' })
  const games = []
  const goals = [] // לכל שחקן ועונה
  for (let year = 0; year < 2; year++) {
    c = playSeason(c)
    games.push(...[...c.fixtures].sort((a, b) => a.date.localeCompare(b.date)).map((f) => ({ ...f, year: c.year })))
    for (const p of mine(c)) goals.push(p.season.goals)
    c = next(c)
  }
  const ours = games.filter((f) => [f.home, f.away].includes('hun-2'))
  const margin = (f) => Math.abs(f.result.home - f.result.away)
  let run = 0
  let longest = 0
  for (const f of ours) {
    run = (margin(f) || f.result.shootout) && winnerOf(f) === 'hun-2' ? run + 1 : 0
    longest = Math.max(longest, run)
  }
  const { win, streak, scorer, apps, goals: season } = clubRecords(c)
  assert.deepEqual([streak.best, streak.run], [longest, run])
  assert.equal(win.gf - win.ga, Math.max(...ours.filter((f) => margin(f) && winnerOf(f) === 'hun-2').map(margin)))
  assert.ok(win.winner === 'hun-2' && season.goals >= Math.max(...goals))
  assert.equal(scorer.goals, Math.max(...Object.values(c.legends).map((x) => x.goals)))
  assert.equal(apps.apps, Math.max(...Object.values(c.legends).map((x) => x.apps)))
  const league = leagueRecords(c)
  assert.equal(league.leagueWin.gf - league.leagueWin.ga, Math.max(...games.filter((f) => f.leagueId === 'hun' && f.comp !== 'cup').map(margin)))
  assert.equal(league.goals.goals, Math.max(...c.history.map((h) => h.scorer.goals)))
  const champions = c.history.map((h) => h.champions.league)
  assert.equal(league.champions.count, Math.max(...champions.map((id) => champions.filter((x) => x === id).length)))
})

test('רצף: ניצחון בפנדלים ממשיך, תיקו והפסד עוצרים, והרצף עובר מעונה לעונה', () => {
  const c = make()
  const [me, rival] = [c.clubId, 'isr-2']
  const game = (n, home, away, shootout = null) => ({ id: `g${n}`, comp: shootout ? 'cup' : 'league', leagueId: 'isr', date: `2026-10-${10 + n}`, home: me, away: rival, result: { home, away, shootout } })
  const with_ = (records, ...games) => recordsOf({ ...c, records: { ...c.records, streak: records }, fixtures: games })
  const start = { best: 5, year: 2025, run: 4 }
  assert.deepEqual(with_(start, game(1, 9, 8), game(2, 7, 7, [5, 4])).streak, { best: 6, year: 2026, run: 6 })
  assert.deepEqual(with_(start, game(1, 8, 8), game(2, 9, 1)).streak, { best: 5, year: 2025, run: 1 })
  assert.deepEqual(with_(start, game(1, 7, 7, [3, 4])).streak, { best: 5, year: 2025, run: 0 })
  // פנדלים הם לא "ניצחון גדול", ובשוויון נשאר השיא הראשון
  const { win } = with_(start, game(1, 7, 7, [5, 4]), game(2, 12, 6), game(3, 12, 6))
  assert.deepEqual([win.gf, win.ga, win.loser, win.year], [12, 6, rival, 2026])
  assert.equal(with_(start, game(1, 7, 7, [5, 4])).win, null)
})

test('עולם חדש: הכול ריק ותקין, ומשחקי הכנה ונוער לא נספרים', () => {
  let c = make()
  assert.deepEqual([c.legends, clubRecords(c).scorer, clubRecords(c).win, leagueRecords(c).champions, leagueRecords(c).goals], [{}, null, null, null, null])
  c = act(act(c, { type: 'BOOK_FRIENDLY', week: 0, rivalId: friendlyRivals(c, 0)[0].id }), { type: 'START_PREP' })
  c = act(c, { type: 'PLAY_PREP_GAME', gameId: c.prep[0].games[0].id })
  assert.ok(c.prep[0].games[0].result)
  assert.deepEqual(c.legends, {})
  assert.ok(mine(c).every((p) => careerStats(p).apps === 0))
  valid(c)
})

test('שיאים ואגדות פגומים נדחים', () => {
  const c = playDay(playDay(playDay(playDay(make()))))
  valid(c)
  const legend = (x) => Object.values(x.legends)[0]
  for (const fn of [
    (x) => delete x.legends,
    (x) => delete x.records,
    (x) => (legend(x).base = legend(x).goals + 1),
    (x) => (legend(x).apps = 'הרבה'),
    (x) => (x.records.win = { year: 2026, comp: 'league', winner: 'nobody', loser: 'isr-1', gf: 9, ga: 1 }),
    (x) => (x.records.win = { year: 2026, comp: 'league', winner: 'isr-2', loser: 'isr-1', gf: 1, ga: 9 }),
    (x) => (x.records.streak = { best: 2, year: 2026, run: 3 }),
    (x) => (Object.values(x.players)[0].past = [1, 2]),
    (x) => (Object.values(x.players)[0].awards = [{ type: 'best', year: 2026 }]),
  ]) {
    const x = structuredClone(c)
    fn(x)
    assert.throws(() => valid(x), /אינו שמירה תקינה/, `${fn}`)
  }
})

test('משחק חי: נרשם פעם אחת באגדות, בעונה ובקריירה, והציון העונתי תקין', () => {
  const c = kickoff(make())
  const m = createUserMatch(c)
  for (let i = 0; i < 60000 && m.phase !== 'finished'; i++) {
    if (m.awaiting) m.resume()
    m.step()
  }
  const result = m.result()
  const after = act(c, { type: 'FINISH_DAY', date: c.date, result })
  valid(after)
  const played = mine(c).filter((p) => result.players[p.id]?.played)
  assert.ok(played.length >= 7)
  assert.deepEqual(Object.keys(after.legends).sort(), played.map((p) => p.id).sort())
  for (const { id, position } of played) {
    const [p, stat] = [after.players[id], result.players[id]]
    assert.deepEqual(legendsOf(after)[id], [1, stat.goals, stat.saves])
    assert.deepEqual(KEYS.map((k) => careerStats(p)[k]), [1, stat.goals, stat.saves])
    assert.equal(p.season.conceded, position === 'GK' ? stat.conceded : undefined)
    assert.ok(stat.seconds < 120 ? p.season.rated === undefined : p.season.score >= 1 && p.season.score <= 10)
  }
})
