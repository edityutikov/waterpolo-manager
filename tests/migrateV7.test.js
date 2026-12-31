// שמירות אמיתיות מגרסה 7 ללוח התאריכים של גרסה 8.
// v7: אמצע העונה השנייה, מועד 11, עם העברות ששולמו ומשא ומתן פתוח. v7-late: מועד 25, אחרי גמר ליגת האלופות, עם קדם-חוזים ופנייה פתוחה. v7-end: סוף העונה, לפני המעבר לבאה.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { OLD_CALENDAR, OLD_DAYS, toDates } from '../src/state/calendarV7.js'
import { migrateCareer } from '../src/state/migrate.js'
import { parseImport } from '../src/state/saves.js'
import { SEASON_WEEKS, addDays, buildCalendar, dateOfStage, endDate, isSeasonOver, isWindowOpen, weekOf } from '../src/world/calendar.js'
import { cupWinner } from '../src/world/cups.js'
import { committedWages, payroll } from '../src/world/finance.js'
import { champion, leagueTable } from '../src/world/playoffs.js'
import { bookFriendly, weekBlock } from '../src/world/prep.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { before11, mine, oldSeason, playSeason, valid } from './helpers.js'

const read = (name) => gunzipSync(readFileSync(new URL(`./fixtures/save-${name}.json.gz`, import.meta.url))).toString()
const text = { mid: read('v7'), late: read('v7-late') }
const old = Object.fromEntries(Object.entries(text).map(([k, t]) => [k, JSON.parse(t).career]))
const now = Object.fromEntries(Object.entries(text).map(([k, t]) => [k, parseImport(t)]))
const results = (c) => Object.fromEntries(c.fixtures.map((f) => [f.id, f.result]))
const round10 = (v) => Math.max(10, Math.round((v * 18) / 38 / 10) * 10)
const strip = ({ salary, ...p }) => (assert.ok(salary >= 0), p)
// השדות שנוספו ב-v9
const plain = ({ experience, leadership, face, mirrored, ...p }) => (assert.ok(experience >= 1 && leadership >= 1 && face && mirrored !== false), { ...p, season: oldSeason(p.season) })
const youngest = (end) => ({ ...end, youth: { ...end.youth, u18: end.youth.u18.filter((p) => p.age < 18) } })

for (const k of ['mid', 'late']) {
  test(`${k}: תוצאות, טבלה, שחקנים, חוזים וקופה נשמרים בדיוק`, () => {
    const [a, b] = [old[k], before11(now[k])]
    assert.deepEqual([a.version, b.version, 'day' in b], [7, 11, false])
    for (const key of ['seed', 'managerName', 'clubId', 'year', 'clubs', 'seeds', 'history', 'lineup', 'training', 'nextId']) assert.deepEqual(b[key], a[key], key)
    assert.deepEqual(b.tactics, { ...a.tactics, manUp: '4-2', manDown: 'zone' })
    assert.deepEqual(results(b), results(a))
    assert.deepEqual(b.fixtures.map((f) => [f.id, f.home, f.away, f.round]), a.fixtures.map((f) => [f.id, f.home, f.away, f.round]))
    for (const id of Object.keys(a.seeds)) assert.equal(leagueTable(b, id).reduce((s, r) => s + r.played, 0), 2 * a.fixtures.filter((f) => f.comp === 'league' && f.leagueId === id && f.result).length)
    for (const p of Object.values(a.players)) {
      assert.deepEqual(strip(plain(b.players[p.id])), strip(p))
      assert.equal(b.players[p.id].salary, p.salary ? round10(p.salary) : 0)
    }
    assert.deepEqual(b.finance.ledger.map((e) => [e.type, e.amount, e.note]), a.finance.ledger.map((e) => [e.type, e.amount, e.note]))
    assert.deepEqual([b.finance.transferBudget, b.finance.opening], [a.finance.transferBudget, a.finance.opening])
    assert.ok(b.finance.wageCap >= committedWages(b) && Math.abs(b.finance.wageCap / a.finance.wageCap - 18 / 38) < 0.02)
    // שכר של עונה שלמה נשאר אותו סכום
    assert.ok(Math.abs((payroll(b) * SEASON_WEEKS) / (payroll(a) * 18) - 1) < 0.02)
    assert.equal(b.unread, Math.min(b.inbox.length, a.unread + 4))
    assert.deepEqual(b.inbox.slice(4).map((m) => m.text), a.inbox.slice(0, b.inbox.length - 4).map((m) => m.text))
    assert.ok(b.inbox.every((m, i) => i === 0 || m.date <= b.inbox[i - 1].date), 'ההודעות נשארות מהחדשה לישנה')
  })

  test(`${k}: ההעברות הממתינות, הקדם-חוזים והמשא ומתן ממשיכים`, () => {
    const [a, b] = [old[k].market, now[k].market]
    const same = ({ salary, ...d }) => ({ ...d, salary: salary === undefined ? undefined : round10(salary) })
    assert.ok(a.pending.length > 0 && !isWindowOpen(now[k]))
    assert.deepEqual(b.pending.map((d) => ({ ...d, salary: d.salary })), a.pending.map(same))
    assert.deepEqual(b.offers.map((o) => [o.id, o.amount]), a.offers.map((o) => [o.id, o.amount]))
    assert.ok(b.offers.every((o) => o.expires === addDays(now[k].date, 21)))
    assert.deepEqual(b.approaches.map((x) => [x.playerId, x.clubId]), a.approaches.map((x) => [x.playerId, x.clubId]))
    assert.deepEqual([Object.keys(b.talks), Object.keys(b.contracts), b.listed], [Object.keys(a.talks), Object.keys(a.contracts), a.listed])
  })

  test(`${k}: ההמרה דטרמיניסטית ולא משנה את המקור, והמשך העונה תקין עד הבאה`, () => {
    assert.deepEqual(parseImport(text[k]), now[k])
    const source = structuredClone(old[k])
    migrateCareer(source)
    assert.deepEqual(source, old[k])
    const end = playSeason(now[k])
    valid(end)
    assert.ok(champion(end.fixtures, end.clubs[end.clubId].leagueId) && cupWinner(end.fixtures, 'euro'))
    assert.equal(end.history.length, old[k].history.length + 1)
    for (const [id, result] of Object.entries(results(old[k]))) if (result) assert.deepEqual(results(end)[id], result)
    const next = startNextSeason(youngest(end))
    assert.deepEqual(next.calendar, buildCalendar(next.year))
    for (const d of old[k].market.pending) if (next.players[d.playerId] && d.to === next.clubId) assert.equal(next.players[d.playerId].clubId, d.to)
    assert.ok(mine(next).every((p) => p.contract >= 0))
    valid(next)
  })
}

test('כל מועד אפשרי בגרסה 7 ממופה ללוח חוקי: מה ששוחק לפני המיקום, ומה שלא אחריו ולפי הסדר', () => {
  const base = old.mid
  for (const year of [2026, 2027, 2030]) {
    for (let day = 0; day <= OLD_DAYS; day++) {
      const c = toDates({ ...base, year, day, fixtures: [], inbox: [], finance: { ...base.finance, ledger: [] } })
      const at = (e) => dateOfStage(c.calendar, e.type, e.stage)
      assert.equal(new Set(c.calendar.map((e) => e.date)).size, c.calendar.length, `${day}: תאריך כפול`)
      assert.equal(new Set(c.calendar.map((e) => e.week)).size, SEASON_WEEKS + 1, `${day}: שבוע חסר`)
      assert.ok(c.calendar.some((e) => e.date === c.date))
      if (day < OLD_DAYS) OLD_CALENDAR.forEach((e, i) => assert.equal(at(e) < c.date, i < day, `${day}: ${e.type} ${e.stage}`))
      for (const type of ['league', 'cup', 'euro']) {
        const dates = OLD_CALENDAR.filter((e) => e.type === type).map(at)
        assert.ok(dates.every((d, i) => i === 0 || d > dates[i - 1]), `${day}: ${type}`)
      }
      if (day === 0) assert.deepEqual([c.date, c.calendar], [buildCalendar(year)[0].date, buildCalendar(year)])
    }
  }
})

test('עונה שהסתיימה בגרסה 7 נשארת סגורה, בלי פלייאוף בדיעבד, והעונה הבאה נפתחת בלוח החדש', () => {
  const a = JSON.parse(read('v7-end')).career
  assert.equal(a.day, OLD_DAYS)
  const c = migrateCareer(a)
  assert.ok(isSeasonOver(c) && c.date === endDate(c.calendar) && weekOf(c) === SEASON_WEEKS)
  assert.ok(!c.fixtures.some((f) => f.comp === 'playoff'))
  assert.match(c.inbox[3].text, /מהעונה הבאה/)
  valid(c)
  const next = startNextSeason(youngest(c))
  assert.deepEqual(next.seeds.mne, leagueTable(c, 'mne').map((r) => r.clubId)) // בלי פלייאוף: לפי הטבלה
  valid(next)
})

test('שמירת v7 פגומה נדחית', () => {
  for (const fn of [(c) => (c.day = 29), (c) => (c.day = 5), (c) => delete c.day, (c) => c.fixtures.pop(), (c) => (c.fixtures[0].day = 'x'), (c) => delete c.market]) {
    const c = structuredClone(old.mid)
    fn(c)
    assert.throws(() => parseImport(JSON.stringify({ career: c })), /אינו שמירה תקינה/, `${fn}`)
  }
})

test('אירועי ההכנה: ריקים אחרי המרה מ-v7, ואפשר לקבוע מיד', () => {
  for (const c of [now.mid, now.late, parseImport(read('v7-end'))]) assert.deepEqual(c.prep, [])
  const loaded = now.mid
  const week = Array.from({ length: SEASON_WEEKS }, (_, i) => i).find((w) => !weekBlock(loaded, w))
  const booked = bookFriendly(loaded, week, 'u18')
  assert.equal(booked.prep.length, 1)
  assert.deepEqual(valid(booked), booked)
})
