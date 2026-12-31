// ההנהלה: תקציבים, יעדים, אמון, אולטימטום, בקשות וחוזה המאמן
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as B from '../src/data/board.js'
import { YOUTH_SIDE } from '../src/data/prep.js'
import { closeBoard, boardBudgets, boardMatch, goalViews, judgeSeason, leagueGoalText, leaguePace, makeGoals, openBoard, renewBoard, reserveOf, trustReasons, trustTone, ultimatumText, winChance } from '../src/world/board.js'
import { awaitingCoach, closeCoachContract, coachLimit, coachTalkBlock, coachWeek, leaveAtEnd, makeRequest, needOf, negotiateCoach, requestBlock, requestPreview, surplusOf } from '../src/world/boardDeals.js'
import { addDays } from '../src/world/calendar.js'
import { EURO_KNOCKOUT } from '../src/world/cups.js'
import { upgradePlan } from '../src/world/facilities.js'
import { committedWages, wageCapRange } from '../src/world/finance.js'
import { isJobless, strengthOf, strengthPlace } from '../src/world/manager.js'
import { bookFriendly, nextGame, playPrepGame, startPrep } from '../src/world/prep.js'
import { PLAYOFF_TEAMS } from '../src/world/playoffs.js'
import { fresh, make, mine } from './helpers.js'

const base = make({ mode: 'manager' })
const me = base.clubId
const CLUB_IDS = Object.keys(base.clubs)
const round1 = (v) => Math.round(v * 10) / 10

const patch = (c, board) => ({ ...c, board: { ...c.board, ...board } })
const budget = (c, value) => ({ ...c, clubs: { ...c.clubs, [c.clubId]: { ...c.clubs[c.clubId], budget: value } } })
const money = (c, finance) => ({ ...c, finance: { ...c.finance, ...finance } })
const goal = (c, id) => c.board.goals.find((g) => g.id === id)

let serial = 0
// משחק שלי, עם תוצאה מנקודת המבט שלי (score = null: עוד לא שוחק)
const fx = (c, { comp = 'league', round = 0, home = true, rival = 'isr-2', score = [10, 8], shootout = null, date = c.date, ...extra } = {}) => ({
  id: `t-${serial++}`,
  comp,
  leagueId: comp === 'euro' ? null : 'isr',
  round,
  date,
  home: home ? c.clubId : rival,
  away: home ? rival : c.clubId,
  result: score && { home: score[home ? 0 : 1], away: score[home ? 1 : 0], shootout: shootout && (home ? shootout : [shootout[1], shootout[0]]) },
  ...extra,
})
const add = (c, ...list) => ({ ...c, fixtures: [...c.fixtures, ...list] })
const play = (c, opts, players = {}) => {
  const f = fx(c, opts)
  return boardMatch(add(c, f), f, { players })
}
const WIN = [10, 8]
const LOSS = [8, 10]
const DRAW = [8, 8]
const delta = (c, key) => c.board.log.filter((e) => e.key === key).reduce((s, e) => s + e.delta, 0)
// חוזק ההנהלה כך שמשחק ניטרלי נגד isr-2 יהיה בסיכוי שנבחר
const chanceAt = (c, gap) => patch(c, { strength: strengthOf(c, 'isr-2') + gap })

// ---------- תקציבים ----------

test('תקציבים: בתוך הקופה והרזרבה, ותקרת השכר לא מתחת להתחייבויות', () => {
  for (const clubId of ['isr-1', 'isr-10', 'hun-1', 'hun-8', 'mne-6']) {
    const c = { ...base, clubId }
    for (const treasury of [0, 100000, base.clubs[clubId].budget, 5e6]) {
      const x = budget(c, treasury)
      const b = boardBudgets(x)
      assert.equal(b.reserve, reserveOf(x))
      assert.ok(b.free >= 0 && b.free <= Math.max(0, treasury - b.reserve), clubId)
      assert.ok(b.transferBudget <= B.BUDGET.maxShare * b.free && b.transferBudget % 100 === 0)
      assert.ok(b.wageCap >= committedWages(x))
      assert.ok(b.staffCap % 10 === 0 && b.staffCap > 0)
    }
    assert.equal(boardBudgets(budget(c, 0)).transferBudget, 0)
  }
})

test('אמון ובונוס מהחוזה מגדילים את תקציב ההעברות', () => {
  const c = budget(base, 2e6)
  const at = (trust, bonus = 0) => boardBudgets(patch(c, { trust, contract: { ...c.board.contract, bonus } })).transferBudget
  assert.ok(at(20) < at(60) && at(60) < at(90))
  assert.ok(at(40, 20) > at(40))
})

test('פתיחת עונה: איפוס שדות, תקציבים, הודעה אחת, והבונוס מנוצל פעם אחת', () => {
  const rich = budget(base, 2e6)
  const used = patch(rich, {
    trust: 50, warned: true, played: 9, run: -4, youthApps: 7, graceUntil: 12,
    ultimatum: { since: rich.date, target: 4, points: 1, games: 1 }, contract: { years: 2, goal: 1, bonus: 20, next: null },
  })
  const opened = openBoard(used)
  const { board } = opened
  assert.deepEqual([board.warned, board.played, board.run, board.youthApps, board.ultimatum, board.graceUntil, board.trust], [false, 0, 0, 0, null, 0, 50])
  assert.equal(board.contract.bonus, 0)
  assert.equal(board.goals.length, 3)
  assert.equal(opened.finance.transferBudget, boardBudgets(used).transferBudget)
  assert.ok(opened.finance.transferBudget > openBoard(patch(rich, { trust: 50 })).finance.transferBudget)
  assert.ok(openBoard(opened).finance.transferBudget < opened.finance.transferBudget)
  const added = fresh(opened, used)
  assert.equal(added.length, 1)
  assert.ok(added[0].kind === 'board' && added[0].text.length <= 199)
  const owner = make()
  assert.equal(openBoard(owner), owner)
})

// ---------- יעדים ----------

const ladderOf = (teams) => ['title', 'final', ...Array.from({ length: teams - PLAYOFF_TEAMS }, (_, i) => PLAYOFF_TEAMS + i)]
const stepOf = (g) => (g.kind === 'place' ? g.place : g.kind)

test('יעד הליגה לפי המקום הצפוי, ורמת החוזה מזיזה דרגה אחת, אף פעם לא מקום אחרון', () => {
  for (const clubId of CLUB_IDS) {
    const c = { ...base, clubId }
    const { expected, teams, lead } = strengthPlace(c)
    const ladder = ladderOf(teams)
    const normal = expected === 1 ? (lead >= 3 ? 'title' : 'final') : expected <= 3 ? PLAYOFF_TEAMS : Math.min(expected + 1, teams - 1)
    const at = ladder.indexOf(normal)
    const [easy, mid, hard] = [0, 1, 2].map((level) => stepOf(makeGoals(patch(c, { contract: { ...c.board.contract, goal: level } }))[0]))
    assert.equal(mid, normal, clubId)
    assert.equal(hard, ladder[Math.max(0, at - 1)], clubId)
    assert.equal(easy, ladder[Math.min(ladder.length - 1, at + 1)], clubId)
    for (const v of [easy, mid, hard]) assert.ok(typeof v !== 'number' || v < teams, clubId)
  }
})

test('יעד גביע: אירופה לעשר החזקות במפעל, אחרת גביע המדינה', () => {
  const entrants = [...new Set(base.fixtures.filter((f) => f.comp === 'euro').flatMap((f) => [f.home, f.away]))]
  assert.equal(entrants.length, 16)
  const ranked = [...entrants].sort((a, b) => strengthOf(base, b) - strengthOf(base, a) || a.localeCompare(b, 'en', { numeric: true }))
  for (const clubId of CLUB_IDS) {
    const cup = makeGoals({ ...base, clubId })[1]
    const rank = ranked.indexOf(clubId)
    if (rank >= 0 && rank < 10) assert.deepEqual([cup.comp, cup.stage], ['euro', rank < 2 ? EURO_KNOCKOUT + 1 : EURO_KNOCKOUT], clubId)
    else assert.ok(cup.comp === 'cup' && cup.stage >= 1 && cup.stage <= 3, clubId)
  }
})

test('יעד נוסף: סוג ומספר לפי הסגל והכסף', () => {
  const kinds = new Set()
  for (const clubId of CLUB_IDS) {
    const c = { ...base, clubId }
    const extra = makeGoals(c)[2]
    kinds.add(extra.kind)
    if (extra.kind === 'youth') {
      const young = mine(c).filter((p) => p.age <= B.YOUTH_AGE).length
      assert.equal(extra.target, young >= 2 ? B.YOUTH_GOAL.each * Math.min(young, B.YOUTH_GOAL.players) : B.YOUTH_GOAL.min, clubId)
    } else if (extra.kind === 'cash') assert.ok(extra.target >= 5000 && extra.target % 1000 === 0, clubId)
    else assert.equal(extra.target, 95)
  }
  assert.ok(kinds.size > 1)
})

test('היעדים קבועים לאורך העונה', () => {
  const strip = (c) => c.board.goals.map(({ done: _done, ...g }) => g)
  let c = patch(base, { contract: { ...base.board.contract, goal: 2 } })
  for (let i = 0; i < 4; i++) c = play(c, { score: i % 2 ? WIN : LOSS })
  assert.deepEqual(strip(c), strip(base))
  assert.match(leagueGoalText(c), /^יעד: /)
})

// ---------- אמון ----------

test('אמון למשחק: יריבה חזקה שווה יותר, חוץ שווה יותר מבית', () => {
  const gain = (c, opts) => {
    const f = fx(c, opts)
    const next = boardMatch(add(c, f), f, { players: {} })
    const expected = round1(B.MATCH.k * (1 - winChance(c, f)) * (f.comp === 'league' ? 1 : B.MATCH.big))
    assert.equal(round1(next.board.trust - c.board.trust), expected)
    return expected
  }
  const strong = chanceAt(base, -8)
  const weak = chanceAt(base, 8)
  assert.ok(gain(strong) > gain(weak))
  assert.ok(gain(strong, { home: false }) > gain(strong))
  assert.equal(play(strong).board.log[0].key, 'strongWin')
  assert.equal(play(weak).board.log[0].key, 'win')
  assert.equal(play(weak, { score: LOSS }).board.log[0].key, 'weakLoss')
  assert.equal(play(strong, { score: LOSS }).board.log[0].key, 'loss')
  assert.equal(play(strong, { score: DRAW }).board.log[0].key, 'draw')
})

test('משחק גדול (גביע, אירופה, פלייאוף) שווה פי 1.25', () => {
  const c = chanceAt(base, 0)
  const league = delta(play(c, { neutral: true }), 'win')
  assert.equal(league, round1(B.MATCH.k * 0.5))
  for (const comp of ['cup', 'euro', 'playoff']) {
    assert.equal(delta(play(c, { comp, neutral: true, round: comp === 'playoff' ? 0 : 1 }), 'win'), round1(B.MATCH.k * 0.5 * B.MATCH.big), comp)
  }
})

test('רצפים מהמשחק השלישי, תיקו שובר רצף', () => {
  const at = (run, score) => play(patch(base, { run }), { score })
  assert.equal(delta(at(1, WIN), 'streakUp'), 0)
  assert.equal(delta(at(2, WIN), 'streakUp'), B.MATCH.streak)
  assert.equal(delta(at(-2, LOSS), 'streakDown'), -B.MATCH.streak)
  assert.equal(at(5, DRAW).board.run, 0)
  assert.equal(at(-5, WIN).board.run, 1)
  assert.equal(at(5, LOSS).board.run, -1)
})

test('תבוסה בבית מ-6 שערים, לא בחוץ ולא במגרש ניטרלי', () => {
  const rout = (opts) => delta(play(base, opts), 'rout')
  assert.equal(rout({ score: [5, 11] }), B.MATCH.rout)
  assert.equal(rout({ score: [6, 11] }), 0)
  assert.equal(rout({ score: [5, 11], home: false }), 0)
  assert.equal(rout({ score: [5, 11], neutral: true }), 0)
})

test('האמון נשאר בין 0 ל-100, ויומן האמון עד 20 רשומות', () => {
  assert.equal(play(patch(base, { trust: 99.9 })).board.trust, 100)
  assert.equal(play(patch(base, { trust: 0.3 }), { score: LOSS }).board.trust, 0)
  let c = base
  for (let i = 0; i < 24; i++) c = play(c, { score: DRAW, comp: 'league', date: addDays(c.date, i) })
  assert.equal(c.board.log.length, 20)
})

test('לפני 5 משחקי ליגה אין קצב, ואחריהם: מעל היעד מוסיף ומתחתיו מוריד', () => {
  const season = (score, n = 5) => add(base, ...Array.from({ length: n }, () => fx(base, { score })))
  assert.equal(leaguePace(base), null)
  assert.equal(leaguePace(season(WIN, 4)), null)
  assert.equal(leaguePace(season(WIN)), 'ahead')
  assert.equal(leaguePace(season([1, 20])), 'behind')
  const up = season(WIN)
  const f = up.fixtures.at(-1)
  assert.equal(delta(boardMatch(up, f, { players: {} }), 'onPace'), B.MATCH.pace)
  const down = season([1, 20])
  assert.equal(delta(boardMatch(down, down.fixtures.at(-1), { players: {} }), 'behind'), B.MATCH.behind)
  // משחק גביע לא מפעיל את הקצב
  assert.equal(delta(play(up, { comp: 'cup' }), 'onPace'), 0)
})

test('משחק שלא שלי ובלי תוצאה לא משנה כלום', () => {
  const other = { ...fx(base), home: 'isr-2', away: 'isr-3' }
  assert.equal(boardMatch(base, other, { players: {} }), base)
  assert.equal(boardMatch(base, fx(base, { score: null }), { players: {} }), base)
})

test('סיבות לשינוי באמון: 3 הגדולות מחמשת המועדים האחרונים, בלי זניחות', () => {
  const day = (i) => addDays(base.date, i)
  const e = (i, key, d) => ({ date: day(i), key, delta: d })
  const log = [e(0, 'trophy', 10), e(1, 'win', 2), e(2, 'win', 2), e(3, 'loss', -3), e(4, 'draw', 0.2), e(5, 'rout', -1.5), e(5, 'streakDown', -1)]
  const reasons = trustReasons(patch(base, { log }))
  assert.deepEqual(reasons.map((r) => [r.key, r.delta]), [['win', 4], ['loss', -3], ['rout', -1.5]])
  assert.deepEqual(reasons.map((r) => r.text), [B.REASONS.win, B.REASONS.loss, B.REASONS.rout])
  assert.deepEqual(trustReasons(patch(base, { log: [e(0, 'draw', 0.2)] })), [])
  assert.deepEqual([trustTone(60), trustTone(59.9), trustTone(35), trustTone(34.9)], ['high', 'mid', 'mid', 'low'])
})

test('אזהרה פעם אחת כשהאמון יורד מתחת ל-35', () => {
  const warnings = (c) => c.inbox.filter((m) => m.text.includes('מוטרדת')).length
  const c = chanceAt(patch(base, { trust: 36 }), 8)
  const first = play(c, { score: LOSS })
  assert.ok(first.board.trust < B.WARN_TRUST)
  assert.equal(first.board.warned, true)
  assert.equal(warnings(first), 1)
  assert.equal(warnings(play(first, { score: LOSS })), 1)
})

// ---------- אולטימטום ----------

// שלושה משחקים עתידיים בלבד, ניטרליים מול אותה יריבה, בסיכוי לפי gap
const ahead = (gap, n = 3, extra) => {
  const c = chanceAt(base, gap)
  const future = Array.from({ length: n }, (_, i) => fx(c, { score: null, neutral: true, date: addDays(c.date, 7 * (i + 1)) }))
  return patch({ ...c, fixtures: future }, { trust: 20, played: B.MIN_PLAYED - 1, warned: true, ...extra })
}
const lose = (c) => play(c, { score: LOSS, neutral: true })

test('אולטימטום נפתח רק מתחת ל-25, אחרי 6 משחקים ועם 3 משחקים ידועים', () => {
  assert.ok(lose(ahead(0)).board.ultimatum)
  assert.equal(lose(ahead(0, 3, { played: B.MIN_PLAYED - 2 })).board.ultimatum, null)
  assert.equal(lose(ahead(0, 3, { trust: 40 })).board.ultimatum, null)
  assert.equal(lose(ahead(0, 2)).board.ultimatum, null)
  assert.equal(lose(ahead(0, 3, { graceUntil: B.MIN_PLAYED + 4 })).board.ultimatum, null)
  const c = ahead(0)
  const opened = lose(c)
  const added = fresh(opened, c)
  assert.equal(added.length, 1)
  assert.ok(added[0].text.includes('4 נקודות') && added[0].text.length <= 199)
  assert.equal(ultimatumText(opened), 'אולטימטום: 0 מתוך 4 נקודות, נשארו 3 משחקים')
  assert.equal(ultimatumText(c), null)
})

test('יעד האולטימטום לפי קושי שלושת המשחקים: 3, 4 או 6', () => {
  assert.equal(lose(ahead(-30)).board.ultimatum.target, 3)
  assert.equal(lose(ahead(0)).board.ultimatum.target, 4)
  assert.equal(lose(ahead(30)).board.ultimatum.target, 6)
})

const under = (ultimatum = {}, extra) => patch(base, { trust: 10, warned: true, played: 8, ultimatum: { since: base.date, target: 6, points: 0, games: 0, ...ultimatum }, ...extra })

test('ניקוד אולטימטום: ניצחון 3 (גם בפנדלים), תיקו 1, הפסד 0 (גם בפנדלים)', () => {
  const points = (opts) => play(under(), opts).board.ultimatum.points
  assert.equal(points({ score: DRAW }), 1)
  assert.equal(points({ comp: 'euro', round: 0, score: DRAW }), 1)
  assert.equal(points({ score: LOSS }), 0)
  assert.equal(points({ comp: 'cup', score: DRAW, shootout: [3, 5] }), 0)
  assert.equal(points({ score: WIN }), 3)
  assert.equal(points({ comp: 'cup', score: DRAW, shootout: [5, 3] }), 3)
  assert.equal(ultimatumText(play(under({ games: 1 }), { score: DRAW })), 'אולטימטום: 1 מתוך 6 נקודות, נשאר משחק אחד')
})

test('הגעה מוקדמת ליעד: אמון 40 לפחות ו-6 משחקי חסד', () => {
  const c = play(under({ target: 3 }), { score: WIN })
  assert.equal(c.board.ultimatum, null)
  assert.equal(c.board.trust, B.SAFE_TRUST)
  assert.equal(c.board.graceUntil, c.board.played + B.GRACE_GAMES)
  assert.ok(delta(c, 'ultimatumMet') > 0)
  assert.ok(!isJobless(c))
  // אמון שכבר גבוה מ-40 לא יורד
  assert.ok(play(under({ target: 3 }, { trust: 70 }), { score: WIN }).board.trust > 70)
  // בתוך תקופת החסד לא נפתח אולטימטום חדש
  assert.equal(lose(patch(c, { trust: 10 })).board.ultimatum, null)
})

test('אולטימטום שנכשל אחרי 3 משחקים: פיטורים', () => {
  let c = under({ target: 4 })
  for (let i = 0; i < 3; i++) {
    assert.ok(!isJobless(c))
    c = play(c, { score: DRAW })
  }
  assert.ok(isJobless(c))
  assert.equal(c.manager.stints.at(-1).end.reason, 'ultimatum')
  assert.equal(c.board.ultimatum, null)
  assert.equal(play(c, { score: WIN }).board, c.board)
})

test('העונה נגמרה באמצע אולטימטום: מבוטל, או פיטורים מתחת ל-25, ושום דבר לא נתקע', () => {
  const saved = under({ games: 1 }, { trust: 30 })
  const kept = judgeSeason(saved)
  assert.ok(!isJobless(kept))
  assert.equal(kept.board.ultimatum, null)
  assert.equal(fresh(kept, saved).length, 1)
  const fired = judgeSeason(under({ games: 2 }, { trust: 20, warned: false }))
  assert.equal(fired.manager.stints.at(-1).end.reason, 'season')
  assert.equal(fired.board.ultimatum, null)
  const next = openBoard(renewBoard(kept))
  assert.deepEqual([next.board.ultimatum, next.board.graceUntil, next.board.played, ultimatumText(next)], [null, 0, 0, null])
})

test('פיטורים בסוף העונה: אמון מתחת ל-15 רק אחרי אזהרה', () => {
  const judge = (trust, warned) => isJobless(judgeSeason(patch(base, { trust, warned })))
  assert.equal(judge(14.9, true), true)
  assert.equal(judge(14.9, false), false)
  assert.equal(judge(15, true), false)
  const c = patch(base, { trust: 50 })
  assert.equal(judgeSeason(c), c)
})

test('קיץ: האמון זז רבע מהדרך ל-60, וחוזה חדש נכנס לתוקף', () => {
  assert.equal(renewBoard(patch(base, { trust: 20 })).board.trust, 30)
  assert.equal(renewBoard(patch(base, { trust: 100 })).board.trust, 90)
  const talk = { years: 1, goal: 1, bonus: 0, rounds: 0 }
  const old = renewBoard(patch(base, { talk, contract: { years: 2, goal: 2, bonus: 10, next: null } }))
  assert.deepEqual([old.board.contract, old.board.talk], [{ years: 1, goal: 2, bonus: 0, next: null }, null])
  const signed = renewBoard(patch(base, { contract: { years: 1, goal: 1, bonus: 0, next: { years: 3, goal: 2, bonus: 15 } } }))
  assert.deepEqual(signed.board.contract, { years: 3, goal: 2, bonus: 15, next: null })
})

// ---------- גביע, סוף עונה ותארים ----------

const cupBoard = (c = base) => patch(c, { goals: [c.board.goals[0], { id: 'cup', comp: 'cup', stage: 2, done: null }, c.board.goals[2]] })
const noCup = (c) => ({ ...c, fixtures: c.fixtures.filter((f) => f.comp !== 'cup') })

test('יעד הגביע נסגר כשהשלב הושג או בהדחה', () => {
  const c = cupBoard(noCup(base))
  const out = play(c, { comp: 'cup', round: 1, score: LOSS })
  assert.equal(goal(out, 'cup').done, false)
  assert.equal(delta(out, 'cupMissed'), B.SEASON.cupMissed)
  const open = play(c, { comp: 'cup', round: 1 })
  assert.equal(goal(open, 'cup').done, null)
  const through = play(add(c, fx(c, { comp: 'cup', round: 2, score: null })), { comp: 'cup', round: 1 })
  assert.equal(goal(through, 'cup').done, true)
  assert.equal(delta(through, 'cupMet'), B.SEASON.cupMet)
})

test('זכייה בגביע מוסיפה אמון של תואר', () => {
  const c = play(cupBoard(noCup(base)), { comp: 'cup', round: 3, neutral: true })
  assert.equal(delta(c, 'trophy'), B.TROPHY_TRUST.cup)
})

test('סוף עונה: יעד הליגה לפי מקום ופלייאוף', () => {
  const close = (league, entry) => {
    const c = patch(noCup(base), { trust: 50, goals: [{ id: 'league', done: null, ...league }] })
    const next = closeBoard(c, { position: 1, playoff: null, titles: [], ...entry })
    return [goal(next, 'league').done, round1(next.board.trust - 50)]
  }
  const { leagueMet, leagueNear, leagueFar } = B.SEASON
  const place = { kind: 'place', place: 6 }
  assert.deepEqual(close(place, { position: 6 }), [true, leagueMet])
  assert.deepEqual(close(place, { position: 7 }), [false, leagueNear])
  assert.deepEqual(close(place, { position: 8 }), [false, leagueFar])
  assert.deepEqual(close({ kind: 'place', place: 3 }, { position: 4, playoff: 'חצי גמר' }), [true, leagueMet])
  const final = { kind: 'final', place: null }
  assert.deepEqual(close(final, { playoff: 'גמר' }), [true, leagueMet])
  assert.deepEqual(close(final, { playoff: 'חצי גמר' }), [false, leagueNear])
  assert.deepEqual(close(final, {}), [false, leagueFar])
  const title = { kind: 'title', place: null }
  assert.deepEqual(close(title, { playoff: 'זוכה', titles: ['league'] }), [true, leagueMet])
  assert.deepEqual(close(title, { playoff: 'גמר' }), [false, leagueNear])
})

test('סוף עונה: יעדי גביע ונוסף פתוחים נסגרים, ויעד שכבר הוכרע לא נספר שוב', () => {
  const c = patch(cupBoard(noCup(base)), { youthApps: 12 })
  const goals = [{ ...c.board.goals[0], done: true }, c.board.goals[1], { id: 'extra', kind: 'youth', target: 12, done: null }]
  const next = closeBoard(patch(c, { goals }), { position: 1, playoff: null, titles: [] })
  assert.deepEqual(next.board.goals.map((g) => g.done), [true, false, true])
  assert.equal(round1(next.board.trust - c.board.trust), B.SEASON.cupMissed + B.SEASON.extraMet)
  assert.deepEqual(closeBoard(next, { position: 1 }).board, next.board)
})

// ---------- צעירים ----------

test('הופעות צעירים: רק שחקני הסגל שלי עד גיל 21 ששיחקו', () => {
  const [young, benched, old] = mine(base)
  const rival = Object.values(base.players).find((p) => p.clubId === 'isr-2')
  const ages = [[young, 21], [benched, 18], [old, 22], [rival, 18]]
  const c = { ...base, players: { ...base.players, ...Object.fromEntries(ages.map(([p, age]) => [p.id, { ...p, age }])) } }
  const others = Object.fromEntries(mine(c).map((p) => [p.id, { played: false }]))
  const players = { ...others, [young.id]: { played: true }, [old.id]: { played: true }, [rival.id]: { played: true } }
  assert.equal(play(c, {}, players).board.youthApps, 1)
})

test('משחקי הכנה לא נספרים אצל ההנהלה', () => {
  const open = startPrep(bookFriendly(base, 0, YOUTH_SIDE))
  const after = playPrepGame(open, nextGame(open).id)
  assert.notEqual(after, open)
  assert.deepEqual(after.board, base.board)
})

test('תצוגת יעדים: התקדמות מספרית, ויעד צעירים הושג', () => {
  const at = (youthApps) => goalViews(patch(base, { youthApps, goals: [base.board.goals[0], base.board.goals[1], { id: 'extra', kind: 'youth', target: 24, done: null }] }))
  const views = at(14)
  assert.deepEqual(views.map((v) => v.id), ['league', 'cup', 'extra'])
  for (const v of views) assert.ok(v.title && v.text && v.progress && ['done', 'missed', 'good', 'risk', 'open'].includes(v.state))
  assert.equal(views[2].progress, '14 מתוך 24 הופעות')
  assert.equal(views[2].state, 'open')
  assert.equal(at(24)[2].state, 'done')
})

// ---------- בקשות ----------

// קופה גדולה ותקרה קטנה יחסית, כך שיש עודף
const flush = (extra) => money(budget(patch(base, { trust: 80, ...extra }), 3e6), { transferBudget: 100000, wageCap: committedWages(base) + 500 })
const reply = (c, type) => c.board.requests[type]
const refused = (c, type, cap) => {
  const next = makeRequest(c, type, cap)
  const r = reply(next, type)
  assert.equal(r.ok, false, type)
  assert.match(r.text, /\d/)
  assert.ok(r.text.length <= 200)
  assert.deepEqual([next.finance, next.clubs, next.facilities], [c.finance, c.clubs, c.facilities])
  return r.text
}
const approved = (c, type, cap) => {
  const next = makeRequest(c, type, cap)
  const r = reply(next, type)
  assert.equal(r.ok, true, `${type}: ${r.text}`)
  assert.equal(r.date, c.date)
  assert.match(r.text, /\d/)
  assert.ok(r.text.length <= 200)
  return next
}

test('המתנה בין בקשות: 6 שבועות לכל בקשה, 19 לאותו סוג', () => {
  const sent = (days) => patch(flush(), { requests: { transfer: { date: addDays(base.date, -days), ok: true, text: '' } } })
  assert.match(requestBlock(sent(0), 'wages'), /6 שבועות/)
  assert.match(requestBlock(sent(41), 'wages'), /בעוד שבוע$/)
  assert.equal(requestBlock(sent(42), 'wages'), null)
  assert.match(requestBlock(sent(42), 'transfer'), /13 שבועות/)
  assert.match(requestBlock(sent(132), 'transfer'), /בעוד שבוע$/)
  assert.equal(requestBlock(sent(133), 'transfer'), null)
  const blocked = sent(1)
  assert.equal(makeRequest(blocked, 'wages'), blocked)
})

test('בקשה נחסמת במצב בעלים, בלי מועדון, בסוף העונה, בסוג לא מוכר ובמתקן מלא או בבנייה', () => {
  const owner = make()
  assert.ok(requestBlock(owner, 'transfer'))
  assert.equal(makeRequest(owner, 'transfer'), owner)
  assert.ok(requestBlock(flush(), 'nope'))
  assert.ok(requestBlock({ ...flush(), date: base.calendar.at(-1).date }, 'transfer'))
  const gone = judgeSeason(patch(flush(), { trust: 5, warned: true }))
  assert.ok(requestBlock(gone, 'transfer'))
  const full = { ...flush(), facilities: { training: { level: 5, weeksLeft: 0 }, academy: { level: 2, weeksLeft: 3 } } }
  assert.ok(requestBlock(full, 'training') && requestBlock(full, 'academy'))
})

test('רף האמון זז ב-8 לפי קצב הליגה', () => {
  const season = (score) => add(base, ...Array.from({ length: 5 }, () => fx(base, { score })))
  for (const { id, trust } of B.REQUESTS) {
    assert.equal(needOf(base, id), trust)
    assert.equal(needOf(season(WIN), id), trust - B.PACE_TRUST)
    assert.equal(needOf(season([1, 20]), id), trust + B.PACE_TRUST)
    assert.equal(requestPreview(base, id).need, trust)
  }
})

test('כל בקשה נדחית באמון נמוך, עם האמון והרף בתשובה', () => {
  const c = flush({ trust: 10 })
  for (const { id, trust } of B.REQUESTS) {
    const text = refused(c, id, c.finance.wageCap + 100)
    assert.ok(text.includes('10') && text.includes(String(trust)), text)
  }
})

test('תקציב העברות: אישור מהעודף בלבד, ודחייה בלי עודף', () => {
  const c = flush()
  const next = approved(c, 'transfer')
  assert.ok(next.finance.transferBudget - c.finance.transferBudget >= B.GRANT.min)
  assert.ok(surplusOf(next) >= 0)
  refused(budget(c, 0), 'transfer')
})

test('תקרת שכר: העלאה עד 10%, ודחייה בלי עודף', () => {
  const c = flush()
  const next = approved(c, 'wages')
  const raise = next.finance.wageCap - c.finance.wageCap
  assert.ok(raise >= B.GRANT.wageMin && raise <= c.finance.wageCap * B.GRANT.wageShare && raise % 10 === 0)
  assert.ok(surplusOf(next) >= 0)
  refused(budget(c, 0), 'wages')
})

test('המרה: רק בטווח, ולא נוגעים ברזרבה', () => {
  const c = money(flush(), { wageCap: committedWages(base) + 2000 })
  const cap = c.finance.wageCap
  const { min, max } = wageCapRange(c)
  for (const bad of [cap, cap + 5, max + 10, min - 10, undefined]) assert.equal(makeRequest(c, 'convert', bad), c, `${bad}`)
  const down = approved(c, 'convert', cap - 100)
  assert.equal(down.finance.transferBudget, c.finance.transferBudget + 100 * 38)
  const up = approved(c, 'convert', cap + 100)
  assert.equal(up.finance.wageCap, cap + 100)
  // קופה שכולה כמעט רזרבה: הגדלת תקציב ההעברות נדחית
  const tight = money(budget(c, reserveOf(c) + 1000), { transferBudget: 0 })
  refused(tight, 'convert', cap - 100)
})

const facility = (type, spare, transferBudget) => {
  const c = patch({ ...base, facilities: { training: { level: 2, weeksLeft: 0 }, academy: { level: 2, weeksLeft: 0 } } }, { trust: 80 })
  const plan = upgradePlan(c, type)
  return { c: money(budget(c, plan.cost + reserveOf(c) + spare), { transferBudget }), cost: plan.cost }
}

test('מתקנים: אישור מוריד את תקציב ההעברות לפי הצורך, ודחייה כשחסר כסף', () => {
  for (const type of ['training', 'academy']) {
    const { c, cost } = facility(type, 5050, 100000)
    assert.equal(requestPreview(c, type).transferAfter, 5000)
    const next = approved(c, type)
    assert.equal(next.finance.transferBudget, 5000)
    assert.equal(next.clubs[me].budget, c.clubs[me].budget - cost)
    assert.ok(next.facilities[type].weeksLeft > 0)
    const roomy = facility(type, 2e6, 1000)
    assert.equal(approved(roomy.c, type).finance.transferBudget, 1000)
    const poor = facility(type, -100, 1000)
    refused(poor.c, type)
    assert.equal(requestPreview(poor.c, type).transferAfter, null)
  }
})

test('מתקן שאושר מקטין את יעד הקופה בעלות, לא מתחת ל-0', () => {
  const { c, cost } = facility('training', 5000, 0)
  const withCash = (target) => patch(c, { goals: [c.board.goals[0], c.board.goals[1], { id: 'extra', kind: 'cash', target, done: null }] })
  assert.equal(goal(approved(withCash(cost + 7000), 'training'), 'extra').target, 7000)
  assert.equal(goal(approved(withCash(1000), 'training'), 'extra').target, 0)
})

// ---------- חוזה המאמן ----------

const lastYear = (trust, extra) => patch(base, { trust, contract: { years: 1, goal: 1, bonus: 0, next: null }, ...extra })
const inWeek = (c, week) => ({ ...c, date: c.calendar.find((e) => e.week === week).date })
const over = (c) => ({ ...c, date: c.calendar.at(-1).date })

test('הצעת חוזה משבוע 20 באמון 45, רק בעונה האחרונה', () => {
  const c = lastYear(B.COACH.trust)
  const early = inWeek(c, B.COACH.offerWeek - 1)
  assert.equal(coachWeek(early), early)
  const offered = coachWeek(inWeek(c, B.COACH.offerWeek))
  const { talk } = offered.board
  assert.deepEqual([talk.goal, talk.rounds], [1, 0])
  assert.ok(talk.years === 1 && talk.bonus % B.COACH.step === 0 && talk.bonus <= coachLimit(offered, talk.years, 1))
  assert.equal(coachWeek(offered), offered)
  const low = inWeek(lastYear(44), B.COACH.offerWeek)
  assert.equal(coachWeek(low), low)
  const twoYears = inWeek(patch(base, { trust: 80 }), B.COACH.offerWeek)
  assert.equal(coachWeek(twoYears), twoYears)
})

test('הודעה בשבוע 30 כשאין הצעה, וביטול הצעה באמון מתחת ל-35', () => {
  const c = inWeek(lastYear(40), B.COACH.noticeWeek)
  const told = coachWeek(c)
  const added = fresh(told, c)
  assert.equal(added.length, 1)
  assert.ok(added[0].text.includes('40') && added[0].text.includes('45') && added[0].text.length <= 199)
  assert.equal(told.board.talk, null)
  const talk = { years: 2, goal: 1, bonus: 5, rounds: 0 }
  assert.equal(coachWeek(lastYear(34, { talk })).board.talk, null)
  const kept = lastYear(35, { talk })
  assert.equal(coachWeek(kept), kept)
})

test('תקרת הבונוס: עולה עם אמון ויעד, יורדת עם אורך, ואורך מופרז נדחה', () => {
  const limit = (trust, years = 2, level = 1) => coachLimit(lastYear(trust), years, level)
  assert.ok(limit(60) < limit(70))
  assert.ok(limit(60, 2, 0) < limit(60, 2, 1) && limit(60, 2, 1) < limit(60, 2, 2))
  assert.ok(Math.abs(limit(60, 2) - limit(60, 3) - B.COACH.yearCost) < 1e-9)
  assert.equal(limit(60, 1), limit(60, 2))
  assert.equal(limit(50, 3), null)
  assert.equal(limit(54, 3), null)
  assert.equal(limit(60, 4), null)
  for (const t of [0, 45, 100]) for (const g of [0, 1, 2]) assert.ok(limit(t, 1, g) >= 0 && limit(t, 1, g) <= B.COACH.maxBonus)
})

test('מו"מ: עד 3 סבבים שסוגרים חצי מהפער, ואז רק חתימה על ההצעה האחרונה', () => {
  let c = lastYear(60, { talk: { years: 2, goal: 1, bonus: 0, rounds: 0 } })
  const ask = { years: 2, goal: 1, bonus: B.COACH.maxBonus }
  const limit = coachLimit(c, 2, 1)
  assert.ok(limit < ask.bonus)
  for (let round = 1; round <= B.COACH.maxRounds; round++) {
    const before = c.board.talk.bonus
    c = negotiateCoach(c, ask)
    const { talk } = c.board
    assert.equal(talk.rounds, round)
    // חצי הפער, מעוגל למעלה לכפולת 5, ולא מעל התקרה
    const middle = Math.ceil((Math.min(before, limit) + limit) / 2 / B.COACH.step) * B.COACH.step
    assert.equal(talk.bonus, Math.min(Math.floor(limit / B.COACH.step) * B.COACH.step, middle))
    assert.ok(talk.bonus <= limit)
  }
  assert.ok(coachTalkBlock(c, ask))
  assert.equal(negotiateCoach(c, ask), c)
  const last = { years: 2, goal: 1, bonus: c.board.talk.bonus }
  assert.equal(coachTalkBlock(c, last), null)
  const signed = negotiateCoach(c, last)
  assert.deepEqual([signed.board.contract.next, signed.board.talk], [last, null])
})

test('מו"מ: בקשה בתוך התקרה נחתמת מיד, ותנאים לא חוקיים נחסמים', () => {
  const c = lastYear(60, { talk: { years: 2, goal: 1, bonus: 0, rounds: 0 } })
  const good = { years: 2, goal: 2, bonus: 10 }
  assert.deepEqual(negotiateCoach(c, good).board.contract.next, good)
  for (const bad of [{ years: 4, goal: 1, bonus: 0 }, { years: 2, goal: 3, bonus: 0 }, { years: 2, goal: 1, bonus: 7 }, { years: 2, goal: 1, bonus: 35 }]) {
    assert.ok(coachTalkBlock(c, bad))
    assert.equal(negotiateCoach(c, bad), c)
  }
  const short = lastYear(50, { talk: { years: 1, goal: 1, bonus: 0, rounds: 0 } })
  assert.ok(coachTalkBlock(short, { years: 3, goal: 1, bonus: 0 }))
  assert.ok(coachTalkBlock(lastYear(60), good))
})

test('חוזה חדש נכנס לתוקף בקיץ, והבונוס משמש פעם אחת', () => {
  const c = budget(lastYear(60, { talk: { years: 2, goal: 2, bonus: 10, rounds: 0 } }), 2e6)
  const signed = negotiateCoach(c, { years: 2, goal: 2, bonus: 10 })
  const renewed = renewBoard(signed)
  assert.deepEqual(renewed.board.contract, { years: 2, goal: 2, bonus: 10, next: null })
  const opened = openBoard(renewed)
  assert.equal(opened.board.contract.bonus, 0)
  const without = openBoard(patch(renewed, { contract: { ...renewed.board.contract, bonus: 0 } }))
  assert.ok(opened.finance.transferBudget > without.finance.transferBudget)
})

test('סוף העונה האחרונה: הצעה ממתינה, ואפשר לחתום או לעזוב', () => {
  const closed = closeCoachContract(over(lastYear(50)))
  assert.ok(closed.board.talk && !isJobless(closed))
  assert.equal(awaitingCoach(closed), true)
  const signed = negotiateCoach(closed, { ...closed.board.talk })
  assert.equal(awaitingCoach(signed), false)
  assert.equal(leaveAtEnd(signed), signed)
  assert.equal(closeCoachContract(signed), signed)
  const left = leaveAtEnd(closed)
  assert.equal(left.manager.stints.at(-1).end.reason, 'contract')
  assert.equal(left.manager.reputation, closed.manager.reputation)
  assert.equal(awaitingCoach(left), false)
  // באמצע העונה אין מה לעזוב
  const mid = { ...closed, date: base.date }
  assert.equal(leaveAtEnd(mid), mid)
})

test('בלי הצעה בסוף החוזה: הקדנציה מסתיימת, ועם חוזה בתוקף לא קורה כלום', () => {
  const talk = { years: 2, goal: 1, bonus: 5, rounds: 0 }
  for (const c of [lastYear(44), lastYear(34, { talk })]) {
    const ended = closeCoachContract(over(c))
    assert.equal(ended.manager.stints.at(-1).end.reason, 'contract')
    assert.equal(ended.board.talk, null)
  }
  const two = over(patch(base, { trust: 20 }))
  assert.equal(closeCoachContract(two), two)
})
