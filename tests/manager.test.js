// פרופיל המאמן: מוניטין, מאזן, תארים, סוף קדנציה ושחזור משמירה ישנה
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_NAME, REPUTATION } from '../src/data/board.js'
import { YOUTH_SIDE } from '../src/data/prep.js'
import { boardMatch } from '../src/world/board.js'
import { closeManagerSeason, endTenure, growReputation, isJobless, matchOutcome, pastManager, prestigePlace, recordMatch, startReputation, strengthOf, trophyOf } from '../src/world/manager.js'
import { bookFriendly, bookTournament, nextGame, playPrepGame, startPrep, tournamentBlock } from '../src/world/prep.js'
import { candidates } from '../src/world/tournament.js'
import { fresh, make } from './helpers.js'

const mgr = (extra) => make({ mode: 'manager', ...extra })
const base = mgr()
const me = base.clubId

// משחק מומצא שלי, עם תוצאה מנקודת המבט שלי
const fx = (c, { comp = 'league', round = 0, home = true, rival = 'isr-2', score = [10, 8], shootout = null, ...extra } = {}) => ({
  id: `t-${comp}-${round}-${rival}`,
  comp,
  leagueId: comp === 'euro' ? null : 'isr',
  round,
  date: c.date,
  home: home ? c.clubId : rival,
  away: home ? rival : c.clubId,
  result: { home: score[home ? 0 : 1], away: score[home ? 1 : 0], shootout: shootout && (home ? shootout : [shootout[1], shootout[0]]) },
  ...extra,
})
const record = (c, opts) => {
  const f = fx(c, opts)
  return recordMatch({ ...c, fixtures: [...c.fixtures, f] }, f)
}
const withRep = (c, reputation) => ({ ...c, manager: { ...c.manager, reputation } })
const counts = ({ matches, wins, draws, losses }) => [matches, wins, draws, losses]

test('פרופיל חדש: שדות ריקים, מוניטין פתיחה לפי יוקרה, ובמצב בעלים אין הנהלה', () => {
  const { manager } = base
  assert.deepEqual(counts(manager), [0, 0, 0, 0])
  assert.deepEqual([manager.seasonsManaged, manager.trophies, manager.stints.length], [0, { league: 0, cup: 0, euro: 0 }, 1])
  const [stint] = manager.stints
  assert.deepEqual([stint.clubId, stint.from, stint.seasons, stint.end], [me, base.year, 0, null])
  assert.equal(manager.name, 'אדי')
  assert.deepEqual([startReputation(47), startReputation(63), startReputation(97)], [17, 29, 54])
  assert.equal(manager.reputation, 29)
  assert.equal(mgr({ clubId: 'isr-10' }).manager.reputation, 17)
  assert.equal(mgr({ clubId: 'hun-1' }).manager.reputation, 54)
  assert.ok(base.board)
  assert.equal(make().board, null)
  assert.equal(make().mode, 'owner')
})

test('שם ריק מקבל את שם ברירת המחדל', () => {
  const c = mgr({ managerName: '   ' })
  assert.equal(c.manager.name, DEFAULT_NAME)
})

test('מאזן: ניצחון, תיקו והפסד, והכרעה בפנדלים היא ניצחון או הפסד', () => {
  let c = record(base, { score: [10, 8] })
  c = record(c, { score: [8, 8] })
  c = record(c, { score: [7, 9], home: false })
  c = record(c, { comp: 'cup', score: [9, 9], shootout: [5, 4] })
  c = record(c, { comp: 'cup', score: [9, 9], shootout: [3, 4], home: false })
  assert.deepEqual(counts(c.manager), [5, 2, 1, 2])
  assert.deepEqual(counts(c.manager.stints[0]), [5, 2, 1, 2])
  assert.equal(matchOutcome(fx(c, { comp: 'euro', round: 1, score: [8, 8] }), me), 'draw')
})

test('משחק שלא שלי או בלי תוצאה לא נספר, ומוחזר אותו אובייקט', () => {
  const other = { ...fx(base), home: 'isr-2', away: 'isr-3' }
  assert.equal(recordMatch(base, other), base)
  assert.equal(recordMatch(base, { ...fx(base), result: null }), base)
  assert.equal(growReputation(base, 0), base)
  assert.equal(boardMatch(make(), fx(base), { players: {} }).board, null)
})

test('משחקי הכנה וטורניר לא נספרים בפרופיל', () => {
  const friendly = startPrep(bookFriendly(base, 0, YOUTH_SIDE))
  const played = playPrepGame(friendly, nextGame(friendly).id)
  assert.notEqual(played, friendly)
  assert.deepEqual(played.manager, base.manager)

  const clubs = candidates(base, 0).filter((x) => x.fee !== null).slice(0, 3).map((x) => x.id)
  assert.equal(tournamentBlock(base, 0, 'final4', clubs), null)
  const open = startPrep(bookTournament(base, 0, 'final4', clubs))
  const after = playPrepGame(open, nextGame(open).id)
  assert.notEqual(after, open)
  assert.deepEqual(after.manager, base.manager)
  assert.deepEqual(after.board, base.board)
})

test('תואר ליגה נספר פעם אחת, רק במשחק שהכריע את הגמר', () => {
  const semi = fx(base, { comp: 'playoff', round: 0, tie: 0, game: 0 })
  assert.equal(trophyOf({ ...base, fixtures: [semi] }, semi), null)
  const final = fx(base, { comp: 'playoff', round: 1, tie: 0, game: 0, neutral: true })
  const c = recordMatch({ ...base, fixtures: [...base.fixtures, final] }, final)
  assert.deepEqual(c.manager.trophies, { league: 1, cup: 0, euro: 0 })
  assert.deepEqual(c.manager.stints[0].trophies, c.manager.trophies)
  assert.equal(c.manager.reputation, 29 + REPUTATION.trophies.league)
})

test('תואר גביע ואירופה רק בניצחון בגמר', () => {
  assert.equal(record(base, { comp: 'cup', round: 2 }).manager.trophies.cup, 0)
  assert.equal(record(base, { comp: 'cup', round: 3, score: [5, 9] }).manager.trophies.cup, 0)
  const cup = record(base, { comp: 'cup', round: 3, score: [9, 9], shootout: [5, 3] })
  assert.deepEqual(cup.manager.trophies, { league: 0, cup: 1, euro: 0 })
  assert.equal(cup.manager.reputation, 29 + REPUTATION.trophies.cup)
  const euro = record(base, { comp: 'euro', round: 5 })
  assert.deepEqual(euro.manager.trophies, { league: 0, cup: 0, euro: 1 })
  assert.equal(euro.manager.reputation, 29 + REPUTATION.trophies.euro)
})

test('בונוס הפתעה: ניצחון בגביע או באירופה על יריבה חזקה בהרבה', () => {
  assert.ok(strengthOf(base, 'hun-1') - strengthOf(base, me) >= REPUTATION.upsetGap)
  assert.equal(record(base, { comp: 'cup', rival: 'hun-1' }).manager.reputation, 29.5)
  assert.equal(record(base, { comp: 'euro', rival: 'hun-1' }).manager.reputation, 29.5)
  assert.equal(record(base, { comp: 'league', rival: 'hun-1' }).manager.reputation, 29)
  assert.equal(record(base, { comp: 'cup', rival: 'hun-1', score: [3, 9] }).manager.reputation, 29)
  assert.equal(record(base, { comp: 'cup', rival: 'isr-10' }).manager.reputation, 29)
})

test('מוניטין: עליות נחלשות, ירידות לא, ותמיד בין 1 ל-100', () => {
  const gain = (rep) => growReputation(withRep(base, rep), 4).manager.reputation - rep
  assert.equal(gain(29), 4)
  assert.ok(Math.abs(gain(68) - 2) < 1e-9) // (63+25-68)/40 = 0.5
  assert.ok(Math.abs(gain(90) - 0.6) < 1e-9) // לא פחות מ-15%
  assert.equal(growReputation(withRep(base, 90), -4).manager.reputation, 86)
  assert.equal(growReputation(withRep(base, 99.9), 8).manager.reputation, 100)
  assert.equal(growReputation(withRep(base, 3), -20).manager.reputation, 1)
})

test('סוף עונה: עונה נספרת, והמוניטין זז לפי המקום מול הציפייה ויעד הליגה', () => {
  assert.equal(prestigePlace(base).expected, 1)
  const owner = make()
  const third = closeManagerSeason(owner, { position: 3 })
  assert.deepEqual([third.manager.seasonsManaged, third.manager.stints[0].seasons, third.manager.reputation], [1, 1, 27])
  assert.equal(closeManagerSeason(owner, { position: 10 }).manager.reputation, 29 - REPUTATION.maxPlace)
  const weak = make({ clubId: 'isr-10' })
  assert.equal(closeManagerSeason(weak, { position: 1 }).manager.reputation, 17 + REPUTATION.maxPlace)
  const done = (value) => ({ ...base, board: { ...base.board, goals: base.board.goals.map((g) => (g.id === 'league' ? { ...g, done: value } : g)) } })
  assert.equal(closeManagerSeason(done(true), { position: 1 }).manager.reputation, 31)
  assert.equal(closeManagerSeason(done(false), { position: 1 }).manager.reputation, 27)
  assert.equal(closeManagerSeason(done(null), { position: 1 }).manager.reputation, 29)
})

test('סוף קדנציה: קנס בפיטורים, בלי קנס בסוף חוזה, והודעה אחת', () => {
  const open = { ...base, board: { ...base.board, trust: 22.6, ultimatum: { since: base.date, target: 4, points: 0, games: 1 }, talk: { years: 1, goal: 1, bonus: 0, rounds: 0 } } }
  for (const [reason, rep, cost] of [['ultimatum', 23, -6], ['season', 23, -6], ['contract', 29, 0], ['resigned', 27, -2], ['moved', 29, 0]]) {
    const c = endTenure(open, reason)
    assert.ok(isJobless(c))
    assert.deepEqual(c.manager.stints[0].end, { date: base.date, year: base.year, reason, trust: 23, cost })
    assert.equal(c.manager.reputation, rep)
    assert.deepEqual([c.board.ultimatum, c.board.talk], [null, null])
    const added = fresh(c, open)
    assert.equal(added.length, 1)
    assert.ok(added[0].text.length <= 199)
  }
})

test('מאמן בלי מועדון: שום פעולה לא משנה כלום', () => {
  const c = endTenure(base, 'season')
  assert.equal(endTenure(c, 'contract'), c)
  assert.equal(record(c).manager, c.manager)
  assert.equal(recordMatch(c, fx(c)), c)
  assert.equal(growReputation(c, 5), c)
  assert.equal(closeManagerSeason(c, { position: 1 }), c)
  assert.equal(boardMatch(c, fx(c), { players: {} }), c)
})

const season = (year, won, drawn, lost, titles = []) => ({ year, position: 1, won, drawn, lost, titles })
const old = (history, fixtures, year = 2028) => {
  const { manager: _manager, ...rest } = make()
  return { ...rest, managerName: 'אדי', year, history, fixtures }
}

test('שמירה ישנה: הפרופיל משוחזר מההיסטוריה ומהמשחקים של העונה', () => {
  const played = [fx(base, { score: [10, 8] }), fx(base, { comp: 'cup', score: [5, 9] }), { ...fx(base), result: null }]
  const c = old([season(2026, 10, 2, 6, ['league']), season(2027, 12, 1, 5)], played)
  const p = pastManager(c)
  assert.equal(p.name, 'אדי')
  assert.deepEqual(counts(p), [38, 23, 3, 12])
  assert.deepEqual([p.seasonsManaged, p.trophies], [2, { league: 1, cup: 0, euro: 0 }])
  assert.equal(p.stints.length, 1)
  const [s] = p.stints
  assert.deepEqual([s.clubId, s.from, s.seasons, s.end, s.trophies], [c.clubId, 2026, 2, null, p.trophies])
  assert.deepEqual(counts(s), counts(p))
  assert.equal(p.reputation, 29 + REPUTATION.trophies.league)
})

test('שמירה ישנה בסוף עונה: העונה הנוכחית לא נספרת פעמיים', () => {
  const played = [fx(base, { comp: 'cup', round: 3 }), fx(base, { score: [8, 8] })]
  const p = pastManager(old([season(2026, 1, 1, 0, ['cup'])], played, 2026))
  assert.deepEqual(counts(p), [2, 1, 1, 0])
  assert.deepEqual([p.seasonsManaged, p.trophies.cup], [1, 1])
  // בלי רשומה בהיסטוריה לעונה הזו: הגביע נלקח מהלוח
  assert.equal(pastManager(old([], played, 2026)).trophies.cup, 1)
})
