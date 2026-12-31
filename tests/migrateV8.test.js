// המרת שמירות אמיתיות מגרסה 8, שנוצרו עם הקוד של 1.5.0: אמצע עונה, סוף עונה, ואמצע טורניר. ונעילת הפנים לאורך שנים.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { BOYS, assignPortraits, hasOutgrown, portraitGroup, portraitOf } from '../src/art/portraits.js'
import { migrateCareer } from '../src/state/migrate.js'
import { parseImport } from '../src/state/saves.js'
import { captainOf } from '../src/world/captain.js'
import { lockFaces } from '../src/world/faces.js'
import { playPrepGame, nextGame } from '../src/world/prep.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { prepNow, squadOf } from '../src/world/squads.js'
import { before11, make, oldSeason, playDay, playSeason, valid } from './helpers.js'

const text = Object.fromEntries(['v8', 'v8-end', 'v8-cup'].map((k) => [k, gunzipSync(readFileSync(new URL(`./fixtures/save-${k}.json.gz`, import.meta.url))).toString()]))
const old = Object.fromEntries(Object.entries(text).map(([k, t]) => [k, JSON.parse(t).career]))
const now = Object.fromEntries(Object.entries(text).map(([k, t]) => [k, parseImport(t)]))
const everyone = (c) => [...Object.values(c.players), ...c.youth.u18, ...c.youth.u16, ...Object.values(c.freeAgents)]
const young = (c) => ({ ...c, youth: { ...c.youth, u18: c.youth.u18.filter((p) => p.age < 18) } })
const plain = ({ experience, leadership, face, mirrored, ...p }) => (assert.ok(experience >= 1 && experience <= 99 && leadership >= 1 && leadership <= 99 && face && mirrored !== false), { ...p, season: oldSeason(p.season) })

for (const k of Object.keys(old)) {
  test(`${k}: רק נוסף, שום דבר לא השתנה, וההמרה דטרמיניסטית`, () => {
    const [a, b] = [old[k], before11(now[k])]
    assert.deepEqual([a.version, b.version], [8, 11])
    const changed = ['version', 'tactics', 'players', 'youth', 'freeAgents', 'inbox', 'unread']
    for (const key of Object.keys(a)) if (!changed.includes(key)) assert.deepEqual(b[key], a[key], key)
    assert.deepEqual(Object.keys(b).filter((key) => !(key in a)).sort(), ['captainOpen', 'captains', 'facilities', 'legends', 'records', 'sponsors'])
    assert.deepEqual(b.tactics, { ...a.tactics, manUp: '4-2', manDown: 'zone' })
    assert.deepEqual(everyone(b).map(plain), everyone(a))
    assert.deepEqual(b.inbox.slice(2), a.inbox.slice(0, b.inbox.length - 2)) // הודעה אחת לכל שלב
    assert.deepEqual(parseImport(text[k]), now[k])
    const source = structuredClone(a)
    migrateCareer(source)
    assert.deepEqual(source, a)
  })

  test(`${k}: הפנים שראו לפני העדכון נשארות בדיוק`, () => {
    const [a, b] = [old[k], now[k]]
    const groups = new Map([[a.clubId, [...a.youth.u18, ...a.youth.u16]]])
    for (const p of Object.values(a.players)) groups.set(p.clubId, [...(groups.get(p.clubId) ?? []), p])
    for (const p of Object.values(a.freeAgents)) groups.set(p.id, [p]) // לכל חופשי בנפרד
    const faces = new Map(everyone(b).map((p) => [p.id, p.face]))
    for (const squad of groups.values()) for (const [id, name] of assignPortraits(squad, { legacy: true })) assert.equal(faces.get(id), name)
  })

  test(`${k}: קפטן אוטומטי לכל קבוצה, הבחירה פתוחה, והמשך עד העונה הבאה תקין`, () => {
    let c = now[k]
    assert.ok(c.captainOpen)
    for (const id of Object.keys(c.clubs)) assert.equal(c.players[captainOf(c, id)].clubId, id)
    while (prepNow(c) && !prepNow(c).done) c = valid(playPrepGame(c, nextGame(c).id))
    c = playSeason(c)
    valid(c)
    c = valid(startNextSeason(young(c)))
    assert.ok(everyone(c).every((p) => p.face && !hasOutgrown(p)))
    valid(playDay(playDay(c)))
  })
}

test('שמירת v9 פגומה נדחית', () => {
  const some = (c) => c.players[Object.keys(c.players)[0]]
  const breaks = [
    (c) => delete c.captains,
    (c) => (c.captains[c.clubId] = 'nobody'),
    (c) => (c.captains[Object.keys(c.captains).find((id) => id !== c.clubId)] = null), // רק לי מותר בלי קפטן
    (c) => (c.captainOpen = 'yes'),
    (c) => (some(c).experience = 140),
    (c) => delete some(c).leadership,
    (c) => (some(c).face = 'young_99'),
    (c) => (some(c).mirrored = 'yes'),
  ]
  for (const fn of breaks) {
    const c = structuredClone(now.v8)
    fn(c)
    assert.throws(() => parseImport(JSON.stringify({ career: c })), /אינו שמירה תקינה/, `${fn}`)
  }
  const none = structuredClone(now.v8)
  none.captains[none.clubId] = null
  valid(none)
})

test('פנים: נשארות לאורך שנים, ומתחלפות רק פעם אחת, כשנער מתבגר', () => {
  let c = make({ seed: 5 })
  const changes = new Map()
  for (let year = 0; year < 3; year++) {
    const before = new Map(everyone(c).map((p) => [p.id, p]))
    c = valid(startNextSeason(young(playSeason(c))))
    for (const p of everyone(c)) {
      const was = before.get(p.id)
      if (!was || was.face === p.face) continue
      changes.set(p.id, (changes.get(p.id) ?? 0) + 1)
      assert.ok(p.age >= 21 && (was.face.startsWith('young') || (p.position === 'GK' && BOYS.gk.includes(Number(was.face.split('_')[1])))), `${p.id} ${was.face} ${p.face}`)
      assert.ok(!hasOutgrown(p))
    }
    for (const clubId of Object.keys(c.clubs)) {
      const squad = clubId === c.clubId ? [...squadOf(c, clubId), ...c.youth.u18, ...c.youth.u16] : squadOf(c, clubId)
      const seen = squad.map((p) => `${p.face}${p.mirrored ? '*' : ''}`)
      assert.ok(new Set(seen).size >= seen.length - 1, clubId)
    }
  }
  assert.ok(changes.size > 10 && [...changes.values()].every((n) => n === 1))
  // בוגר בן 30 שהגיע כפריים נשאר עם הפנים שלו
  assert.ok(Object.values(c.players).some((p) => p.age >= 30 && p.face.startsWith('prime')))
  assert.equal(portraitGroup({ position: 'CF', age: 31 }), 'vet')
})

test('פנים: מי שהצטרף למועדון שבו הפנים שלו תפוסות מוצג בשיקוף, קבוע', () => {
  const c = make()
  const mate = squadOf(c, c.clubId)[2]
  const other = Object.values(c.players).find((p) => p.clubId !== c.clubId && p.position === mate.position)
  const moved = { ...c, players: { ...c.players, [other.id]: { ...other, clubId: c.clubId, face: mate.face } } }
  const locked = lockFaces(moved, [other.id])
  assert.equal(locked.players[other.id].mirrored, true)
  assert.equal(locked.players[mate.id], c.players[mate.id])
  assert.deepEqual(portraitOf(locked, locked.players[other.id]), { name: mate.face, flip: true })
  assert.equal(lockFaces(locked), locked) // בלי מצטרפים חדשים שום דבר לא זז
})
