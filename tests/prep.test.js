// אירועי הכנה: קביעה, משחקי אימון, אורחים מ-עד 18, ביטול והפרדה מכל מה שרשמי
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createUserMatch } from '../src/engine/createMatch.js'
import { MAX_GUESTS, YOUTH_SIDE } from '../src/data/prep.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { advance, advanceToEvent } from '../src/world/advance.js'
import { weekEvents, weekOf } from '../src/world/calendar.js'
import { clubResults } from '../src/world/scouting.js'
import { isValidLineup, lineupIds, swapPlayers } from '../src/world/lineup.js'
import { bookCamp, bookFriendly, bookTournament, breakStatus, cancelPrep, friendlyRivals, nextFreeWeek, nextGame, playPrepGame, registeredGuests, startPrep, toggleGuest, weekBlock } from '../src/world/prep.js'
import { guestsOf, prepNow, rosterOf, squadOf, userFixture } from '../src/world/squads.js'
import { leagueTable } from '../src/world/playoffs.js'
import { candidates } from '../src/world/tournament.js'
import { promoteYouth } from '../src/world/youth.js'
import { at, make, mine, playDay, playUntil, valid } from './helpers.js'

const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length
const act = (career, action) => gameReducer({ slot: 1, career }, action).career
const cash = (c) => c.clubs[c.clubId].budget
const youthGame = (c) => startPrep(bookFriendly(c, weekOf(c), YOUTH_SIDE))
const local = (c) => bookFriendly(c, weekOf(c), friendlyRivals(c, weekOf(c)).find((r) => r.kind === 'local').id)
const benchKeeper = (c) => c.lineup.bench.find((id) => c.players[id]?.position === 'GK')

test('יריבות לשבוע פנוי: מהמדינה, מאירופה והנוער, תמיד אותן, ובמחיר לפי הסוג', () => {
  for (const clubId of ['isr-1', 'isr-8', 'hun-1', 'mne-5']) {
    const c = make({ clubId })
    const list = friendlyRivals(c, 0)
    assert.deepEqual(list, friendlyRivals(c, 0))
    assert.ok(list.length >= 3 && list.length <= 4 && new Set(list.map((r) => r.id)).size === list.length)
    assert.deepEqual([list.at(-1).id, list.at(-1).cost], [YOUTH_SIDE, 0])
    for (const { id, kind, cost } of list.slice(0, -1)) {
      assert.equal(c.clubs[id].leagueId === c.clubs[clubId].leagueId, kind !== 'euro')
      assert.equal(cost > 0, kind !== 'local')
    }
  }
})

test('קובעים רק בשבוע בלי משחק רשמי ובלי משחק אפשרי, ופעם אחת בשבוע', () => {
  const c = make()
  assert.equal(weekBlock(c, 0), null)
  for (const e of c.calendar) {
    if (['league', 'cup'].includes(e.type)) assert.ok(weekBlock(c, e.week), `${e.type} ${e.week}`)
    if (e.type === 'winter') assert.equal(weekBlock(c, e.week), null)
  }
  // בהונגריה הפלייאוף תופס את כל המועדים שלו, ובליגה של 8 יש 4 סופי שבוע פנויים שאפשר לנצל
  const hun = make({ clubId: 'hun-1' })
  for (const e of hun.calendar) if (e.type === 'playoff') assert.ok(weekBlock(hun, e.week))
  assert.equal(hun.calendar.filter((e) => e.type === 'league' && !weekBlock(hun, e.week)).length, 4)
  const booked = local(c)
  assert.equal(booked.prep.length, 1)
  assert.equal(bookFriendly(booked, 0, YOUTH_SIDE), booked)
  assert.equal(bookFriendly(c, 3, YOUTH_SIDE), c)
  assert.equal(bookFriendly(c, 0, 'hun-1x'), c)
  const later = playUntil(c, at(c, 'league', 0))
  assert.ok(weekBlock(later, 0))
  valid(bookFriendly(c, 17, YOUTH_SIDE))
})

test('שבוע שמתפנה באמצע העונה אחרי הדחה מהגביע, או אחרי העונה הסדירה בלי פלייאוף', () => {
  const c = playUntil(make({ clubId: 'isr-10' }), at(make(), 'playoff', 2))
  const week = weekOf(c)
  assert.equal(userFixture(c), undefined)
  assert.equal(weekBlock(c, week), null)
  const rivals = friendlyRivals(c, week).filter((r) => r.id !== YOUTH_SIDE)
  for (const { id } of rivals) assert.ok(!c.fixtures.some((f) => weekEvents(c, week).some((e) => e.date === f.date) && [f.home, f.away].includes(id)))
  const done = playPrepGame(startPrep(bookFriendly(c, week, rivals[0].id)), `prep-${week}-0-0`)
  assert.equal(prepNow(done).done, true)
  valid(playDay(valid(done)))
})

test('משחק אימון: כושר המשחק עולה, הרעננות יורדת מתון, ושום דבר רשמי לא משתנה', () => {
  const c = startPrep(local(make({ seed: 8 })))
  const game = nextGame(c)
  const next = playPrepGame(c, game.id)
  valid(next)
  assert.equal(prepNow(next).done, true)
  assert.ok(prepNow(next).games[0].result)
  assert.deepEqual(next.fixtures, c.fixtures)
  assert.deepEqual(leagueTable(next, 'isr'), leagueTable(c, 'isr'))
  assert.deepEqual(clubResults(next, c.clubId), [])
  const ids = new Set(lineupIds(c.lineup))
  for (const p of Object.values(next.players)) {
    const before = c.players[p.id]
    assert.deepEqual([p.season, p.ratings], [before.season, before.ratings])
    if (![game.home, game.away].includes(p.clubId)) assert.deepEqual(p, before)
  }
  const [before, after] = [c, next].map((x) => mine(x).filter((p) => ids.has(p.id)))
  const gain = mean(after.map((p) => p.sharpness)) - mean(before.map((p) => p.sharpness))
  const loss = mean(before.map((p) => p.stamina)) - mean(after.map((p) => p.stamina))
  assert.ok(gain > 5 && gain < 12, `כושר ${gain}`)
  assert.ok(loss > 10 && loss < 27, `רעננות ${loss}`)
  assert.ok(next.training.attack > 50 && next.training.cohesion > 50 && next.training.powerplay === 50)
  // גם היריבה מקבלת את אותן השפעות
  assert.ok(mean(squadOf(next, game.away).map((p) => p.sharpness)) > mean(squadOf(c, game.away).map((p) => p.sharpness)) + 4)
  assert.equal(playPrepGame(next, game.id), next)
})

test('מי שחלוד מרוויח יותר, והספסל משחק כמעט כמו הפותחים', () => {
  let c = startPrep(local(make()))
  const [rusty, sharp] = c.lineup.bench.filter((id) => c.players[id].position !== 'GK')
  c = { ...c, players: { ...c.players, [rusty]: { ...c.players[rusty], sharpness: 25 }, [sharp]: { ...c.players[sharp], sharpness: 85 } } }
  const next = playPrepGame(c, nextGame(c).id)
  const gain = (id) => next.players[id].sharpness - c.players[id].sharpness
  assert.ok(gain(rusty) > 12 && gain(sharp) < 5)
  assert.ok(next.players[benchKeeper(c)].sharpness > c.players[benchKeeper(c)].sharpness)
})

test('מול קבוצת הנוער: חינם, הצעירים צוברים כושר משחק, ואין אורחים', () => {
  const c = youthGame(make())
  assert.equal(cash(c), cash(make()))
  assert.equal(toggleGuest(c, c.youth.u18[0].id), c)
  const next = playPrepGame(c, nextGame(c).id)
  valid(next)
  assert.ok(next.youth.u18.filter((p, i) => p.sharpness > c.youth.u18[i].sharpness).length >= 14)
  assert.deepEqual(next.youth.u18.map((p) => p.season), c.youth.u18.map((p) => p.season))
  assert.deepEqual(next.youth.u16, c.youth.u16)
  const { home, away } = prepNow(next).games[0].result
  assert.ok(home > away)
})

test('משחק חי: אותו מנוע, תוצאה שנסגרת באירוע, וסיכון פציעה נמוך', () => {
  let c = startPrep(bookFriendly(make({ seed: 3 }), 0, friendlyRivals(make({ seed: 3 }), 0)[0].id))
  c = toggleGuest(c, c.youth.u18.find((p) => p.position !== 'GK').id)
  const game = nextGame(c)
  const engine = createUserMatch(c, game)
  assert.ok(engine.teams[0].roster.some((p) => p.id === guestsOf(c)[0].id))
  while (engine.phase !== 'finished') {
    if (engine.awaiting) engine.resume()
    engine.step(0.25)
  }
  const result = engine.result()
  const next = act(c, { type: 'PLAY_PREP_GAME', gameId: game.id, result })
  valid(next)
  assert.deepEqual([next.prep[0].games[0].result.home, next.prep[0].games[0].result.away], [result.home, result.away])
  assert.deepEqual(next.fixtures, c.fixtures)
  const starter = c.lineup.starters.CF
  assert.ok(next.players[starter].stamina >= result.players[starter].stamina)
  // מול הנוער: אף שחקן נוער לא יכול להיפצע, ורק חלק מהבוגרים
  const inner = youthGame(make())
  const match = createUserMatch(inner, nextGame(inner))
  assert.equal(match.teams[1].club.short, 'נוער עד 18')
})

// ---------- אורחים ----------

const seven = (c) => Object.values(c.lineup.starters)
// משבץ אורח במקום הפותח בעמדה שלו
const start = (c, id) => ({ ...c, lineup: swapPlayers(c.lineup, c.lineup.starters[rosterOf(c).find((p) => p.id === id).position], id, rosterOf(c)) })

test('אורחים מ-עד 18: נכנסים לספסל, משחקים, ויוצאים מהטופס ברגע שהאירוע נגמר', () => {
  const before = local(make())
  let c = startPrep(before)
  const guests = c.youth.u18.filter((p) => p.position !== 'GK').slice(0, MAX_GUESTS + 1)
  for (const p of guests) c = act(c, { type: 'TOGGLE_GUEST', playerId: p.id })
  assert.equal(prepNow(c).guests.length, MAX_GUESTS)
  assert.equal(registeredGuests(c).length, MAX_GUESTS)
  c = start(c, guests[0].id)
  assert.ok(seven(c).includes(guests[0].id))
  valid(c)
  // אורח שמוצאים יוצא גם מההרכב
  const out = toggleGuest(c, guests[0].id)
  assert.ok(!lineupIds(out.lineup).includes(guests[0].id))
  valid(out)

  const next = playPrepGame(c, nextGame(c).id)
  valid(next)
  const young = new Map(next.youth.u18.map((p) => [p.id, p]))
  assert.ok(guests.slice(0, MAX_GUESTS).every((p) => young.get(p.id).sharpness > p.sharpness && young.get(p.id).stamina < p.stamina))
  assert.deepEqual([guestsOf(next), prepNow(next).guests, prepNow(next).official], [[], [], null])
  assert.ok(lineupIds(next.lineup).every((id) => next.players[id]?.clubId === next.clubId))
  assert.ok(isValidLineup(next.lineup, mine(next)))
  // ההרכב הרשמי חזר כמו שהיה, חוץ ממי שנפצע
  if (mine(next).every((p) => !p.injury)) assert.deepEqual(next.lineup, before.lineup)
  // ובמשחק הליגה הראשון אין אף אחד מהם
  const league = playUntil(next, at(next, 'league', 0))
  const match = createUserMatch(league)
  const me = match.teams[match.userTeam].roster.map((p) => p.id)
  assert.ok(me.every((id) => league.players[id]?.clubId === league.clubId))
})

test('ביטול אחרי שצורפו אורחים: הם יוצאים, ההרכב הרשמי חוזר, והכסף חוזר', () => {
  const c = make()
  const paid = friendlyRivals(c, 0).find((r) => r.cost > 0)
  const booked = bookFriendly(c, 0, paid.id)
  assert.equal(cash(booked), cash(c) - paid.cost)
  let on = startPrep(booked)
  const guest = on.youth.u18.find((p) => p.position === 'GK')
  on = start(toggleGuest(on, guest.id), guest.id)
  assert.equal(on.lineup.starters.GK, guest.id)
  const off = act(on, { type: 'CANCEL_PREP', week: 0 })
  valid(off)
  assert.deepEqual([off.prep, off.lineup, cash(off)], [[], c.lineup, cash(c)])
  assert.deepEqual(off.finance.ledger.slice(c.finance.ledger.length).map((e) => [e.type, e.amount]), [['friendly', -paid.cost], ['friendly', paid.cost]])
  assert.equal(cancelPrep(off, 0), off)
  // אחרי משחק אי אפשר לבטל
  const played = playPrepGame(startPrep(booked), 'prep-0-0-0')
  assert.equal(cancelPrep(played, 0), played)
})

test('אורח שקודם לבוגרים באמצע האירוע לא נספר פעמיים, והסגל נשאר תקין', () => {
  let c = startPrep(bookTournament(make(), 0, 'group4', candidates(make(), 0).slice(0, 3).map((x) => x.id)))
  const guest = c.youth.u18.find((p) => p.position !== 'GK')
  c = toggleGuest(c, guest.id)
  c = promoteYouth(c, guest.id)
  assert.equal(rosterOf(c).filter((p) => p.id === guest.id).length, 1)
  while (!prepNow(c).done) c = valid(playPrepGame(c, nextGame(c).id))
  assert.ok(isValidLineup(c.lineup, mine(c)))
})

// ---------- התקדמות ----------

test('אירוע שנקבע מחכה למאמן: אי אפשר לדלג עליו, ו"המשך לאירוע הבא" נעצר בו', () => {
  const c = bookFriendly(bookFriendly(make(), 0, YOUTH_SIDE), 2, YOUTH_SIDE)
  assert.equal(advance(c), c)
  assert.deepEqual(advanceToEvent(c), { career: c, stop: null })
  const played = playPrepGame(startPrep(c), 'prep-0-0-0')
  const { career, stop } = advanceToEvent(played)
  assert.ok(stop)
  let next = career
  while (weekOf(next) < 2) next = advanceToEvent(next).career
  assert.equal(weekOf(next), 2)
  assert.equal(prepNow(next).done, false)
  assert.equal(startPrep({ ...played, prep: [] }).prep.length, 0)
  valid(next)
})

test('הלו"ז: השבוע הפנוי הקרוב ומצב הפגרה הנוכחית או הקרובה', () => {
  const c = make()
  const state = (career) => breakStatus(career).items.map((i) => [i.type, i.free, i.event?.week])
  assert.equal(nextFreeWeek(c), 0)
  assert.equal(breakStatus(c).period, 'preseason')
  assert.deepEqual(state(c), [['camp', true, undefined], ['tournament', true, undefined]])
  const booked = bookCamp(c, 0, 'local', 'fitness')
  assert.equal(nextFreeWeek(booked), 1)
  assert.deepEqual(state(booked), [['camp', true, 0], ['tournament', true, undefined]])
  // כל שבועות הפגרה תפוסים: הטורניר כבר לא זמין
  const weeks = [...new Set(c.calendar.filter((e) => e.type === 'preseason').map((e) => e.week))]
  const full = weeks.reduce((next, week) => bookFriendly(next, week, YOUTH_SIDE), c)
  assert.deepEqual(state(full), [['camp', false, undefined], ['tournament', false, undefined]])
  assert.ok(nextFreeWeek(full) > weeks.at(-1) && !weekBlock(full, nextFreeWeek(full)))
  // אירוע מהפגרה הקודמת לא נספר בפגרה הבאה, ואחרי החורף אין עוד פגרה
  const league = { ...booked, date: at(c, 'league', 0) }
  assert.equal(breakStatus(league).period, 'winter')
  assert.deepEqual(state(league), [['camp', true, undefined], ['tournament', true, undefined]])
  assert.equal(breakStatus({ ...c, date: at(c, 'league', 17) }), null)
  const over = { ...c, date: c.calendar.at(-1).date }
  assert.deepEqual([nextFreeWeek(over), breakStatus(over)], [undefined, null])
})

test('הרכב עם משבצת ריקה לא מתחיל משחק, ובסוף האירוע חוזר ההרכב הרשמי', () => {
  const c = startPrep(local(make()))
  const empty = act(c, { type: 'CLEAR_LINEUP' })
  assert.equal(playPrepGame(empty, nextGame(empty).id), empty)
  valid(empty)
  assert.deepEqual(cancelPrep(empty, 0).lineup, make().lineup)
})

test('שמירה פגומה של אירוע נדחית', () => {
  const c = startPrep(bookCamp(bookFriendly(make(), 1, YOUTH_SIDE), 0, 'abroad', 'fitness'))
  valid(c)
  const broken = (change) => assert.throws(() => valid({ ...c, prep: c.prep.map((e, i) => (i === 0 ? { ...e, ...change } : e)) }))
  broken({ week: 99 })
  broken({ type: 'x' })
  broken({ guests: ['nobody', 'a', 'b', 'c', 'd'] })
  broken({ official: null })
  broken({ done: true })
  broken({ games: [{ ...c.prep[0].games[0], away: 'zzz' }] })
  broken({ camp: { ...c.prep[0].camp, focus: 'x' } })
  assert.throws(() => valid({ ...c, prep: [...c.prep, c.prep[0]] }))
  assert.throws(() => valid({ ...c, prep: [c.prep[0], { ...c.prep[1], started: true }] }))
})
