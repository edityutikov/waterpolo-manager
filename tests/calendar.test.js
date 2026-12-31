// לוח העונה, ההתקדמות השבועית, הדילוג לאירוע הבא, ותצוגת השבועות
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gameReducer } from '../src/state/gameReducer.js'
import { advance, stopReason } from '../src/world/advance.js'
import { LEAGUE_WEEKS, SEASON_WEEKS, addDays, bosmanDate, buildCalendar, daysBetween, endDate, isSeasonOver, leagueSlot, weekOf } from '../src/world/calendar.js'
import { squadOf, userFixture } from '../src/world/squads.js'
import { seasonWeeks, weekView } from '../src/world/weekView.js'
import { at, kickoff, make, mine, playDay, playSeason, playUntil, valid } from './helpers.js'

const skip = (career) => gameReducer({ slot: 1, career, stop: null }, { type: 'NEXT_EVENT', date: career.date })
const month = (date) => Number(date.slice(5, 7))
const only = (calendar, type) => calendar.filter((e) => e.type === type).map((e) => e.date)
const isMine = (c, f) => [f.home, f.away].includes(c.clubId)

test('מבנה העונה, בכל שנה: ספטמבר עד סוף מאי, 38 שבועות, פגרה בלי משחקים וגמרים במאי', () => {
  for (let year = 2026; year <= 2040; year++) {
    const calendar = buildCalendar(year)
    assert.ok(calendar.every((e, i) => i === 0 || e.date > calendar[i - 1].date), 'תאריך אחד לכל אירוע, בסדר עולה')
    assert.deepEqual([...new Set(calendar.map((e) => e.week))], Array.from({ length: SEASON_WEEKS + 1 }, (_, i) => i))
    const of = (type) => only(calendar, type)
    assert.deepEqual(['preseason', 'league', 'cup', 'euro', 'winter', 'playoff', 'end'].map((t) => of(t).length), [3, 18, 4, 6, 6, 8, 1])
    assert.ok(of('preseason').every((d) => month(d) === 9 || d.endsWith('-10-01')), `${year}`)
    const league = of('league')
    assert.ok(month(league[0]) === 10 || league[0].endsWith('-09-29') || league[0].endsWith('-09-30'))
    assert.ok(month(league[8]) === 12 && month(league[9]) === 2 && month(league[17]) === 4)
    const winter = of('winter')
    assert.ok(month(winter[0]) === 12 && month(winter[5]) <= 2)
    assert.ok(calendar.filter((e) => e.date >= winter[0] && e.date <= winter[5]).every((e) => e.type === 'winter'))
    assert.ok(month(of('cup')[3]) === 3 && of('euro').slice(4).every((d) => month(d) === 5))
    assert.ok(of('euro')[5] > '05-01' && Number(of('euro')[5].slice(8)) >= 10 && Number(of('euro')[5].slice(8)) <= 20, 'פיינל-פור באמצע מאי')
    assert.ok(month(of('playoff')[0]) === 4 && month(of('playoff')[7]) >= 5)
    const next = buildCalendar(year + 1)[0].date
    assert.ok(endDate(calendar) < next && daysBetween(endDate(calendar), next) > 80)
  }
  assert.equal(buildCalendar(2026)[0].date, '2026-09-12')
})

test('ליגות קצרות: סיבוב ראשון לפני הפגרה, שני אחריה, והמחזור האחרון בסוף השבוע האחרון', () => {
  for (const rounds of [10, 14, 18]) {
    const slots = Array.from({ length: rounds }, (_, r) => leagueSlot(r, rounds))
    assert.equal(new Set(slots).size, rounds)
    assert.ok(slots.slice(0, rounds / 2).every((s) => s < 9) && slots.slice(rounds / 2).every((s) => s >= 9))
    assert.equal(slots.at(-1), LEAGUE_WEEKS - 1)
  }
})

test('כל לחיצה: עוצרים במשחק שלי או בתחילת שבוע, ולא מדלגים על שום משחק או משכורת', () => {
  for (const clubId of ['isr-9', 'hun-1', 'mne-6']) {
    let c = make({ clubId })
    let steps = 0
    while (!isSeasonOver(c)) {
      const before = c
      c = playDay(c)
      steps++
      const week = weekOf(c)
      const first = c.calendar.find((e) => e.week === week).date
      assert.ok(isSeasonOver(c) || userFixture(c) || c.date === first, c.date)
      assert.ok(week === weekOf(before) || week === weekOf(before) + 1)
      assert.ok(c.fixtures.every((f) => Boolean(f.result) === f.date < c.date))
    }
    assert.ok(steps >= SEASON_WEEKS)
    assert.equal(c.finance.ledger.filter((e) => e.type === 'wages').length, SEASON_WEEKS)
    // בלי בחירה, חוזה ברירת המחדל נחתם לפני מחזור 1 ומשלים את תחילת העונה
    const paid = c.finance.ledger.filter((e) => e.type === 'sponsor')
    assert.ok(paid.length > SEASON_WEEKS - 4 && paid.length <= SEASON_WEEKS)
    assert.equal(paid.reduce((s, e) => s + e.amount, 0), c.sponsors.main.base * SEASON_WEEKS)
  }
})

test('שבוע בלי משחק שלי הוא שבוע מלא: אימונים, שכר ומשחקים של אחרים', () => {
  const c = playUntil(make({ clubId: 'isr-9' }), at(make(), 'euro'))
  const free = { ...c, fixtures: c.fixtures.map((f) => (f.comp === 'cup' && isMine(c, f) ? { ...f, home: 'isr-2', away: 'isr-3' } : f)) }
  const next = advance(free)
  assert.equal(weekOf(next), weekOf(c) + 1)
  assert.ok(next.fixtures.filter((f) => f.comp === 'euro' && f.round === 0).every((f) => f.result))
  assert.equal(next.finance.ledger.filter((e) => e.type === 'wages').length, c.finance.ledger.filter((e) => e.type === 'wages').length + 1)
  assert.notDeepEqual(mine(next).map((p) => p.attrs), mine(c).map((p) => p.attrs))
})

test('לאירוע הבא: מדלג עד משחק, ולא לוקח משחק של המשתמש', () => {
  const quiet = (c) => ({ ...c, players: Object.fromEntries(Object.entries(c.players).map(([id, p]) => [id, p.clubId === c.clubId ? { ...p, contract: 4 } : p])) })
  let state = { career: quiet(make()), stop: null }
  const stops = []
  while (state.stop !== 'match') {
    state = skip(state.career)
    stops.push(state.stop)
    assert.ok(stops.length < 10)
  }
  assert.ok(userFixture(state.career) && state.career.date === kickoff(make()).date)
  assert.equal(skip(state.career).career, state.career) // משחק שלי: צריך לשחק אותו
  assert.equal(gameReducer({ slot: 1, career: state.career, stop: 'match' }, { type: 'NEXT_EVENT', date: '2026-09-12' }).career, state.career) // לחיצה כפולה
  valid(state.career)
})

test('לאירוע הבא: הדילוג שווה ללחיצות שבועיות, ועוצר בפציעה, בהצעה, בפנייה, בחוזה ובסוף העונה', () => {
  const seen = new Set()
  for (const seed of [1, 2, 3, 4, 5]) {
    let c = make({ seed, clubId: 'isr-10' })
    // רק בעונה הראשונה שחקנים ברשימת המכירה, כי הצעות עוצרות לפני כל דבר אחר
    for (const p of mine(c).slice(4, 10)) c = { ...c, players: { ...c.players, [p.id]: { ...p, contract: 1 } }, market: { ...c.market, listed: seed === 1 ? [...c.market.listed, p.id] : [] } }
    while (!isSeasonOver(c)) {
      if (userFixture(c)) {
        c = playDay(c)
        continue
      }
      const state = skip(c)
      let slow = c
      do slow = playDay(slow)
      while (slow.date < state.career.date)
      assert.deepEqual(state.career, slow)
      assert.ok(state.stop)
      seen.add(state.stop)
      c = state.career
    }
  }
  assert.deepEqual([...seen].sort(), ['approach', 'contract', 'end', 'injury', 'match', 'offer', 'sponsor'])
})

test('סיבת העצירה: רק מה שחדש, ורק אצלי', () => {
  const before = { ...make(), date: at(make(), 'winter') }
  const [p] = mine(before)
  const rival = squadOf(before, 'isr-2')[0]
  const hurt = (id) => ({ ...before, players: { ...before.players, [id]: { ...before.players[id], injury: { type: 'groin', days: 9 } } } })
  assert.equal(stopReason(before, before), null)
  assert.equal(stopReason(before, hurt(p.id)), 'injury')
  assert.equal(stopReason(hurt(p.id), hurt(p.id)), null)
  assert.equal(stopReason(before, hurt(rival.id)), null)
  const market = (extra) => ({ ...before, market: { ...before.market, ...extra } })
  const offer = market({ offers: [{ id: 'a', playerId: p.id, clubId: 'isr-2', amount: 1, expires: before.date }] })
  assert.equal(stopReason(before, offer), 'offer')
  assert.equal(stopReason(offer, offer), null)
  assert.equal(stopReason(before, market({ approaches: [{ playerId: p.id, clubId: 'isr-2', until: before.date }] })), 'approach')
  const told = (kind) => ({ ...before, inbox: [{ date: before.date, kind, text: 'x' }, ...before.inbox] })
  assert.deepEqual([stopReason(before, told('contract')), stopReason(before, told('youth'))], ['contract', null])
})

test('אירוע חדש בלוח (הכנה לסבב הבא) לא מזיז משחקים ולא שובר את השמירה', () => {
  const c = make()
  const date = addDays(at(c, 'preseason', 1), -3)
  const calendar = [...c.calendar, { date, week: 1, type: 'preseason', stage: 3 }].sort((a, b) => a.date.localeCompare(b.date))
  const next = valid({ ...c, calendar })
  assert.deepEqual(next.fixtures, c.fixtures)
  assert.equal(playDay(next).date, date)
  valid(playSeason(next))
})

test('תצוגת שבועות: כל משחק שלי מופיע פעם אחת, והפגרה, החלון והשבועות הפנויים מסומנים', () => {
  const start = make({ clubId: 'hun-1' })
  let maybes = 0
  playSeason(start, (c) => {
    const weeks = seasonWeeks(c)
    assert.equal(weeks.length, SEASON_WEEKS)
    assert.equal(weeks.flatMap((v) => v.games).length, c.fixtures.filter((f) => isMine(c, f)).length)
    maybes += weeks.some((v) => v.maybe.length)
    for (const v of weeks) if (v.past) assert.equal(v.maybe.length, 0)
  })
  assert.ok(maybes > 0)
  const weeks = seasonWeeks(start)
  assert.deepEqual(weeks.filter((v) => v.window).map((v) => v.week), [0, 1, 2, 15, 16, 17, 18, 19, 20])
  assert.ok(weeks.filter((v) => v.kind === 'winter').length === 6 && weeks.filter((v) => v.kind === 'free').length >= 3)
  assert.equal(weeks.find((v) => v.bosman).date, bosmanDate(start.calendar))
  // סוף העונה: מי שלא העפילה לפלייאוף רואה שבועות פנויים
  const over = playSeason(make({ clubId: 'isr-10' }))
  const spring = weekView(over, 36)
  if (!over.fixtures.some((f) => f.comp === 'playoff' && isMine(over, f))) assert.equal(spring.kind, 'free')
})
