// המרת שמירות אמיתיות מגרסה 9: שתיים מהקוד של 1.6.0 (אמצע העונה השנייה, עם רכישה בחורף, וסוף אותה עונה), ואחת מפיתוח 1.7 עם טקטיקות הרחקה
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { migrateCareer } from '../src/state/migrate.js'
import { listSaves, loadCareer, parseImport } from '../src/state/saves.js'
import { careerStats } from '../src/world/players.js'
import { clubRecords, leagueRecords } from '../src/world/records.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { graduates, releaseGraduates, youthPlayers } from '../src/world/youth.js'
import { before11, mine, oldSeason, playDay, playSeason, valid } from './helpers.js'

const text = Object.fromEntries(['v9', 'v9-end', 'v9-manup'].map((k) => [k, gunzipSync(readFileSync(new URL(`./fixtures/save-${k}.json.gz`, import.meta.url))).toString()]))
const old = Object.fromEntries(Object.entries(text).map(([k, t]) => [k, JSON.parse(t).career]))
const now = Object.fromEntries(Object.entries(text).map(([k, t]) => [k, parseImport(t)]))
const next = (c) => startNextSeason(releaseGraduates(c, graduates(c).map((p) => p.id)))
const plain = ({ ...p }) => ({ ...p, season: oldSeason(p.season) })

for (const k of Object.keys(old)) {
  test(`${k}: רק נוסף, דירוגים ופנים לא השתנו, וההמרה דטרמיניסטית`, () => {
    const [a, b] = [old[k], before11(now[k])]
    assert.deepEqual([a.version, b.version], [9, 12])
    for (const key of Object.keys(a)) if (!['version', 'tactics', 'players', 'inbox', 'unread'].includes(key)) assert.deepEqual(b[key], a[key], key)
    assert.deepEqual(Object.keys(b).filter((key) => !(key in a)).sort(), ['facilities', 'legends', 'records', 'sponsors'])
    assert.deepEqual(Object.fromEntries(Object.entries(b.players).map(([id, p]) => [id, plain(p)])), a.players)
    assert.deepEqual(b.tactics, { manUp: '4-2', manDown: 'zone', ...a.tactics })
    assert.deepEqual(parseImport(text[k]), now[k])
    const source = structuredClone(a)
    migrateCareer(source)
    assert.deepEqual(source, a)
  })

  test(`${k}: סטטיסטיקת העונה נספרת פעם אחת, גם אחרי המעבר לעונה הבאה`, () => {
    let c = now[k]
    for (const p of Object.values(c.players)) assert.deepEqual(careerStats(p), { apps: p.season.apps, goals: p.season.goals, saves: p.season.saves })
    const squad = mine(c).filter((p) => p.season.apps)
    for (const p of squad) assert.deepEqual(c.legends[p.id], { name: p.name, apps: p.season.apps, goals: p.season.goals, saves: p.season.saves, base: 0 })
    const returned = youthPlayers(c).filter((p) => p.elsewhere?.season.apps)
    assert.equal(Object.keys(c.legends).length, squad.length + returned.length)
    c = playSeason(c)
    for (const p of mine(c)) if (squad.some((x) => x.id === p.id)) assert.equal(c.legends[p.id].goals, p.season.goals)
    const before = clubRecords(c)
    const totals = new Map(Object.values(c.players).map((p) => [p.id, careerStats(p)]))
    c = valid(next(valid(c)))
    const after = clubRecords(c)
    assert.deepEqual([after.scorer?.goals, after.apps?.apps, after.goals, after.win, after.streak], [before.scorer?.goals, before.apps?.apps, before.goals, before.win, before.streak])
    for (const p of Object.values(c.players)) if (totals.has(p.id)) assert.deepEqual(careerStats(p), totals.get(p.id))
    valid(playDay(playDay(c)))
  })
}

test('ארון ושיאים נבנים מההיסטוריה, בלי להמציא פרסים לעונות קודמות', () => {
  const c = now['v9-end']
  assert.ok(c.history.length === 2 && c.history.every((h) => h.awards === undefined))
  const { champions, goals } = leagueRecords(c)
  assert.deepEqual(champions, { count: 2, clubIds: ['hun-1'] })
  assert.equal(goals.goals, Math.max(...c.history.map((h) => h.scorer.goals)))
  // שיא השערים שלי: מלך השערים מהעונה הקודמת אם היה שלי, או הכובש המוביל העונה
  const known = [...c.history.filter((h) => h.scorer.clubId === c.clubId && h.year < c.year).map((h) => h.scorer.goals), ...mine(c).map((p) => p.season.goals)]
  assert.equal(clubRecords(c).goals.goals, Math.max(...known))
  assert.ok(clubRecords(c).win && clubRecords(c).streak.best >= 2)
})

test('אמצע עונה: ציון עונתי מוערך לכל מי ששיחק, ובסוף העונה יש פרסים', () => {
  const c = now.v9
  for (const p of Object.values(c.players)) {
    const { apps, rated, score, conceded } = p.season
    if (!apps) assert.equal(rated, undefined)
    else assert.ok(rated === apps && score / rated >= 1 && score / rated <= 10 && (conceded === undefined) === (p.position !== 'GK'))
  }
  const end = playSeason(c)
  assert.deepEqual(end.history.at(-1).awards.map((a) => a.type), ['mvp', 'keeper', 'rookie', 'scorer', 'euro'])
})

test('מהדפדפן ומקובץ: אותה תוצאה, ובמסך הפתיחה כתוב שהשמירה תומר', () => {
  const data = new Map([['waterpolo-manager:save:1', text['v9-manup']]])
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) }
  assert.deepEqual(loadCareer(1, storage), now['v9-manup'])
  assert.deepEqual([listSaves(storage)[0].converts, now['v9-manup'].tactics.manUp, now['v9-manup'].tactics.manDown], [true, '3-3', 'press'])
  assert.equal(data.get('waterpolo-manager:save:1'), text['v9-manup'])
})
