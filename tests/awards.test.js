// פרסי סוף העונה, ותוספת המורל והשווי שנמשכת עונה אחת בלבד
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boostOf } from '../src/data/awards.js'
import { LEAGUES } from '../src/data/leagues.js'
import { ROOKIE_AGE, giveAwards, seasonScore } from '../src/world/awards.js'
import { cupWinner } from '../src/world/cups.js'
import { priceOf } from '../src/world/players.js'
import { createRng } from '../src/world/rng.js'
import { agePlayer, startNextSeason } from '../src/world/seasonEnd.js'
import { topScorers } from '../src/world/standings.js'
import { leagueClubIds } from '../src/world/squads.js'
import { marketValue } from '../src/world/transfers.js'
import { graduates, releaseGraduates, toSenior } from '../src/world/youth.js'
import { fresh, make, mine, playDay, playSeason, valid } from './helpers.js'

const next = (c) => startNextSeason(releaseGraduates(c, graduates(c).map((p) => p.id)))
const round500 = (v) => Math.round(v / 500) * 500
const wonIn = (c, year) => Object.values(c.players).filter((p) => p.awards?.some((a) => a.year === year))
const games = (c, id) => c.fixtures.filter((f) => f.result && [f.home, f.away].includes(id)).length

const end = playSeason(make({ seed: 21, clubId: 'hun-1' }))

test('כל ליגה מחלקת ארבעה פרסים, ומצטיין אירופה מהקבוצה שזכתה', () => {
  valid(end)
  for (const { id } of LEAGUES) {
    const clubs = leagueClubIds(end, id)
    const winner = (type) => Object.values(end.players).filter((p) => clubs.includes(p.clubId) && p.awards?.some((a) => a.type === type && a.year === end.year))
    const [mvp, keeper, rookie, scorer] = ['mvp', 'keeper', 'rookie', 'scorer'].map((type) => (assert.equal(winner(type).length, 1, `${id} ${type}`), winner(type)[0]))
    assert.ok(keeper.position === 'GK' && rookie.age <= ROOKIE_AGE && rookie !== mvp)
    assert.equal(scorer.id, topScorers(end.players, clubs, 1)[0].id)
    for (const [p, share] of [[mvp, 0.6], [keeper, 0.6], [rookie, 0.4]]) assert.ok(p.season.rated >= games(end, p.clubId) * share)
  }
  const euro = Object.values(end.players).filter((p) => p.awards?.some((a) => a.type === 'euro'))
  assert.deepEqual([euro.length, euro[0].clubId], [1, cupWinner(end.fixtures, 'euro')])
})

test('הארכיון: רק הליגה שלי ואירופה, עם הפורטרט, המועדון והנתון של אותו יום', () => {
  const { awards, scorer } = end.history.at(-1)
  assert.deepEqual(awards.map((a) => a.type), ['mvp', 'keeper', 'rookie', 'scorer', 'euro'])
  for (const a of awards) {
    const p = Object.values(end.players).find((x) => x.name === a.name && x.clubId === a.clubId)
    assert.deepEqual([a.face, a.number, a.position, Boolean(a.mirrored)], [p.face, p.number, p.position, Boolean(p.mirrored)])
    assert.ok(a.type === 'euro' || end.clubs[a.clubId].leagueId === 'hun')
    assert.ok(a.note.length > 3 && !/NaN|undefined/.test(a.note))
  }
  assert.equal(awards.find((a) => a.type === 'scorer').name, scorer.name)
  assert.ok(JSON.stringify(awards).length < 1400)
})

test('הודעה אחת לכל זוכה שלי, גם אם זכה בכמה פרסים', () => {
  const bare = { ...end, history: [], inbox: [], players: Object.fromEntries(Object.entries(end.players).map(([id, p]) => [id, { ...p, awards: undefined }])) }
  const star = mine(bare).find((p) => p.position === 'CF')
  const c = { ...bare, players: { ...bare.players, [star.id]: { ...star, season: { apps: 40, rated: 40, score: 390, goals: 200, assists: 90, saves: 0, exclusions: 0 } } } }
  const { next: after } = giveAwards(c)
  const about = fresh(after, c).filter((m) => m.kind === 'award' && m.text.startsWith(star.name))
  assert.equal(about.length, 1)
  assert.match(about[0].text, /שחקן העונה ובפרס מלך השערים.*\+8.*\+10%/)
  assert.ok(about[0].text.length <= 200)
})

test('תוספת השווי: בדיוק עונה אחת, לא מצטברת, ולא נוגעת בשכר', () => {
  let c = next(end)
  const exact = (career) => {
    valid(career)
    for (const p of Object.values(career.players)) assert.equal(p.value, round500(priceOf(p).value * boostOf(p, career.year - 1).value), p.id)
  }
  exact(c)
  const winners = wonIn(c, end.year)
  assert.ok(winners.length > 10 && winners.some((p) => p.value > priceOf(p).value))
  // מחיר ההעברה נגזר מהשווי בלי תוספת נוספת, והשווי לא זז במהלך העונה
  const star = winners.find((p) => p.contract === 2)
  assert.equal(marketValue(c, star), star.value)
  const before = new Map(Object.values(c.players).map((p) => [p.id, p.value]))
  c = playSeason(c)
  for (const p of Object.values(c.players)) if (before.has(p.id)) assert.equal(p.value, before.get(p.id))
  c = next(c)
  exact(c)
  // מי שזכה בעונה הראשונה ולא בשנייה חזר למחיר הרגיל
  const back = wonIn(c, end.year).filter((p) => !p.awards.some((a) => a.year === end.year + 1))
  assert.ok(back.length > 3 && back.every((p) => p.value === priceOf(p).value))
})

test('שני פרסים, או זכייה שנה אחר שנה: רק התוספת הגדולה, פעם אחת', () => {
  const p = { ...mine(make())[3], age: 24, morale: 70 }
  const awards = [{ type: 'scorer', year: 2026 }, { type: 'mvp', year: 2026 }, { type: 'euro', year: 2026 }]
  const plain = agePlayer(p, createRng(1), 2026)
  const once = agePlayer({ ...p, awards }, createRng(1), 2026)
  assert.deepEqual([once.value, once.morale, once.salary], [round500(plain.value * 1.1), plain.morale + 8, plain.salary])
  const again = agePlayer({ ...once, awards: [...awards, { type: 'mvp', year: 2027 }] }, createRng(1), 2027)
  assert.equal(again.value, round500(priceOf(again).value * 1.1))
  assert.equal(agePlayer(once, createRng(1), 2027).value, priceOf(agePlayer(once, createRng(1), 2027)).value)
  assert.equal(agePlayer({ ...p, awards: awards.slice(0, 1), morale: 100 }, createRng(1), 2026).morale, 90)
  // חזר לנוער ועלה שוב באותה עונה: אותו שווי
  const young = { ...once, marks: [] }
  assert.equal(toSenior(young, [], 2027).value, round500(priceOf(once).value * 1.1))
  assert.equal(toSenior(young, [], 2028).value, priceOf(once).value)
})

test('הציון העונתי: אותו כלל למשחק חי ולמדומה, ומי שלא באמת שיחק לא מדורג', () => {
  const quick = { goals: 2, assists: 0, saves: 0, exclusions: 1, seconds: 1300 }
  const live = { ...quick, turnovers: 3, steals: 5, blocks: 4, drawn: 3, shots: 4, conceded: 0 }
  assert.ok(Math.abs(seasonScore(quick, false, 9, 2) - seasonScore(live, false, 9, 2)) < 0.15) // חטיפות וחסימות, שיש רק במשחק חי, לא נספרות
  const keeper = (conceded, saves, extra) => seasonScore({ goals: 0, assists: 0, exclusions: 0, seconds: 1920, saves, ...extra }, true, conceded, 0)
  assert.ok(keeper(7, 7) > keeper(12, 11) && keeper(12, 11) > keeper(17, 15))
  assert.ok(Math.abs(keeper(12, 11) - keeper(12, 20, { turnovers: 0, conceded: 12 })) < 0.15)
  for (const p of Object.values(end.players)) {
    const { score, rated, apps, conceded } = p.season
    assert.ok(rated === undefined ? score === undefined : rated <= apps && score / rated >= 1 && score / rated <= 10)
    assert.equal(conceded === undefined, p.position !== 'GK' || apps === 0)
  }
})

test('עונה בלי אף מועמד לפרס לא נופלת', () => {
  const players = Object.fromEntries(Object.entries(end.players).map(([id, p]) => [id, { ...p, awards: undefined, season: { apps: 0, goals: 0, assists: 0, saves: 0, exclusions: 0 } }]))
  assert.deepEqual(giveAwards({ ...end, players }).awards, [])
  valid(playDay(next(end)))
})
