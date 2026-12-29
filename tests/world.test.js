import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLUBS } from '../src/data/clubs.js'
import { LEAGUES } from '../src/data/leagues.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { listSaves, loadCareer, parseImport, saveCareer } from '../src/state/saves.js'
import { buildCalendar, endDate } from '../src/world/calendar.js'
import { isValidLineup, lineupIds, swapPlayers } from '../src/world/lineup.js'
import { createSchedule } from '../src/world/schedule.js'
import { leagueClubIds, squadOf, userFixture } from '../src/world/squads.js'
import { computeStandings, topScorers } from '../src/world/standings.js'
import { make, playDay, playSeason, kickoff } from './helpers.js'

const base = make()
const SIZES = { isr: 10, hun: 8, cro: 8, srb: 8, ita: 8, esp: 8, gre: 8, mne: 6 }
const memory = () => {
  const map = new Map()
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) }
}

test('8 ליגות, 64 קבוצות: 10 בישראל, 6 במונטנגרו, 8 בשאר', () => {
  assert.equal(CLUBS.length, 64)
  for (const l of LEAGUES) assert.equal(leagueClubIds(base, l.id).length, SIZES[l.id])
  assert.equal(CLUBS.find((c) => c.name === 'הפועל גוש זבולון').prestige, 63)
  assert.equal(CLUBS.find((c) => c.name === 'פרו רקו').prestige, 97)
  for (const c of CLUBS) {
    const squad = squadOf(base, c.id)
    assert.equal(squad.length, 17)
    assert.equal(squad.filter((p) => p.position === 'GK').length, 2)
    assert.equal(new Set(squad.map((p) => p.number)).size, 17)
    assert.equal(new Set(squad.map((p) => p.name)).size, 17)
    for (const p of squad) assert.ok(p.age >= 17 && p.age <= 36 && p.potential >= p.overall && p.overall <= 99)
  }
})

test('אותו seed יוצר אותו עולם, seed אחר יוצר עולם אחר', () => {
  assert.deepEqual(make(), base)
  assert.notDeepEqual(make({ seed: 43 }).players, base.players)
})

test('לוח ליגה: כל זוג נפגש בבית ובחוץ, משחק אחד לקבוצה במחזור, לכל גודל זוגי', () => {
  const calendar = buildCalendar(2026)
  const weekends = new Set(calendar.filter((e) => e.type === 'league').map((e) => e.date))
  for (const n of [4, 6, 8, 10]) {
    const ids = Array.from({ length: n }, (_, i) => `c${i}`)
    const fx = createSchedule('x', ids, 7, calendar)
    assert.equal(fx.length, n * (n - 1))
    assert.equal(new Set(fx.map((f) => `${f.home}>${f.away}`)).size, n * (n - 1))
    for (let r = 0; r < (n - 1) * 2; r++) {
      const round = fx.filter((f) => f.round === r)
      assert.equal(new Set(round.flatMap((f) => [f.home, f.away])).size, n)
      assert.equal(new Set(round.map((f) => f.date)).size, 1)
      assert.ok(weekends.has(round[0].date))
    }
    assert.equal(new Set(fx.map((f) => f.date)).size, (n - 1) * 2)
  }
  assert.throws(() => createSchedule('x', ['a', 'b', 'c'], 1))
  assert.throws(() => createSchedule('x', Array.from({ length: 12 }, (_, i) => `c${i}`), 1))
})

test('הרכב: 15 רשומים (7 במים ו-8 בספסל עם שוער מחליף אחד), שוער מתחלף רק עם שוער', () => {
  const squad = squadOf(base, 'isr-1')
  assert.ok(isValidLineup(base.lineup, squad))
  assert.equal(lineupIds(base.lineup).length, 15)
  assert.equal(base.lineup.bench.length, 8)
  assert.equal(base.lineup.bench.filter((id) => base.players[id].position === 'GK').length, 1)
  const outside = squad.find((p) => !lineupIds(base.lineup).includes(p.id))
  assert.ok(lineupIds(swapPlayers(base.lineup, base.lineup.starters.CF, outside.id, squad)).includes(outside.id))
  const { starters, bench } = base.lineup
  const benchField = bench.find((id) => base.players[id].position !== 'GK')
  const benchKeeper = bench.find((id) => base.players[id].position === 'GK')
  assert.equal(swapPlayers(base.lineup, starters.GK, benchField, squad), null)
  assert.equal(swapPlayers(base.lineup, starters.GK, benchKeeper, squad).starters.GK, benchKeeper)
  assert.equal(swapPlayers(base.lineup, starters.CF, benchField, squad).starters.CF, benchField)
})

test('עונה שלמה: כל המשחקים שוחקו, טבלאות עקביות, והשמירה תקינה בכל מועד', () => {
  const start = kickoff(base)
  const again = playDay(start)
  const f = userFixture(start)
  assert.equal(gameReducer({ slot: 1, career: start }, { type: 'FINISH_DAY', date: start.date }).career, start) // חסרה תוצאה
  assert.equal(gameReducer({ slot: 1, career: again }, { type: 'FINISH_DAY', date: start.date, result: f }).career, again) // סגירה כפולה

  const career = playSeason(base, (c) => parseImport(JSON.stringify({ career: c })))
  assert.equal(career.date, endDate(career.calendar))
  assert.ok(career.fixtures.every((x) => x.result))
  assert.equal(userFixture(career), undefined)
  for (const l of LEAGUES) {
    const ids = leagueClubIds(career, l.id)
    const fx = career.fixtures.filter((x) => x.comp === 'league' && x.leagueId === l.id)
    const table = computeStandings(ids, fx)
    assert.ok(table.every((r) => r.played === (ids.length - 1) * 2 && r.points === r.won * 3 + r.drawn))
    assert.equal(table.reduce((s, r) => s + r.gf - r.ga, 0), 0)
    assert.ok(topScorers(career.players, ids).length > 0)
  }
  const goals = career.fixtures.reduce((s, x) => s + x.result.home + x.result.away, 0)
  assert.equal(Object.values(career.players).reduce((s, p) => s + p.season.goals, 0), goals)
  for (const p of Object.values(career.players)) assert.ok(p.stamina >= 0 && p.stamina <= 100 && p.ratings.length <= 5)
})

test('יצירת קבוצה מחליפה מועדון קיים', () => {
  const c = make({ clubId: 'isr-8', customClub: { replaceId: 'isr-8', name: 'כרישי הצפון', colors: ['#112233', '#ffffff'] } })
  assert.equal(c.clubs['isr-8'].name, 'כרישי הצפון')
  assert.equal(Object.keys(c.clubs).length, 64)
})

test('שמירה, טעינה, גרסה קודמת וקובץ פגום', () => {
  const store = memory()
  saveCareer(2, base, store)
  assert.deepEqual(loadCareer(2, store), base)
  assert.deepEqual(listSaves(store).map((s) => Boolean(s.empty)), [true, false, true])
  store.setItem('waterpolo-manager:save:3', '{"career":{}}')
  assert.equal(listSaves(store)[2].broken, true)
  for (const [version, mark, error] of [
    [1, 'old', /גרסה אחרת/],
    [99, 'newer', /גרסה חדשה יותר/],
    [2, 'broken', /אינו שמירה תקינה/], // גרסה שאפשר להמיר, אבל הקובץ ריק
    [3, 'broken', /אינו שמירה תקינה/],
    [4, 'broken', /אינו שמירה תקינה/],
    [5, 'broken', /אינו שמירה תקינה/],
    [7, 'broken', /אינו שמירה תקינה/],
    ['2', 'broken', /גרסה אחרת/],
  ]) {
    store.setItem('waterpolo-manager:save:1', JSON.stringify({ career: { version } }))
    assert.equal(listSaves(store)[0][mark], true)
    assert.throws(() => loadCareer(1, store), error)
  }

  const corrupt = (fn) => {
    const c = structuredClone(base)
    fn(c)
    return () => parseImport(JSON.stringify({ career: c }))
  }
  assert.doesNotThrow(corrupt(() => {}))
  assert.throws(() => parseImport('לא json'))
  assert.throws(() => parseImport('null'))
  for (const fn of [
    (c) => (c.version = 99),
    (c) => (c.clubId = 'constructor'),
    (c) => (c.clubs['isr-1'].colors[0] = 'url(x)'),
    (c) => (c.clubs['isr-1'].budget = null),
    (c) => (c.players['isr-1-p1'].attrs.reflexes = '80'),
    (c) => delete c.players['hun-1-p1'],
    (c) => (c.lineup.starters.GK = c.lineup.starters.CF),
    (c) => c.fixtures.pop(),
    (c) => (c.date = '2026-10-10'), // משחקים שעברו בלי תוצאה
    (c) => (c.date = '2026-09-13'), // לא תאריך בלוח
    (c) => c.calendar.pop(),
    (c) => c.calendar.reverse(),
    (c) => (c.calendar[4].type = 'x'),
    (c) => (c.fixtures[0].date = '2026-10-04'),
    (c) => (c.tactics.attack = 'normal'),
    (c) => (c.tactics.attack = ['x']),
    (c) => (c.tactics.attack = []),
    (c) => (c.tactics.attack = ['counter', 'patient']), // סותרות
    (c) => (c.tactics.attack = ['center', 'wide', 'drive']),
    (c) => (c.tactics.defense = ['press', 'press']),
    (c) => (c.tactics.side = 'up'),
    (c) => (c.tactics.spot = 'CF'),
    (c) => delete c.training.units,
    (c) => delete c.training.units.zonal,
    (c) => (c.training.units.center = -1),
    (c) => (c.training.units.center = 1), // 13 יחידות ב-6 אימונים
    (c) => delete c.training.zonal,
    (c) => delete c.players['hun-1-p2'].sharpness,
    (c) => (c.players['hun-1-p2'].sharpness = 101),
    (c) => delete c.lineup.starters.CF,
    (c) => (c.lineup.starters.CF = ''),
    (c) => Object.assign(c.lineup.starters, { CF: null, GK: c.lineup.starters.LW }), // שחקן שדה בשער, גם בהרכב חלקי
    (c) => (c.training.sessions = 11),
    (c) => delete c.training.mandown,
    (c) => (c.players['isr-1-p2'].hand = 'x'),
    (c) => delete c.players['isr-1-p2'].height,
    (c) => (c.players['hun-1-p2'].injury = { type: 'x', days: 5 }),
    (c) => (c.players['hun-1-p2'].injury = { type: 'finger', days: 91 }),
    (c) => (c.players['hun-1-p2'].injury = { type: 'finger', weeks: 1 }),
    (c) => (c.players[c.lineup.starters.CF].injury = { type: 'finger', days: 5 }),
    (c) => c.youth.u18.splice(0, 5),
    (c) => (c.youth.u16 = [...c.youth.u16, ...c.youth.u18.slice(0, 1)]),
    (c) => delete c.youth.u16[3].marks,
    (c) => delete c.youth.tables.u18,
    (c) => (c.youth.tables.u18['hun-1'] = { played: 1, won: 1, drawn: 0, lost: 0, gf: 1, ga: 0, points: 3 }),
    (c) => (c.youth.watch.nobody = 50),
    (c) => delete c.staff,
    (c) => delete c.staff['hun-1'],
    (c) => (Object.values(c.staff['hun-1'])[0].level = 6),
    (c) => (Object.values(c.staff['hun-1'])[0].years = 0),
    (c) => (c.staff['isr-1'].boss = c.staffMarket[0]),
    (c) => (c.staffMarket[0].salary = null),
    (c) => c.market.listed.push('hun-1-p1'),
    (c) => (c.seeds.isr[0] = 'hun-1'),
    (c) => delete c.youth,
    (c) => c.history.push({}),
    (c) => (c.finance.wageCap = -1),
    (c) => delete c.market.pending,
    (c) => c.market.pending.push({ playerId: 'hun-1-p2', from: 'hun-1', to: 'hun-2', fee: 100 }),
    (c) => c.market.pending.push({ playerId: 'x', from: 'isr-1', to: 'hun-2', fee: 100 }),
  ])
    assert.throws(corrupt(fn), String(fn))
})
