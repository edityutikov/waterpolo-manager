// מעבר דו-כיווני בין הנוער לבוגרים, וכלל השכר של מי שגדל בנוער
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gameReducer } from '../src/state/gameReducer.js'
import { endDate } from '../src/world/calendar.js'
import { committedWages, payroll, wageBill } from '../src/world/finance.js'
import { isValidLineup, lineupIds } from '../src/world/lineup.js'
import { askingTerms, talkBlock } from '../src/world/contracts.js'
import { isUnsigned } from '../src/world/players.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { leagueClubIds } from '../src/world/squads.js'
import { topScorers } from '../src/world/standings.js'
import { movePlayers } from '../src/world/transfers.js'
import { LAYER_MAX, graduates, layerOf, promoteYouth, returnBlock, returnToYouth, youthPlayers } from '../src/world/youth.js'
import { at, make, mine, playDay, playSeason, playUntil, valid } from './helpers.js'

const act = (career, action) => gameReducer({ slot: 1, career }, action).career
const youthOf = (c, id) => youthPlayers(c).find((p) => p.id === id)
const patch = (c, id, fields) => ({ ...c, players: { ...c.players, [id]: { ...c.players[id], ...fields } } })
const patchYouth = (c, id, fields) => ({ ...c, youth: { ...c.youth, u18: c.youth.u18.map((p) => (p.id === id ? { ...p, ...fields } : p)) } })
const kidOf = (c, age = 17) => c.youth.u18.find((p) => p.age === age && p.position !== 'GK')
// שחקן שדה שהגיע בהעברה: בסגל, עם חוזה ושכר, בגיל נוער. לא הקפטן, שאי אפשר להחזיר לנוער.
const signedTeen = (c, age = 17) => {
  const p = mine(c).find((x) => x.position !== 'GK' && x.id !== c.captains[c.clubId])
  return [patch(c, p.id, { age, salary: 900, contract: 3 }), p.id]
}

test('הלוך ושוב: הסטטיסטיקה של כל רמה נשמרת בנפרד, והכושר עובר איתו', () => {
  let c = playUntil(make(), at(make(), 'league', 4))
  const kid = kidOf(c)
  c = patchYouth(c, kid.id, { season: { apps: 4, goals: 9, assists: 2, saves: 0, exclusions: 1 }, ratings: [7, 8], stamina: 71, sharpness: 77 })
  c = act(c, { type: 'PROMOTE_YOUTH', playerId: kid.id })
  let senior = c.players[kid.id]
  assert.deepEqual([senior.season.goals, senior.ratings.length, senior.stamina, senior.sharpness], [0, 0, 71, 77])
  assert.equal(senior.elsewhere.season.goals, 9)
  // שערי הנוער לא נספרים במלך השערים
  assert.ok(!topScorers(c.players, leagueClubIds(c, c.clubs[c.clubId].leagueId), 500).some((x) => (x.player ?? x).id === kid.id && (x.player ?? x).season.goals > 0))
  valid(c)

  c = patch(c, kid.id, { season: { apps: 2, goals: 3, assists: 0, saves: 0, exclusions: 0 }, ratings: [6] })
  c = act(c, { type: 'RETURN_TO_YOUTH', playerId: kid.id })
  assert.equal(c.players[kid.id], undefined)
  const back = youthOf(c, kid.id)
  assert.deepEqual([back.season.goals, back.ratings, back.elsewhere.season.goals, back.marks, back.stamina], [9, [7, 8], 3, [], 71])
  valid(c)
  senior = act(c, { type: 'PROMOTE_YOUTH', playerId: kid.id }).players[kid.id]
  assert.deepEqual([senior.season.goals, senior.elsewhere.season.goals], [3, 9])
  // ובעונה הבאה הכול מתאפס
  const next = startNextSeason(playSeason(c))
  for (const p of [...mine(next), ...youthPlayers(next)]) assert.ok(p.elsewhere === undefined && p.season.goals === 0)
  valid(next)
})

test('לאיזו שכבה: בן 16 ל-עד 16, ואם היא מלאה ל-עד 18. בני 17-18 רק ל-עד 18', () => {
  const c = make()
  for (const [age, full, layer] of [[16, [], 'u16'], [16, ['u16'], 'u18'], [17, [], 'u18'], [18, [], 'u18'], [16, ['u16', 'u18'], null], [17, ['u18'], null]]) {
    let [x, id] = signedTeen(c, age)
    const youth = { ...x.youth }
    for (const l of full) youth[l] = Array.from({ length: LAYER_MAX }, (_, i) => youth[l][i] ?? { ...youth[l].at(-1), id: `f${l}${i}` })
    x = { ...x, youth }
    if (layer) assert.equal(layerOf(returnToYouth(x, id), id), layer, `גיל ${age}, מלא: ${full}`)
    else {
      assert.match(returnBlock(x, x.players[id]), /אין מקום בנוער/)
      assert.equal(returnToYouth(x, id), x)
    }
  }
})

test('חסימות: גיל, פציעה, העברה שסוכמה, סוף עונה, ומינימום בסגל', () => {
  const [c, id] = signedTeen(make())
  const block = (x) => returnBlock(x, x.players[id])
  assert.equal(block(c), null)
  assert.match(block(patch(c, id, { age: 19 })), /גיל 16-18/)
  assert.match(block(patch(c, id, { age: 15 })), /גיל 16-18/)
  assert.match(block(patch(c, id, { injury: { type: 'groin', days: 5 } })), /פצוע/)
  assert.match(block({ ...c, date: endDate(c.calendar) }), /הסתיימה/)
  const other = Object.keys(c.clubs).find((x) => x !== c.clubId)
  assert.match(block({ ...c, market: { ...c.market, pending: [{ playerId: id, from: c.clubId, to: other, fee: 1 }] } }), /סוכמה העברה/)
  const drop = (x, list) => ({ ...x, players: Object.fromEntries(Object.entries(x.players).filter(([k]) => !list.includes(k))) })
  const field = mine(c).filter((p) => p.position !== 'GK' && p.id !== id).map((p) => p.id)
  const small = drop(c, field.slice(0, field.length - 12))
  assert.match(block(small), /13 שחקני שדה/)
  assert.equal(returnToYouth(small, id), small)
  const keeper = mine(c).find((p) => p.position === 'GK')
  const two = patch(drop(c, mine(c).filter((p) => p.position === 'GK').slice(2).map((p) => p.id)), keeper.id, { age: 17 })
  assert.match(returnBlock(two, two.players[keeper.id]), /2 שוערים/)
  assert.equal(returnToYouth(c, 'nobody'), c)
})

test('שחקן בהרכב חוזר לנוער: מחליף נכנס במקומו, והוא נמחק מהשוק ומההצעות', () => {
  const c = make()
  const [slot, id] = Object.entries(c.lineup.starters).find(([s]) => s === 'LW')
  const other = Object.keys(c.clubs).find((x) => x !== c.clubId)
  const ready = { ...patch(c, id, { age: 18 }), market: { ...c.market, listed: [id], offers: [{ id: 'o1', playerId: id, clubId: other, fee: 1000, expires: c.date }] } }
  const next = act(ready, { type: 'RETURN_TO_YOUTH', playerId: id })
  assert.ok(!lineupIds(next.lineup).includes(id) && next.lineup.starters[slot])
  assert.ok(isValidLineup(next.lineup, mine(next)))
  assert.ok(!next.market.listed.includes(id) && next.market.offers.length === 0)
  assert.match(next.inbox[0].text, /חזר לנוער/)
  valid(next)
})

test('שכר: מי שגדל בנוער משחק בלי שכר עד 19, ומי שיש לו חוזה מקבל שכר גם בנוער', () => {
  const c = playUntil(make(), at(make(), 'league', 2))
  const before = payroll(c)
  const kid = kidOf(c)
  const up = act(c, { type: 'PROMOTE_YOUTH', playerId: kid.id })
  assert.ok(isUnsigned(up.players[kid.id]) && up.players[kid.id].value > 0)
  assert.deepEqual([payroll(up), committedWages(up)], [before, before])
  const down = act(up, { type: 'RETURN_TO_YOUTH', playerId: kid.id })
  assert.equal(youthOf(down, kid.id).contract, 0)
  assert.equal(payroll(down), before)

  const [x, id] = signedTeen(c)
  const total = payroll(x)
  const back = act(x, { type: 'RETURN_TO_YOUTH', playerId: id })
  assert.deepEqual([youthOf(back, id).contract, youthOf(back, id).salary], [3, 900])
  assert.equal(wageBill(mine(back)), total - 900)
  assert.deepEqual([payroll(back), committedWages(back)], [total, total])
  valid(back)
  const paid = playDay(back).finance.ledger.filter((e) => e.type === 'wages' && e.date >= back.date)
  assert.deepEqual(paid.map((e) => e.amount), [-total])
  const again = act(back, { type: 'PROMOTE_YOUTH', playerId: id }).players[id]
  assert.deepEqual([again.salary, again.contract], [900, 3])
  valid(act(back, { type: 'PROMOTE_YOUTH', playerId: id }))
})

test('חתימה: בסוף העונה בגיל 19 עם הודעה, בהחתמת בוגר נוער, ובמעבר למועדון אחר', () => {
  let c = make({ seed: 5 })
  const [k17, k18] = [kidOf(c, 17), kidOf(c, 18)]
  for (const k of [k17, k18]) c = promoteYouth(c, k.id)
  const end = playSeason(c)
  assert.ok([k17, k18].every((k) => isUnsigned(end.players[k.id])))
  const next = startNextSeason({ ...end, youth: { ...end.youth, u18: end.youth.u18.filter((p) => p.age < 18) } })
  assert.deepEqual([next.players[k17.id].age, next.players[k17.id].salary], [18, 0])
  assert.ok(next.players[k18.id].age === 19 && next.players[k18.id].salary > 0 && next.players[k18.id].contract === 2)
  assert.ok(next.inbox.some((m) => m.text.includes(k18.name) && /חוזה בוגרים ראשון/.test(m.text)))
  assert.ok(!next.inbox.some((m) => m.text.includes(k17.name) && /חוזה בוגרים ראשון/.test(m.text)))

  // בוגר נוער עולה רק אחרי שחתם, והחתימה מעלה אותו מיד
  const grad = graduates(end).find((p) => !talkBlock(end, p))
  assert.equal(promoteYouth(end, grad.id), end)
  const { years, salaryFor } = askingTerms(end, grad)
  const up = act(end, { type: 'OFFER_CONTRACT', playerId: grad.id, salary: salaryFor(years), years })
  assert.deepEqual([up.players[grad.id].salary, up.players[grad.id].contract], [salaryFor(years), years])
  valid(up)

  const other = Object.keys(c.clubs).find((x) => x !== c.clubId)
  const moved = movePlayers(c.players, [{ playerId: k17.id, from: c.clubId, to: other, fee: 0 }])
  const sold = moved[k17.id]
  assert.ok(sold.clubId === other && sold.salary > 0)
})

test('ליגת הנוער בונה כושר: מי ששיחק מתעייף ומתחדד, והרעננות חוזרת', () => {
  const start = make()
  const c = playUntil(start, at(start, 'winter'))
  const first = new Map(youthPlayers(start).map((p) => [p.id, p]))
  const active = youthPlayers(c).filter((p) => p.season.apps >= 6 && first.has(p.id))
  assert.ok(active.length > 10)
  const mean = (list, f) => list.reduce((s, p) => s + f(p), 0) / list.length
  assert.ok(mean(active, (p) => p.sharpness) > mean(active, (p) => first.get(p.id).sharpness) + 10)
  assert.ok(youthPlayers(c).every((p) => p.stamina >= 15 && p.stamina <= 100 && p.sharpness <= 100))
  assert.ok(mean(active, (p) => p.stamina) > 60)
  // וגם אחרי חזרה מהבוגרים הוא נכנס למחזורים הבאים
  const [x, id] = signedTeen(make())
  let y = act(patch(x, id, { sharpness: 30 }), { type: 'RETURN_TO_YOUTH', playerId: id })
  y = playUntil(y, at(y, 'league', 4))
  assert.ok(youthOf(y, id).season.apps > 0 && youthOf(y, id).sharpness > 45)
  valid(y)
})
