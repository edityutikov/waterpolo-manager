// שחקנים שפורשים ומצטרפים לשוק הצוות
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gameReducer } from '../src/state/gameReducer.js'
import { formerPlayers, legacy, staffChance, staffLevel, staffRole } from '../src/world/formerPlayers.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { staffOf } from '../src/world/staff.js'
import { graduates, releaseGraduates } from '../src/world/youth.js'
import { at, make, mine, playDay, playSeason, playUntil, valid } from './helpers.js'

const act = (career, action) => gameReducer({ slot: 1, career }, action).career
const next = (c) => startNextSeason(releaseGraduates(c, graduates(c).map((p) => p.id)))
const formers = (c) => c.staffMarket.filter((x) => x.former)
const veteran = (p, extra) => ({ ...p, age: 36, overall: 74, experience: 90, leadership: 70, ...extra })

test('הסיכוי עולה עם דירוג, מנהיגות וניסיון, ופי 3 אצל פורש שלי, עד תקרה', () => {
  const p = veteran(mine(make())[4], { overall: 66, leadership: 50, experience: 75 })
  for (const key of ['overall', 'leadership', 'experience']) assert.ok(staffChance({ ...p, [key]: p[key] + 10 }) > staffChance(p), key)
  assert.ok(Math.abs(staffChance(p, true) / staffChance(p, false) - 3) < 1e-9)
  assert.equal(staffChance({ overall: 95, leadership: 95, experience: 99 }, true), 0.6)
})

test('הרמה לפי מה שהיה ביום הפרישה: רוב הפורשים 2-4, ואגדה 5', () => {
  const level = (overall, leadership, experience) => staffLevel({ overall, leadership, experience })
  assert.deepEqual([level(50, 40, 60), level(64, 50, 78), level(71, 65, 88), level(79, 72, 92), level(88, 85, 97)], [1, 2, 3, 4, 5])
  assert.ok(legacy({ overall: 80, leadership: 80, experience: 80 }) === 80)
})

test('התפקיד לפי הפרופיל, ושוער תמיד מאמן שוערים', () => {
  const attrs = { speed: 70, endurance: 70, strength: 70, power: 70, technique: 70, passing: 70, marking: 70, blocking: 70, composure: 70 }
  const p = (extra, more) => ({ position: 'LD', overall: 70, leadership: 60, experience: 70, attrs: { ...attrs, ...more }, ...extra })
  assert.equal(staffRole(p({ leadership: 90, experience: 95 })), 'assistant')
  assert.equal(staffRole(p({}, { speed: 82, endurance: 82, strength: 80 })), 'fitness')
  assert.equal(staffRole(p({}, { passing: 85, composure: 84 })), 'analyst')
  assert.equal(staffRole(p({ leadership: 74 }, { technique: 84 })), 'youth')
  assert.equal(staffRole({ position: 'GK' }), 'keepers')
})

test('עד 6 בעונה, הפורשים שלי ראשונים, והזהות והפורטרט נשמרים', () => {
  const c = make()
  const retired = Object.values(c.players).map((p) => veteran(p, { overall: 80 }))
  const list = formerPlayers(c, retired)
  assert.equal(list.length, 6)
  assert.ok(list.every((x) => x.former.clubId === c.clubId))
  assert.deepEqual(formerPlayers(c, retired), list)
  for (const x of list) {
    const p = c.players[x.id.slice(2)]
    assert.deepEqual([x.name, x.nationality, x.age, x.former.face, x.former.number, x.former.position], [p.name, p.nationality, 37, p.face, p.number, p.position])
    assert.ok(!['doctor', 'physio'].includes(x.role) && x.salary > 0 && x.years >= 1 && x.years <= 3)
  }
})

test('הפורש נשאר בשוק עד סוף העונה, ואחרי הגיוס הפורטרט, התגית והמועדון נשארים איתו גם במעבר עונה', () => {
  // כל הסגל שלי ותיק מאוד: כולם פורשים, ולכן בטוח יש מועמדים
  let c = playSeason(make({ seed: 8 }))
  c = { ...c, players: { ...c.players, ...Object.fromEntries(mine(c).map((p) => [p.id, veteran(p, { age: 41, mirrored: true })])) } }
  const before = c
  c = valid(next(c))
  const [person] = formers(c).filter((x) => x.former.clubId === c.clubId)
  const player = before.players[person.id.slice(2)]
  assert.deepEqual(person.former, { clubId: c.clubId, position: player.position, number: player.number, face: player.face, mirrored: true })
  const note = c.inbox.find((m) => m.kind === 'retire' && m.text.startsWith(player.name))
  assert.match(note.text, /פרש ממשחק פעיל בגיל 42 והצטרף לשוק הצוות\. תפקיד: .+, רמה \d/)
  // שני ריענונים של השוק: מועמדים רגילים מתחלפים, הוא נשאר
  const regular = c.staffMarket.find((x) => !x.former).id
  c = playUntil(c, at(c, 'league', 9))
  assert.ok(formers(c).some((x) => x.id === person.id) && !c.staffMarket.some((x) => x.id === regular))
  // גיוס
  const club = c.clubs[c.clubId]
  c = { ...c, clubs: { ...c.clubs, [c.clubId]: { ...club, budget: 1e6, prestige: 90 } }, staff: { ...c.staff, [c.clubId]: {} }, staffMarket: c.staffMarket.map((x) => (x.id === person.id ? { ...x, years: 3 } : x)) }
  c = valid(act(c, { type: 'HIRE_STAFF', personId: person.id }))
  assert.deepEqual(staffOf(c)[person.role].former, person.former)
  assert.ok(!c.staffMarket.some((x) => x.id === person.id))
  for (const years of [2, 1]) {
    c = valid(next(playSeason(c)))
    const x = staffOf(c)[person.role]
    assert.deepEqual([x.former, x.name, x.years], [person.former, person.name, years])
    assert.ok(!formers(c).some((f) => f.id === person.id)) // לא מופיע שוב בשוק
  }
  c = valid(act(c, { type: 'EXTEND_STAFF', role: person.role }))
  assert.deepEqual(staffOf(c)[person.role].former, person.former)
  assert.equal(staffOf(valid(act(c, { type: 'FIRE_STAFF', role: person.role })))[person.role], undefined)
})

test('מי שלא גויס יוצא מהשוק בעונה הבאה, ושחקן עבר פגום בשמירה נדחה', () => {
  let c = playSeason(make({ seed: 4 }))
  c = next({ ...c, players: Object.fromEntries(Object.entries(c.players).map(([id, p]) => [id, p.age >= 30 ? veteran(p, { age: 40 }) : p])) })
  const ids = formers(c).map((x) => x.id)
  assert.ok(ids.length >= 1 && ids.length <= 6)
  for (const fn of [(f) => (f.face = 'nobody_01'), (f) => (f.clubId = 'x'), (f) => delete f.position, (f) => (f.number = 0)]) {
    const x = structuredClone(c)
    fn(formers(x)[0].former)
    assert.throws(() => valid(x), /אינו שמירה תקינה/)
  }
  c = next(playSeason(c))
  assert.ok(!formers(c).some((x) => ids.includes(x.id)))
  valid(playDay(c))
})
