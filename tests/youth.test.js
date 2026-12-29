import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bodyOf } from '../src/data/physique.js'
import { POTENTIAL_ERROR } from '../src/data/staff.js'
import { attrsOf } from '../src/data/positions.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { healthyLineup, isValidLineup, lineupIds, swapPlayers } from '../src/world/lineup.js'
import { levelOf } from '../src/world/players.js'
import { isSeasonOver, startNextSeason } from '../src/world/seasonEnd.js'
import { SQUAD_MAX, isLegalSquad, leagueClubIds } from '../src/world/squads.js'
import { potentialError } from '../src/world/staff.js'
import { MARKS, LAYERS, graduates, layerOf, promoteBlock, promoteYouth, seasonGain, starsOf, trendOf, youthPlayers } from '../src/world/youth.js'
import { askingTerms } from '../src/world/contracts.js'
import { youthPosition, youthTable } from '../src/world/youthLeague.js'
import { at, fresh, make, mine, playDay, playSeason, playUntil, valid, withStaff } from './helpers.js'

const act = (career, action) => gameReducer({ slot: 1, career }, action).career
const keepers = (list) => list.filter((p) => p.position === 'GK').length
const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length

function checkLayers(c, label = '') {
  const [min, max] = [15, 22]
  for (const layer of LAYERS) {
    const list = c.youth[layer]
    assert.ok(list.length >= min && list.length <= max, `${label} ${layer}: ${list.length}`)
    assert.ok(keepers(list) >= 2 && keepers(list) <= 3, `${label} ${layer}: ${keepers(list)} שוערים`)
    assert.equal(new Set(list.map((p) => p.number)).size, list.length)
    const [from, to] = layer === 'u18' ? [15, 18] : [14, 16]
    assert.ok(list.every((p) => p.age >= from && p.age <= to), `${label} ${layer}: ${list.map((p) => p.age)}`)
  }
}

test('שתי שכבות: 15-22 מקומיים, 2-3 שוערים, מבנה שחקן מלא וגוף שגדל עם הגיל', () => {
  for (const [seed, clubId] of [[1, 'isr-1'], [2, 'isr-10'], [3, 'hun-1'], [4, 'mne-6']]) {
    const c = make({ seed, clubId })
    checkLayers(c, clubId)
    for (const p of youthPlayers(c)) {
      assert.deepEqual(Object.keys(p.attrs), attrsOf(p.position))
      assert.ok(p.nationality === c.clubs[clubId].leagueId && ['left', 'right'].includes(p.hand) && p.potential > p.overall)
      assert.ok(bodyOf(p).weight < p.weight && bodyOf(p).height < p.height)
    }
    const level = (layer) => mean(c.youth[layer].map((p) => p.overall))
    assert.ok(level('u16') < level('u18') && level('u18') < mean(mine(c).map((p) => p.overall)))
    valid(c)
  }
  assert.equal(make().players[make().youth.u18[0].id], undefined) // לא חלק מהסגל
})

test('התקדמות: תלויה ברמת מאמן הנוער, והחץ והמספר משקפים אותה', () => {
  const gain = (staff) => {
    const end = playSeason(withStaff(make(), staff))
    checkLayers(end)
    return { end, mean: mean(youthPlayers(end).map(seasonGain)) }
  }
  const [none, normal, best] = [gain({}), gain({ youth: 1 }), gain({ youth: 5 })]
  assert.ok(none.mean < normal.mean && normal.mean < best.mean, `${none.mean} ${normal.mean} ${best.mean}`)
  assert.ok(none.mean > 1 && best.mean < 9)
  const trends = (x) => youthPlayers(x.end).filter((p) => trendOf(p) === 'up').length
  assert.ok(trends(best) > trends(none))
  assert.ok(youthPlayers(best.end).every((p) => p.overall <= p.potential && p.marks.length === MARKS))
})

test('פוטנציאל: 1-5 כוכבים, והדיוק לפי הטוב מבין מאמן הנוער והאנליסט', () => {
  const c = make()
  assert.equal(potentialError(withStaff(c)), POTENTIAL_ERROR[0])
  assert.equal(potentialError(withStaff(c, { youth: 2, analyst: 4 })), POTENTIAL_ERROR[4])
  const level = levelOf(c.clubs[c.clubId].prestige)
  const base = c.youth.u18[0]
  const exact = withStaff(c, { analyst: 5 })
  assert.deepEqual([-20, -6, 0, 5, 12].map((d) => starsOf(exact, { ...base, potential: level + d })), [1, 2, 3, 4, 5])
  // הטעות הממוצעת מול ההערכה המדויקת קטנה ככל שהצוות טוב יותר
  const wrong = (staff) => mean(Array.from({ length: 300 }, (_, i) => {
    const p = { ...base, id: `x${i}`, potential: level - 12 + (i % 24) }
    return Math.abs(starsOf(withStaff(c, staff), p) - starsOf(exact, p))
  }))
  assert.ok(wrong({}) > wrong({ youth: 3 }) && wrong({ youth: 3 }) > wrong({ youth: 5 }))
  assert.equal(starsOf(c, base), starsOf(c, { ...base })) // ההערכה קבועה ולא קופצת
})

test('ליגת נוער: טבלה עקבית, סטטיסטיקה תואמת לשערים, ומקום לכל שכבה', () => {
  const c = playSeason(make({ seed: 9 }))
  const ids = leagueClubIds(c, 'isr')
  for (const layer of LAYERS) {
    const table = youthTable(c, layer)
    assert.deepEqual(table.map((r) => r.clubId).sort(), [...ids].sort())
    assert.ok(table.every((r) => r.played === 18 && r.won + r.drawn + r.lost === 18 && r.points === r.won * 3 + r.drawn))
    assert.equal(table.reduce((s, r) => s + r.gf - r.ga, 0), 0)
    const me = table.find((r) => r.clubId === c.clubId)
    assert.equal(c.youth[layer].reduce((s, p) => s + p.season.goals, 0), me.gf)
    assert.ok(c.youth[layer].filter((p) => p.position === 'GK').reduce((s, p) => s + p.season.saves, 0) > 50)
    assert.equal(c.youth[layer].reduce((s, p) => s + p.season.apps, 0), 18 * 13)
    assert.ok(c.youth[layer].every((p) => p.ratings.length <= 5))
    assert.equal(table[youthPosition(c, layer) - 1].clubId, c.clubId)
  }
})

test('ליגת נוער: קבוצה ממוצעת לא שולטת ולא נמחצת', () => {
  const places = []
  for (const [seed, clubId] of [[1, 'hun-4'], [2, 'ita-5'], [3, 'isr-5'], [4, 'esp-4'], [5, 'gre-4'], [6, 'cro-5']]) {
    const c = playSeason(make({ seed, clubId }))
    for (const layer of LAYERS) places.push((youthPosition(c, layer) - 1) / (youthTable(c, layer).length - 1))
  }
  assert.ok(mean(places) > 0.25 && mean(places) < 0.75, `${mean(places)}`)
})

test('מעקב: הכוכב נשמר, מגיעים עדכונים על התקדמות, והוא נעלם עם השחקן', () => {
  let c = withStaff(make(), { youth: 5 })
  const star = [...c.youth.u16].sort((a, b) => b.potential - b.overall - (a.potential - a.overall))[0]
  c = act(c, { type: 'TOGGLE_WATCH', playerId: star.id })
  assert.equal(c.youth.watch[star.id], star.overall)
  assert.equal(act(c, { type: 'TOGGLE_WATCH', playerId: star.id }).youth.watch[star.id], undefined)
  assert.equal(act(c, { type: 'TOGGLE_WATCH', playerId: 'nobody' }), c)
  const texts = []
  c = playSeason(c, (x, before) => texts.push(...fresh(x, before).map((m) => m.text)))
  assert.ok(texts.some((t) => t.startsWith('במעקב') && t.includes(star.name)))
  assert.ok(texts.some((t) => t.startsWith('דוח נוער') && t.includes(star.name)))
  valid(c)
})

test('קידום באמצע העונה: מגיל 16, עד תקרת 20, והשכבות מתמלאות מחדש', () => {
  let c = playUntil(make(), at(make(), 'league', 5))
  const kid = c.youth.u16.find((p) => p.age < 16)
  assert.match(promoteBlock(c, kid), /מגיל 16/)
  assert.equal(promoteYouth(c, kid.id), c)
  // עילוי בן 16 מ-עד 16
  const prodigy = c.youth.u16.find((p) => p.age === 16)
  if (prodigy) assert.ok(promoteYouth(c, prodigy.id).players[prodigy.id])

  const field = c.youth.u18.find((p) => p.position !== 'GK')
  c = act(c, { type: 'PROMOTE_YOUTH', playerId: field.id })
  const senior = c.players[field.id]
  assert.ok(senior.clubId === c.clubId && senior.marks === undefined && senior.season.apps === 0)
  const benchId = c.lineup.bench.find((id) => c.players[id].position !== 'GK')
  assert.ok(lineupIds(swapPlayers(c.lineup, benchId, field.id, mine(c))).includes(field.id))

  for (const p of c.youth.u18.filter((x) => x.position === 'GK')) c = promoteYouth(c, p.id)
  checkLayers(c, 'אחרי קידום השוערים')
  while (!promoteBlock(c)) c = promoteYouth(c, c.youth.u18.find((p) => p.age >= 16 && !promoteBlock(c, p)).id)
  assert.equal(mine(c).length, SQUAD_MAX)
  assert.match(promoteBlock(c), /הסגל מלא/)
  assert.equal(promoteYouth(c, c.youth.u18[0].id), c)
  checkLayers(c, 'אחרי מילוי הסגל')
  assert.equal(new Set(mine(c).map((p) => p.number)).size, SQUAD_MAX)
  valid(c)
  // גם כשמרוקנים את השכבות שוב ושוב הן נשארות חוקיות
  for (let i = 0; i < 25; i++) {
    const p = c.youth.u18.find((x) => x.age >= 16)
    const players = { ...c.players }
    delete players[mine(c).find((x) => !lineupIds(c.lineup).includes(x.id)).id]
    c = promoteYouth({ ...c, players }, p.id)
    checkLayers(c, `סיבוב ${i}`)
  }
  valid(c)
})

test('קידום בזמן פציעות: הצעיר משלים ספסל שהתקצר, והשמירה נשארת תקינה', () => {
  const c = make()
  const players = { ...c.players }
  for (const p of mine(c).filter((x) => x.position !== 'GK').slice(0, 4)) players[p.id] = { ...p, injury: { type: 'groin', days: 20 } }
  const short = { ...c, players, lineup: healthyLineup(c.lineup, Object.values(players).filter((p) => p.clubId === c.clubId)) }
  valid(short)
  assert.ok(short.lineup.bench.length < 8)
  const kid = c.youth.u18.find((p) => p.position !== 'GK')
  const next = promoteYouth(short, kid.id)
  assert.ok(next.lineup.bench.includes(kid.id))
  assert.equal(next.lineup.bench.length, short.lineup.bench.length + 1)
  valid(next)
})

test('סוף עונה: אפשר לשחרר גם את כל שוערי עד 18, והשמירה נשארת תקינה', () => {
  const end = playSeason(make({ seed: 3 }))
  const youth = { ...end.youth, u18: end.youth.u18.map((p) => (p.position === 'GK' ? { ...p, age: 18 } : p)) }
  const next = act({ ...end, youth }, { type: 'RELEASE_YOUTH', playerIds: youth.u18.map((p) => p.id) })
  assert.equal(keepers(next.youth.u18), 0)
  valid(next)
  checkLayers(startNextSeason(next))
})

test('סוף עונה: בני 18 מחכים להחתמה או שחרור, ואחרי המעבר השכבות מתחדשות', () => {
  const end = playSeason(make({ seed: 21 }))
  const waiting = graduates(end)
  assert.ok(waiting.length > 0 && waiting.every((p) => p.age === 18))
  assert.equal(graduates(playUntil(make(), at(make(), 'league', 3))).length, 0)
  const { years, salaryFor } = askingTerms(end, waiting[0])
  const signed = act(end, { type: 'OFFER_CONTRACT', playerId: waiting[0].id, salary: salaryFor(years), years })
  assert.ok(signed.players[waiting[0].id])
  valid(signed)
  const rest = graduates(signed).map((p) => p.id)
  const decided = act(signed, { type: 'RELEASE_YOUTH', playerIds: rest })
  assert.equal(graduates(decided).length, 0)
  assert.equal(act(decided, { type: 'RELEASE_YOUTH', playerIds: [decided.youth.u18[0]?.id] }), decided) // רק בני 18
  valid(decided)

  const next = act(decided, { type: 'NEXT_SEASON', year: decided.year })
  assert.equal(next.year, end.year + 1)
  checkLayers(next)
  for (const id of rest) assert.ok(next.players[id]?.clubId !== next.clubId && !layerOf(next, id))
  for (const p of end.youth.u16) {
    const now = youthPlayers(next).find((x) => x.id === p.id)
    if (!now) continue
    assert.equal(now.age, p.age + 1)
    if (now.age >= 17) assert.equal(layerOf(next, p.id), 'u18')
    assert.ok(seasonGain(now) === 0 && now.season.apps === 0)
  }
  const known = new Set(youthPlayers(end).map((p) => p.id))
  const fresh = next.youth.u16.filter((p) => !known.has(p.id))
  assert.ok(fresh.length >= 5 && fresh.every((p) => p.age <= 15))
  valid(next)
})

test('דור חדש: איכותו עולה עם רמת מאמן הנוער', () => {
  const quality = (staff) => {
    const list = []
    for (const seed of [1, 2, 3, 4]) {
      const end = playSeason(withStaff(make({ seed }), staff))
      const next = startNextSeason(end)
      const known = new Set(youthPlayers(end).map((p) => p.id))
      list.push(...youthPlayers(next).filter((p) => !known.has(p.id)).map((p) => p.potential))
    }
    return mean(list)
  }
  assert.ok(quality({ youth: 5 }) - quality({}) > 4)
})

test('סגל שהתרוקן מושלם קודם מהנוער', () => {
  const end = playSeason(make())
  const players = Object.fromEntries(Object.entries(end.players).map(([id, p]) => [id, p.clubId === end.clubId ? { ...p, age: 41 } : p]))
  const next = startNextSeason({ ...end, players })
  assert.ok(isLegalSquad(mine(next)) && isValidLineup(next.lineup, mine(next)))
  assert.ok(mine(next).filter((p) => p.id.startsWith('y')).length >= 5)
  checkLayers(next)
  valid(next)
})

test('ארבע עונות ברצף: השכבות תמיד חוקיות והשמירה תקינה', () => {
  let c = make({ seed: 33, clubId: 'mne-6' })
  for (let y = 0; y < 4; y++) {
    c = playSeason(c, (x) => {
      if (!isSeasonOver(x)) checkLayers(x, x.date)
    })
    c = startNextSeason(c)
    checkLayers(c, `פתיחת עונה ${y + 1}`)
    valid(c)
  }
  assert.ok(JSON.stringify(c).length < 1.1e6) // שלוש משבצות נכנסות במכסת הדפדפן
  assert.ok(playDay(c))
})
