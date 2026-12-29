import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EFFECTS, ROLE_IDS, STAFF_SALARY, startingStaff, topLevel, typicalStaffCost } from '../src/data/staff.js'
import { createUserMatch } from '../src/engine/createMatch.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { addDays, weeksLeft } from '../src/world/calendar.js'
import { committedWages, totalsByType, wageBill, weeklySponsor } from '../src/world/finance.js'
import { createRng } from '../src/world/rng.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { extendStaff, fireStaff, hireBlock, hireStaff, levelIn, severance, staffBill, staffOf } from '../src/world/staff.js'
import { noUnits } from '../src/data/training.js'
import { staffBoost, trainPlayer, trainWeek } from '../src/world/training.js'
import { askingEstimate, askingPrice, searchPlayers } from '../src/world/transfers.js'
import { at, fresh, kickoff, make, mine, playDay, playSeason, playUntil, valid, withStaff } from './helpers.js'

const act = (career, action) => gameReducer({ slot: 1, career }, action).career
const levels = [0, 1, 2, 3, 4, 5]
// סדרה שרק עולה או רק יורדת מרמה 0 (חסר) עד 5
const rising = (list) => list.every((v, i) => i === 0 || v > list[i - 1])
const falling = (list) => rising(list.map((v) => -v))

test('צוות פתיחה: גודל ורמות לפי יוקרה, וקבוצה קטנה מתחילה עם משבצות ריקות', () => {
  for (const seed of [1, 2, 3]) {
    const c = make({ seed })
    for (const club of Object.values(c.clubs)) {
      const staff = Object.values(staffOf(c, club.id))
      const { count, levels: range } = startingStaff(club.prestige)
      assert.ok(staff.length >= count[0] && staff.length <= count[1], club.id)
      for (const x of staff) {
        assert.ok(x.level >= range[0] && x.level <= range[1] && x.level <= topLevel(club.prestige))
        assert.ok(x.years >= 1 && x.years <= 3 && Math.abs(x.salary / STAFF_SALARY[x.level] - 1) <= 0.16)
      }
      if (club.prestige < 65) assert.ok(staff.length <= 3)
    }
    valid(c)
  }
})

test('טבלאות ההשפעה: 7 תפקידים, וכל רמה טובה מקודמתה', () => {
  assert.equal(ROLE_IDS.length, 7)
  assert.deepEqual(Object.keys(EFFECTS), ROLE_IDS)
  for (const list of [EFFECTS.assistant.progress, EFFECTS.keepers.progress, EFFECTS.youth.progress, EFFECTS.youth.intake, EFFECTS.fitness.progress, EFFECTS.physio.recovery]) assert.ok(rising(list))
  for (const list of [EFFECTS.physio.risk, EFFECTS.physio.healing, EFFECTS.doctor.healing, EFFECTS.doctor.setback, EFFECTS.doctor.aggravate, EFFECTS.fitness.drain]) assert.ok(falling(list))
  assert.deepEqual([EFFECTS.assistant.progress[0], EFFECTS.assistant.progress[1], EFFECTS.assistant.progress[5]], [0.9, 1.04, 1.2])
  assert.deepEqual([EFFECTS.keepers.progress[0], EFFECTS.keepers.progress[1]], [0.5, 1])
  assert.deepEqual([EFFECTS.physio.risk[0], EFFECTS.physio.risk[5]], [1.2, 0.6])
  assert.deepEqual([EFFECTS.doctor.healing[0], EFFECTS.doctor.healing[5]], [1.25, 0.65])
})

test('אימונים: עוזר מאמן ומאמן כושר לשדה, מאמן שוערים לשוערים בלבד', () => {
  const c = make()
  const field = { ...mine(c).find((p) => p.position === 'LW'), age: 18, overall: 60, potential: 90 }
  const keeper = { ...mine(c).find((p) => p.position === 'GK'), age: 18, overall: 60, potential: 90 }
  // קצב פי 10, כדי שעיגול התכונות לא ישפיע על היחס
  const gain = (p, focus, key, staff) => trainPlayer(p, { [focus]: 1 }, createRng(4), 10, staffBoost(withStaff(c, staff), c.clubId)).attrs[key] - p.attrs[key]
  const near = (a, b, gap = 0.05) => assert.ok(Math.abs(a - b) < gap, `${a} ${b}`)
  const base = gain(field, 'shooting', 'power', {})
  near(gain(field, 'shooting', 'power', { assistant: 5 }) / base, 1.2 / 0.9)
  near(gain(field, 'shooting', 'power', { keepers: 5, fitness: 5 }) / base, 1)
  near(gain(field, 'swimming', 'speed', { fitness: 5 }) / gain(field, 'swimming', 'speed', {}), 1.2 / 0.9)
  near(gain(keeper, 'defense', 'angles', { keepers: 1 }) / gain(keeper, 'defense', 'angles', {}), 2, 0.1)
  near(gain(keeper, 'defense', 'angles', { assistant: 5, fitness: 5 }) / gain(keeper, 'defense', 'angles', {}), 1)
  // התרגול הקבוצתי
  const drill = (staff) => trainWeek({ ...withStaff(c, staff), training: { ...c.training, units: { ...noUnits(), powerplay: 2 } } }).training.powerplay
  assert.ok(rising(levels.map((level) => drill(level ? { assistant: level } : {}))))
})

test('משחק חי: עוזר המאמן מוסיף קור רוח, ומאמן הכושר מאט את העייפות', () => {
  const c = kickoff(make())
  const team = (staff) => {
    const m = createUserMatch(withStaff(c, staff))
    return m.teams[m.userTeam]
  }
  const composure = (t) => t.roster.reduce((s, p) => s + p.attrs.composure, 0) / t.roster.length
  assert.ok(Math.abs(composure(team({ assistant: 5 })) - composure(team({})) - 2) < 0.01)
  assert.deepEqual([team({}).drain, team({ fitness: 5 }).drain], [1, 0.95])
  assert.deepEqual(mine(withStaff(c, { assistant: 5 })), mine(c)) // השחקנים עצמם לא משתנים
})

test('פיזיותרפיסט: ההתאוששות בין משחקים מהירה יותר', () => {
  const tired = (staff) => {
    const c = withStaff(make(), staff)
    const players = Object.fromEntries(Object.entries(c.players).map(([id, p]) => [id, { ...p, stamina: 10 }]))
    return mine(playDay({ ...c, players })).reduce((s, p) => s + p.stamina, 0)
  }
  assert.ok(rising([tired({}), tired({ physio: 1 }), tired({ physio: 5 })]))
})

test('אנליסט: טווח המחיר תמיד כולל את הדרישה האמיתית ומצטמצם עם הרמה', () => {
  const c = make()
  const p = searchPlayers(c, { onlyInterested: true })[3]
  assert.equal(askingEstimate(withStaff(c), p), null)
  const widths = [1, 2, 3, 4, 5].map((analyst) => {
    const x = withStaff(c, { analyst })
    const [low, high] = askingEstimate(x, p)
    const ask = askingPrice(x, p)
    assert.ok(low <= ask && ask <= high && low > 0)
    return high - low
  })
  assert.ok(falling(widths), widths.join())
})

test('שוק הצוות: לכל תפקיד מועמד שמוכן לחתום, מתחלף כל 8 שבועות, ורמה 5 לא חותמת בקבוצה קטנה', () => {
  let c = withStaff(make())
  for (const role of ROLE_IDS) assert.ok(c.staffMarket.some((x) => x.role === role && !hireBlock(c, x)), role)
  const star = { ...c.staffMarket[0], level: 5 }
  assert.match(hireBlock(c, star), /לא מוכן לחתום/)
  assert.equal(hireStaff({ ...c, staffMarket: [star] }, star.id).staff[c.clubId][star.role], undefined)
  assert.equal(hireBlock({ ...c, clubId: 'hun-1', staff: { ...c.staff, 'hun-1': {} } }, star), null)
  const ids = (x) => x.staffMarket.map((p) => p.id).join()
  assert.equal(ids(playUntil(c, at(c, 'league', 3))), ids(c))
  c = playUntil(c, addDays(at(c, 'league', 3), 1))
  assert.notEqual(ids(c), ids(make()))
  valid(c)
})

test('גיוס ופיטורים: תפקיד תפוס חסום, והפיצוי הוא השכר עד סוף העונה ולפחות 8 שבועות', () => {
  let c = withStaff(make())
  const person = c.staffMarket.find((x) => x.role === 'doctor' && !hireBlock(c, x))
  c = act(c, { type: 'HIRE_STAFF', personId: person.id })
  assert.equal(levelIn(c, 'doctor'), person.level)
  assert.ok(!c.staffMarket.some((x) => x.id === person.id))
  const other = c.staffMarket.find((x) => x.role === 'doctor')
  assert.equal(hireStaff({ ...c, staffMarket: [{ ...other, level: 1 }] }, other.id).staff, c.staff) // תפוס
  assert.equal(severance(c, person), person.salary * 38)
  const spring = { ...c, date: at(c, 'league', 10) }
  assert.equal(severance(spring, person), person.salary * weeksLeft(spring))
  assert.equal(severance({ ...c, date: at(c, 'playoff', 7) }, person), person.salary * 8)
  const before = c.clubs[c.clubId].budget
  const next = act(c, { type: 'FIRE_STAFF', role: 'doctor' })
  assert.equal(next.clubs[c.clubId].budget, before - person.salary * 38)
  assert.equal(totalsByType(next.finance.ledger).severance, -person.salary * 38)
  assert.equal(levelIn(next, 'doctor'), 0)
  assert.equal(fireStaff(next, 'doctor'), next)
  valid(next)
})

test('שכר צוות: יורד מהקופה בשורה נפרדת, ולא מתקרת השכר של השחקנים', () => {
  const none = withStaff(make())
  const full = withStaff(make(), Object.fromEntries(ROLE_IDS.map((role) => [role, 2])))
  assert.equal(staffBill(full), 7 * STAFF_SALARY[2])
  assert.equal(committedWages(full), committedWages(none))
  const [a, b] = [playDay(none), playDay(full)]
  assert.equal(totalsByType(a.finance.ledger).staff ?? 0, 0)
  assert.equal(totalsByType(b.finance.ledger).staff, -staffBill(full))
  assert.equal(totalsByType(b.finance.ledger).wages, -wageBill(mine(b)))
  assert.deepEqual([b.finance.wageCap, b.finance.transferBudget], [full.finance.wageCap, full.finance.transferBudget])
  // החסות מכסה צוות טיפוסי, וגדלה עם היוקרה
  assert.ok(rising([40, 50, 63, 70, 78, 85, 92, 99].map((p) => weeklySponsor({ prestige: p }))))
  assert.ok(typicalStaffCost(63) >= 235 && typicalStaffCost(97) <= 4970)
})

test('חוזים: בעונה האחרונה אפשר להאריך, מי שלא הוארך עוזב בחינם, וקבוצות המחשב מחליפות', () => {
  let c = withStaff(make(), { doctor: 2, physio: 2, youth: 1, analyst: 1 })
  const set = (role, years) => (c = { ...c, staff: { ...c.staff, [c.clubId]: { ...staffOf(c), [role]: { ...staffOf(c)[role], years } } } })
  set('doctor', 1)
  set('physio', 1)
  set('analyst', 2)
  assert.equal(extendStaff(c, 'analyst'), c) // עוד לא העונה האחרונה
  c = act(c, { type: 'EXTEND_STAFF', role: 'doctor' })
  assert.equal(staffOf(c).doctor.years, 3)
  const end = playSeason(c)
  assert.ok(end.inbox.some((m) => /חוזים בצוות שמסתיימים/.test(m.text)))
  assert.equal(severance(end, staffOf(end).physio), 0)
  assert.equal(severance(end, staffOf(end).doctor), STAFF_SALARY[2] * 8)
  const next = startNextSeason(end)
  assert.deepEqual(Object.keys(staffOf(next)).sort(), ['analyst', 'doctor', 'youth'])
  assert.deepEqual([staffOf(next).doctor.years, staffOf(next).analyst.years], [2, 1])
  assert.ok(next.inbox.some((m) => /הסתיים והוא עזב/.test(m.text)))
  for (const id of Object.keys(next.clubs)) if (id !== c.clubId) assert.deepEqual(Object.keys(staffOf(next, id)).sort(), Object.keys(staffOf(end, id)).sort())
  valid(next)
})

test('דוחות צוות: מאמן הנוער כל 4 מחזורים, והפיזיותרפיסט רק כשיש עומס', () => {
  const texts = (staff, sessions) => {
    const all = []
    const start = withStaff(make(), staff)
    playSeason({ ...start, training: { ...start.training, sessions } }, (c, before) => all.push(...fresh(c, before).map((m) => m.text)))
    return { youth: all.filter((t) => t.startsWith('דוח נוער')).length, load: all.filter((t) => t.startsWith('התרעת עומס')).length }
  }
  const busy = texts({ youth: 2, physio: 2 }, 10)
  assert.equal(busy.youth, 4)
  assert.ok(busy.load >= 3)
  assert.deepEqual(texts({}, 10), { youth: 0, load: 0 })
  assert.ok(texts({ physio: 5 }, 3).load < busy.load)
})
