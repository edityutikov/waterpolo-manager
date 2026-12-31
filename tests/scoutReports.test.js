import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EFFECTS } from '../src/data/staff.js'
import { isBosmanOpen } from '../src/world/calendar.js'
import { askingTerms } from '../src/world/contracts.js'
import { loanAvailable } from '../src/world/loans.js'
import { REPORT_MAX, jobOf, potentialGuess, potentialRange, reportOf, scoutBlock, scoutSlots, scoutSummary, scoutWeek, scoutWeeks, sendScout, wageEstimate } from '../src/world/scoutReports.js'
import { askingEstimate, moveTerms } from '../src/world/transfers.js'
import { fresh, make, mine, valid, withStaff } from './helpers.js'

const base = make()
const staffed = (analyst, c = base) => withStaff(c, analyst ? { analyst } : {})
const world = [...Object.values(base.players), ...Object.values(base.freeAgents)]
const rivals = Object.values(base.players).filter((p) => p.clubId !== base.clubId)
const young = rivals.filter((p) => p.age < 29)
const withReports = (c, ids, year = c.year) => ({ ...c, scouting: { ...c.scouting, reports: ids.map((playerId) => ({ playerId, year })) } })

test('מספר הבדיקות במקביל ומשך הבדיקה לפי רמת האנליסט', () => {
  const by = (f) => [0, 1, 2, 3, 4, 5].map((level) => f(staffed(level)))
  assert.deepEqual(by(scoutSlots), [0, 1, 2, 3, 3, 4])
  assert.deepEqual(by(scoutWeeks), [null, 2, 2, 2, 2, 1])
})

test('טווח הפוטנציאל תמיד כולל את האמת, בגבולות, ומצטמצם עם הרמה', () => {
  let previous = Infinity
  for (let level = 0; level <= 5; level++) {
    const c = staffed(level)
    let width = 0
    for (const p of world) {
      const [lo, hi] = potentialRange(c, p)
      assert.ok(Number.isInteger(lo) && Number.isInteger(hi))
      assert.ok(lo <= p.potential && p.potential <= hi, `${p.id} ${level}`)
      assert.ok(lo >= p.overall && hi <= 99)
      if (p.clubId === c.clubId || p.age >= 29) assert.deepEqual([lo, hi], [p.potential, p.potential])
      const guess = potentialGuess(c, p)
      assert.ok(guess >= lo && guess <= hi)
      width += hi - lo
    }
    assert.ok(width < previous, `רמה ${level}`)
    previous = width
  }
  assert.deepEqual(EFFECTS.analyst.potential, [10, 7, 5, 3.5, 2, 1])
})

test('האמת לא נגזרת מהטווח, והוא לא משתנה מתאריך לתאריך', () => {
  const c = staffed(3)
  // רק מי שהטווח שלו לא נחתך
  const open = young.filter((p) => p.potential - p.overall >= 8 && p.potential <= 94)
  const spots = open.map((p) => {
    const [lo, hi] = potentialRange(c, p)
    return (p.potential - lo) / (hi - lo)
  })
  assert.ok(spots.filter((s) => s < 0.3).length > open.length * 0.15)
  assert.ok(spots.filter((s) => s > 0.7).length > open.length * 0.15)
  assert.deepEqual(potentialRange({ ...c, date: c.calendar.at(-1).date }, open[0]), potentialRange(c, open[0]))
})

test('דוח תקף בעונה שלו ובזו שאחריה, ונותן ערכים מדויקים', () => {
  const p = young[0]
  const c = withReports(staffed(1), [p.id])
  assert.deepEqual(potentialRange(c, p), [p.potential, p.potential])
  assert.equal(wageEstimate(c, p)[0], wageEstimate(c, p)[1])
  assert.ok(reportOf({ ...c, year: c.year + 1 }, p.id))
  assert.equal(reportOf({ ...c, year: c.year + 2 }, p.id), undefined)
  // גם בלי אנליסט הדוח נשאר
  assert.deepEqual(potentialRange(withReports(base, [p.id]), p), [p.potential, p.potential])
  assert.ok(wageEstimate(withReports(base, [p.id]), p))
})

test('דרישת השכר: null בלי אנליסט, טווח שכולל את האמת, ומדויק עם דוח', () => {
  const bosmanDate = base.calendar.find((e) => isBosmanOpen({ ...base, date: e.date })).date
  for (const date of [base.date, bosmanDate]) {
    const at = { ...base, date }
    const truth = (p) => {
      if (p.clubId !== null && !(p.contract === 1 && isBosmanOpen(at))) return moveTerms(p).salary
      const terms = askingTerms(at, p)
      return terms.salaryFor(terms.years)
    }
    const players = [...rivals.filter((_, i) => i % 7 === 0), ...Object.values(base.freeAgents)]
    let previous = Infinity
    for (let level = 1; level <= 5; level++) {
      const c = staffed(level, at)
      let width = 0
      for (const p of players) {
        const [lo, hi] = wageEstimate(c, p)
        assert.ok(lo <= truth(p) && truth(p) <= hi && lo % 10 === 0 && hi % 10 === 0)
        width += hi - lo
      }
      assert.ok(width < previous)
      previous = width
    }
    for (const p of players.slice(0, 20)) {
      assert.equal(wageEstimate(staffed(0, at), p), null)
      assert.deepEqual(wageEstimate(withReports(staffed(1, at), [p.id]), p), [truth(p), truth(p)])
    }
  }
})

test('חסימות ושליחה: שלי, בלי אנליסט, בדרך, יש דוח, כולם תפוסים', () => {
  const [a, b] = young
  const free = Object.values(base.freeAgents)[0]
  assert.match(scoutBlock(staffed(5), mine(base)[0]), /השחקן שלך/)
  assert.match(scoutBlock(staffed(0), a), /"קבוצה", ב"צוות"/)
  assert.match(scoutBlock(withReports(staffed(1), [a.id]), a), /דוח בתוקף/)
  const c = sendScout(staffed(1), a.id)
  assert.deepEqual(jobOf(c, a.id), { playerId: a.id, weeksLeft: 2 })
  assert.match(scoutBlock(c, a), /בעוד 2 שבועות/)
  assert.match(scoutBlock(c, b), /תפוסים \(1\/1\)/)
  assert.equal(sendScout(c, b.id), c)
  assert.equal(sendScout(c, 'אין'), c)
  assert.equal(scoutBlock(staffed(1), free), null)
  assert.ok(jobOf(sendScout(staffed(1), free.id), free.id))
  assert.ok(valid(c))
})

test('ספירה לאחור, דוח מוכן והודעה אחת', () => {
  const [a, b] = young
  const sent = sendScout(sendScout(staffed(3), a.id), b.id)
  const half = scoutWeek(sent)
  assert.equal(fresh(half, sent).length, 0)
  assert.equal(jobOf(half, a.id).weeksLeft, 1)
  const done = scoutWeek(half)
  assert.deepEqual(done.scouting.jobs, [])
  assert.deepEqual(done.scouting.reports, [{ playerId: a.id, year: done.year }, { playerId: b.id, year: done.year }])
  const [message, ...rest] = fresh(done, half)
  assert.equal(rest.length, 0)
  assert.equal(message.kind, 'scout')
  assert.ok(message.text.includes(a.name) && message.text.includes(b.name) && message.text.length <= 199)
  assert.equal(scoutWeek(done), done)
  assert.ok(valid(done))

  const one = scoutWeek(sendScout(staffed(5), a.id))
  assert.ok(one.inbox[0].text.includes(`פוטנציאל ${a.potential}`) && /אצלך (פותח|רוטציה|עומק)\./.test(one.inbox[0].text))
  // פגרת הקיץ מסיימת הכול
  assert.deepEqual(scoutWeek(sent, 14).scouting.jobs, [])
})

test('פיטורי אנליסט מבטלים בדיקות, וירידת רמה לא', () => {
  const [a, b, c] = young
  const sent = [a, b, c].reduce((s, p) => sendScout(s, p.id), staffed(3))
  const fired = scoutWeek(withStaff(sent, {}))
  assert.deepEqual(fired.scouting, { jobs: [], reports: [] })
  assert.equal(fresh(fired, sent).length, 1)
  assert.match(fired.inbox[0].text, /בוטלו/)
  const lower = scoutWeek(withStaff(sent, { analyst: 1 }))
  assert.equal(lower.scouting.jobs.length, 3)
  assert.match(scoutBlock(lower, young[3]), /תפוסים \(3\/1\)/)
})

test('שחקן שנעלם או הפך לשלי יוצא בשקט, ודוח על מי שנעלם נמחק', () => {
  const [a, b, c] = young
  const sent = sendScout(sendScout(withReports(staffed(3), [c.id]), a.id), b.id)
  const players = { ...sent.players, [a.id]: { ...a, clubId: sent.clubId } }
  delete players[b.id]
  delete players[c.id]
  const next = scoutWeek({ ...sent, players })
  assert.deepEqual(next.scouting, { jobs: [], reports: [] })
  assert.equal(fresh(next, sent).length, 0)
})

test('התקרה: הדוח ה-61 מוציא קודם פגי תוקף, ואחרת את הישן ביותר', () => {
  const ids = young.slice(0, REPORT_MAX).map((p) => p.id)
  const extra = young[REPORT_MAX]
  const full = withReports(staffed(5), ids)
  assert.equal(scoutBlock(full, extra), null)
  const over = scoutWeek(sendScout(full, extra.id))
  assert.deepEqual(over.scouting.reports.map((r) => r.playerId), [...ids.slice(1), extra.id])

  const reports = full.scouting.reports.map((r, i) => (i === 10 || i === 20 ? { ...r, year: r.year - 2 } : r))
  const stale = scoutWeek(sendScout({ ...full, scouting: { jobs: [], reports } }, extra.id))
  assert.deepEqual(stale.scouting.reports.map((r) => r.playerId), [...ids.filter((_, i) => i !== 10 && i !== 20), extra.id])

  // בדיקה חוזרת אחרי שהדוח פג: הדוח הישן מוחלף ולא מוכפל
  const old = { ...full, year: full.year + 2 }
  const again = scoutWeek(sendScout(old, ids[5]))
  assert.deepEqual(again.scouting.reports, [{ playerId: ids[5], year: old.year }])
  // גם כשהתקרה מלאה בדוחות תקפים, דוח חדש על אותו שחקן לא מוציא אחרים
  const job = { playerId: ids[5], weeksLeft: 1 }
  const same = scoutWeek({ ...full, scouting: { ...full.scouting, jobs: [job] } })
  assert.deepEqual(same.scouting.reports.map((r) => r.playerId), [...ids.filter((id) => id !== ids[5]), ids[5]])
  assert.ok(valid(over))
})

test('סיכום הדוח', () => {
  const p = young[0]
  const c = withReports(staffed(2), [p.id])
  assert.equal(scoutSummary(staffed(2), p), null)
  const s = scoutSummary(c, p)
  assert.equal(s.potential, p.potential)
  assert.ok(s.stars >= 1 && s.stars <= 5)
  assert.deepEqual(s.price, askingEstimate(c, p))
  assert.equal(s.loan, loanAvailable(c, p))
  assert.equal(s.wage[0], s.wage[1])
  assert.equal(typeof s.interested, 'boolean')

  const free = Object.values(base.freeAgents)[0]
  const f = scoutSummary(withReports(base, [free.id]), free)
  assert.deepEqual([f.price, f.loan], [null, false])

  const star = { ...p, overall: 99, attrs: Object.fromEntries(Object.keys(p.attrs).map((k) => [k, 99])) }
  const weak = { ...p, overall: 1 }
  assert.equal(scoutSummary(c, star).role, 'starter')
  assert.equal(scoutSummary(c, weak).role, 'depth')
})

test('התאמה לטקטיקה: בערך רבע עד שליש גבוהה, ודומה נמוכה', () => {
  const c = withReports(base, [])
  const count = { high: 0, medium: 0, low: 0 }
  const sample = world.filter((_, i) => i % 3 === 0)
  for (const p of sample) count[scoutSummary(withReports(c, [p.id]), p).fit]++
  for (const key of ['high', 'low']) assert.ok(count[key] > sample.length * 0.2 && count[key] < sample.length * 0.36, `${key} ${count[key]}/${sample.length}`)
})
