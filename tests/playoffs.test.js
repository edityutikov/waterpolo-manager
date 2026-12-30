// פלייאוף: שלושת הפורמטים, ביתיות, סיום מוקדם, פנדלים, אלופה, פרסים ומקומות באירופה
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LEAGUES } from '../src/data/leagues.js'
import { createUserMatch } from '../src/engine/createMatch.js'
import { advanceDay } from '../src/world/advanceDay.js'
import { isSeasonOver } from '../src/world/calendar.js'
import { isKnockout, winnerOf } from '../src/world/cups.js'
import { leaguePrize, playoffPrize, prizeUnit } from '../src/world/finance.js'
import { champion, clubSeries, finalRanking, leagueTable, playoffRun, seriesOf, seriesStatus, settlePlayoffs, winsNeeded } from '../src/world/playoffs.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { squadOf, userFixture } from '../src/world/squads.js'
import { at, make, playSeason, playUntil, valid } from './helpers.js'

const isMine = (c, f) => [f.home, f.away].includes(c.clubId)
const games = (c, leagueId) => c.fixtures.filter((f) => f.comp === 'playoff' && f.leagueId === leagueId)
const FORMAT = { isr: [1, 1], esp: [3, 3], hun: [3, 5], ita: [3, 5], srb: [3, 5], cro: [3, 5], gre: [3, 5], mne: [3, 5] }
// אותו פלייאוף בלי לשחק: winners קובע מי מנצחת בכל משחק לפי מספרו
const spring = (() => {
  const cache = {}
  return (clubId) => (cache[clubId] ??= playUntil(make({ clubId }), at(make(), 'playoff')))
})()
function run(career, pick) {
  let c = career
  for (const e of career.calendar.filter((x) => x.type === 'playoff')) {
    const fixtures = c.fixtures.map((f) => {
      if (f.comp !== 'playoff' || f.date !== e.date || f.result) return f
      const homeWins = pick(f) === f.home
      return { ...f, result: homeWins ? { home: 10, away: 8 } : { home: 9, away: 9, shootout: [3, 4] } }
    })
    c = settlePlayoffs({ ...c, date: e.date, fixtures })
  }
  return c
}
// highWins(f): האם המדורגת גבוה יותר (הביתית במשחק הראשון) מנצחת
const by = (career, highWins) => (f) => (highWins(f) === (f.game % 2 === 0) ? f.home : f.away)

test('פורמט לכל מדינה, וזיווגים 1 מול 4 ו-2 מול 3', () => {
  assert.deepEqual(Object.fromEntries(LEAGUES.map((l) => [l.id, l.playoff])), FORMAT)
  const c = spring('hun-1')
  valid(c)
  for (const { id } of LEAGUES) {
    const top = leagueTable(c, id).map((r) => r.clubId)
    assert.deepEqual(games(c, id).map((f) => [f.home, f.away, f.round, f.tie, f.game]), [[top[0], top[3], 0, 0, 0], [top[1], top[2], 0, 1, 0]])
    assert.ok(games(c, id).every((f) => Boolean(f.neutral) === (id === 'isr') && isKnockout(f)))
  }
})

test('סדרה מלאה: בית-חוץ-בית-חוץ-בית, הביתיות אצל המדורגת גבוה, וכל משחק בתאריך משלו', () => {
  const c = run(spring('hun-1'), by(null, (f) => f.game % 2 === 0)) // כל קבוצה מנצחת בבית
  for (const { id } of LEAGUES) {
    const [semi, final] = FORMAT[id]
    for (const [round, tie, length] of [[0, 0, semi], [0, 1, semi], [1, 0, final]]) {
      const s = seriesOf(c.fixtures, id, round, tie)
      assert.deepEqual([s.games.length, s.length, s.wins], [length, length, [winsNeeded(length), winsNeeded(length) - 1]])
      assert.deepEqual(s.games.map((f) => f.home), Array.from({ length }, (_, i) => s.ids[i % 2]))
      assert.equal(new Set(s.games.map((f) => f.date)).size, length)
      assert.ok(s.games.every((f) => c.calendar.some((e) => e.type === 'playoff' && e.date === f.date)))
      assert.equal(s.winner, s.ids[0])
    }
  }
  const dates = (id, round) => seriesOf(c.fixtures, id, round).games.map((f) => f.date)
  assert.deepEqual([dates('isr', 0), dates('isr', 1)], [['2027-04-24'], ['2027-05-01']])
  assert.deepEqual(dates('esp', 1), ['2027-05-05', '2027-05-08', '2027-05-22'])
  assert.deepEqual(dates('hun', 1), ['2027-05-05', '2027-05-08', '2027-05-22', '2027-05-26', '2027-05-29'])
})

test('הכרעה מוקדמת: אחרי 2 או 3 ניצחונות אין משחק נוסף, והאורחת יכולה לזכות בפנדלים', () => {
  const start = spring('hun-1')
  const c = run(start, by(null, () => false)) // המדורגת נמוך תמיד מנצחת, בבית ובפנדלים בחוץ
  for (const { id } of LEAGUES) {
    const [semi, final] = FORMAT[id]
    const top = leagueTable(start, id).map((r) => r.clubId)
    assert.deepEqual([0, 1].map((tie) => seriesOf(c.fixtures, id, 0, tie).winner), [top[3], top[2]])
    assert.equal(games(c, id).length, 2 * winsNeeded(semi) + winsNeeded(final))
    const s = seriesOf(c.fixtures, id, 1)
    assert.deepEqual(s.ids, [top[2], top[3]]) // הביתיות בגמר לפי העונה הסדירה
    assert.deepEqual([s.wins, champion(c.fixtures, id)], [[0, winsNeeded(final)], top[3]])
    assert.deepEqual(finalRanking(c, id).slice(0, 4), [top[3], top[2], top[0], top[1]])
  }
})

test('מצב הסדרה במילים, לפני כל משחק ואחרי ההכרעה', () => {
  const c = run(spring('hun-1'), by(null, (f) => f.game !== 1))
  const s = seriesOf(c.fixtures, 'hun', 1)
  const after = (n) => seriesOf(c.fixtures.map((f) => (f.comp === 'playoff' && f.leagueId === 'hun' && f.round === 1 && f.game >= n ? { ...f, result: null } : f)), 'hun', 1)
  const text = (n, i) => seriesStatus(after(n), s.ids[i]).replace(/[\u2066\u2069]/g, '')
  assert.deepEqual([text(0, 0), text(1, 0), text(1, 1), text(2, 0), text(3, 0)], ['שוויון 0–0 בסדרה', 'מובילים 1–0 בסדרה', 'בפיגור 0–1 בסדרה', 'שוויון 1–1 בסדרה', 'מובילים 2–1 בסדרה'])
  assert.deepEqual([0, 1].map((i) => text(5, i)), ['ניצחתם 3–1 בסדרה', 'הפסדתם 1–3 בסדרה'])
  assert.equal(seriesStatus(seriesOf(c.fixtures, 'isr', 1), seriesOf(c.fixtures, 'isr', 1).ids[0]), null)
})

test('אין תיקו: בסימולציה ובמשחק חי, תיקו אחרי 4 רבעים הולך ישר לפנדלים', () => {
  let shootouts = 0
  for (const clubId of ['isr-1', 'hun-1', 'mne-6']) {
    for (const f of playSeason(make({ clubId })).fixtures.filter((x) => x.comp === 'playoff')) {
      assert.ok(f.result.home !== f.result.away || f.result.shootout[0] !== f.result.shootout[1], f.id)
      if (f.result.shootout) shootouts++
      assert.ok(winnerOf(f))
    }
  }
  assert.ok(shootouts > 0)

  // משחק חי שמסתיים בתיקו: משווים את התוצאה בשניות האחרונות (זריקה יכולה להיות באוויר עד הצפירה)
  const base = spring('mne-1')
  assert.equal(userFixture(base).comp, 'playoff')
  const m = createUserMatch(base)
  const seen = new Set()
  for (let i = 0; i < 60000 && m.phase !== 'finished'; i++) {
    if (m.awaiting) {
      seen.add(m.awaiting)
      m.resume()
    }
    if (m.quarter === 4 && m.clock > 0 && m.clock < 5 && m.ball.mode !== 'shot') {
      for (const t of m.teams) Object.assign(t, { score: 8, quarters: [2, 2, 2, 2] })
    }
    m.step()
  }
  const found = { result: m.result(), seen }
  assert.ok(found.seen.has('shootout') && found.result.home === found.result.away)
  const next = advanceDay(base, found.result)
  const s = clubSeries(next, 'mne-1')
  assert.equal(s.wins[0] + s.wins[1], 1)
  valid(next)
})

test('עונה שלמה: השמירה תקינה בכל מועד, האלופה היא מנצחת הגמר, והכרטיסים לאירופה לפי הפלייאוף', () => {
  for (const clubId of ['isr-10', 'hun-1', 'esp-1']) {
    const end = playSeason(make({ clubId }), (c) => c.date > at(c, 'league', 16) && valid(c))
    const { leagueId } = end.clubs[clubId]
    const [h] = end.history
    assert.equal(h.champions.league, champion(end.fixtures, leagueId))
    assert.equal(h.titles.includes('league'), champion(end.fixtures, leagueId) === clubId)
    assert.equal(h.playoff, playoffRun(end, clubId))
    assert.equal(h.position, leagueTable(end, leagueId).findIndex((r) => r.clubId === clubId) + 1)
    assert.equal(h.playoff === null, h.position > 4)
    const next = startNextSeason({ ...end, youth: { ...end.youth, u18: end.youth.u18.filter((p) => p.age < 18) } })
    for (const { id } of LEAGUES) {
      const s = seriesOf(end.fixtures, id, 1)
      const expected = [s.winner, s.loser, ...leagueTable(end, id).map((r) => r.clubId).filter((x) => x !== s.winner && x !== s.loser)]
      assert.deepEqual(next.seeds[id], expected)
      const euro = new Set(next.fixtures.filter((f) => f.comp === 'euro').flatMap((f) => [f.home, f.away]))
      assert.ok(euro.has(s.winner) && euro.has(s.loser))
    }
    valid(next)
  }
})

test('מי שסיימה מתחת למקום 4: אין לה משחקים אחרי העונה הסדירה, והלוח ממשיך עד הסוף', () => {
  const c = spring('isr-10')
  assert.ok(!games(c, 'isr').some((f) => isMine(c, f)))
  assert.match(c.inbox.map((m) => m.text).join(), /רק 4 הראשונות עולות לפלייאוף/)
  let x = c
  while (!isSeasonOver(x)) {
    assert.equal(userFixture(x), undefined)
    x = advanceDay(x)
  }
  assert.equal(x.history[0].playoff, null)
  valid(x)
})

test('מענקים: סך הליגה והפלייאוף נשאר ברמה של טבלה בלבד, והפרס נכנס ליומן', () => {
  const total = (n) => Array.from({ length: n }, (_, i) => leaguePrize(1e5, i, n)).reduce((s, v) => s + v, 0) + 2 * playoffPrize(1e5, 0, false) + playoffPrize(1e5, 1, true) + playoffPrize(1e5, 1, false)
  const before = (n) => Array.from({ length: n }, (_, i) => 1e5 * (8 - (7 * i) / (n - 1))).reduce((s, v) => s + v, 0)
  for (const n of [6, 8, 10]) assert.ok(Math.abs(total(n) / before(n) - 1) < 0.08, `${n}: ${total(n) / before(n)}`)
  const start = spring('hun-1')
  const c = run(start, by(null, () => true))
  const s = clubSeries(c, 'hun-1')
  const paid = c.finance.ledger.filter((e) => e.type === 'prize' && e.note.startsWith('פלייאוף')).reduce((sum, e) => sum + e.amount, 0)
  const unit = prizeUnit(start.clubs, 'hun')
  assert.equal(paid, playoffPrize(unit, s.round, s.winner === 'hun-1'))
  assert.equal(squadOf(c, 'hun-1').length, squadOf(start, 'hun-1').length)
})
