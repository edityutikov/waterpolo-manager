// המרה לגרסה 12: כל קבצי השמירה הישנים (v2 עד v11), שמירות v12 פגומות, והמסלול של הדפדפן
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { SEASON_END } from '../src/data/jobs.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { migrateCareer } from '../src/state/migrate.js'
import { listSaves, loadCareer, parseImport, saveCareer } from '../src/state/saves.js'
import { awaitingCoach } from '../src/world/boardDeals.js'
import { isSeasonOver } from '../src/world/calendar.js'
import { SAVE_VERSION } from '../src/world/generateWorld.js'
import { nextGame } from '../src/world/prep.js'
import { graduates } from '../src/world/youth.js'
import { make, playDay, valid } from './helpers.js'

const DIR = new URL('./fixtures/', import.meta.url)
const FILES = readdirSync(DIR).filter((f) => /^save-v\d+.*\.json\.gz$/.test(f)).sort()
const textOf = (file) => gunzipSync(readFileSync(new URL(file, DIR))).toString()
const rawOf = (file) => JSON.parse(textOf(file)).career
const memory = (entries = {}) => {
  const data = new Map(Object.entries(entries))
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) }
}
const KEY = 'waterpolo-manager:save:1'
const act = (career, action) => gameReducer({ slot: 1, career, stop: null }, action).career

// שבוע קדימה (קודם משחקי ההכנה שמחכים), ואם העונה נגמרה: עונה חדשה
function further(career) {
  let c = career
  for (let game = nextGame(c); game; game = nextGame(c)) c = act(c, { type: 'PLAY_PREP_GAME', gameId: game.id })
  if (!isSeasonOver(c)) return playDay(c)
  let next = act(c, { type: 'RELEASE_YOUTH', playerIds: graduates(c).map((p) => p.id) })
  if (next.clubId !== null && awaitingCoach(next)) next = act(next, { type: 'END_TENURE' })
  return act(next, { type: 'NEXT_SEASON', year: next.year })
}

test('יש קובץ לכל גרסה מ-2 עד 11', () => {
  const versions = new Set(FILES.map((f) => rawOf(f).version))
  assert.deepEqual([...versions].sort((a, b) => a - b), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  for (const name of ['manager', 'fired', 'fired-end']) assert.ok(FILES.includes(`save-v11-${name}.json.gz`), name)
})

for (const file of FILES) {
  test(`${file}: מומרת לגרסה 12, דטרמיניסטית וממשיכה לעבוד`, () => {
    const text = textOf(file)
    const old = JSON.parse(text).career
    const c = parseImport(text)
    const fired = Boolean(old.manager?.stints.at(-1).end)
    const mode = old.mode ?? 'owner'

    assert.equal(SAVE_VERSION, 12)
    assert.equal(c.version, 12)
    assert.ok(!('managerName' in c))
    assert.equal(c.manager.name, old.managerName ?? old.manager.name)
    assert.equal(c.mode, mode)
    assert.equal(c.clubId, fired ? null : old.clubId)
    // ההיסטוריה הישנה עם המועדון, ומי שפוטר באמצע העונה מקבל גם רשומה חלקית
    const kept = c.history.slice(0, old.history.length)
    assert.deepEqual(kept, old.history.map((h) => ({ ...h, clubId: old.clubId })))
    const added = c.history.slice(old.history.length)
    assert.deepEqual(added.map((h) => [h.clubId, h.partial, h.champions, h.year]), fired && !isSeasonOver(c) ? [[old.clubId, true, null, old.year]] : [])
    assert.ok(c.manager.stints.every((s) => s.since === null))
    assert.equal(c.manager.stints.at(-1).clubId, old.clubId)
    assert.deepEqual(Object.keys(c.archive), fired ? [old.clubId] : [])
    assert.deepEqual(Object.keys(c).sort(), Object.keys(make({ mode })).sort())
    if (mode === 'owner') assert.equal(c.jobs, null)
    else assert.equal(c.jobs.recap, false)

    if (fired) {
      assert.deepEqual([c.board, c.facilities, c.youth.u18, c.youth.u16, c.prep], [null, null, [], [], []])
      assert.deepEqual(c.finance, { opening: 0, ledger: [], transferBudget: 0, wageCap: 0 })
      assert.equal(c.manager.stints.at(-1).end.reason, old.manager.stints.at(-1).end.reason)
      if (isSeasonOver(c)) assert.ok(c.jobs.vacancies.length >= SEASON_END.min)
    }

    // אותה תוצאה בכל פעם, והמקור לא משתנה
    assert.deepEqual(parseImport(text), c)
    const source = structuredClone(old)
    migrateCareer(source)
    assert.deepEqual(source, old)
    assert.deepEqual(valid(c), c)

    const next = further(c)
    assert.ok(isSeasonOver(c) ? next.year === c.year + 1 : next.date > c.date, `${c.date} -> ${next.date}`)
    valid(next)
  })
}

for (const name of ['manager', 'fired', 'fired-end']) {
  test(`v11-${name} בדפדפן: תקציר המשבצת, טעינה ושמירה`, () => {
    const file = `save-v11-${name}.json.gz`
    const text = textOf(file)
    const old = JSON.parse(text).career
    const jobless = name !== 'manager'
    const storage = memory({ [KEY]: text })
    const summary = () => {
      const { managerName, club, jobless, mode, year, converts } = listSaves(storage)[0]
      return { managerName, club: club.id, jobless, mode, year, converts }
    }
    const expected = { managerName: old.manager.name, club: old.clubId, jobless, mode: 'manager', year: old.year }

    assert.deepEqual(summary(), { ...expected, converts: true })
    const c = loadCareer(1, storage)
    assert.deepEqual(c, parseImport(text))
    assert.equal(storage.getItem(KEY), text)
    saveCareer(1, c, storage)
    assert.deepEqual(summary(), { ...expected, converts: false })
    assert.deepEqual(loadCareer(1, storage), c)
  })
}

// ---------- שמירות v12 פגומות ----------

const rejected = (career, change) => {
  const c = structuredClone(career)
  change(c)
  assert.throws(() => parseImport(JSON.stringify({ career: c })), /שמירה תקינה/, `${change}`)
}

const employed = parseImport(textOf('save-v11-manager.json.gz'))
const jobless = parseImport(textOf('save-v11-fired.json.gz'))
const owner = parseImport(textOf('save-v11.json.gz'))

// משרה, הצעה ומו"מ תקינים, כדי לקלקל בכל פעם שדה אחד
function withMarket(c) {
  const [a, b] = Object.keys(c.clubs).filter((id) => id !== c.clubId && !c.archive[id])
  const since = c.date
  const until = '2099-01-01'
  return {
    ...c,
    jobs: {
      ...c.jobs,
      vacancies: [
        { clubId: a, reason: 'sacked', since, until, answer: null },
        { clubId: b, reason: 'contract', since, until, answer: { ok: true, text: 'כן' } },
      ],
      offers: [{ clubId: a, kind: 'rescue', since, until }],
      talk: { clubId: a, years: 2, goal: 1, bonus: 0, rounds: 0, interest: 60 },
      hired: { [a]: since },
      calls: [{ date: since, kind: 'rescue' }],
    },
  }
}

test('v12 פגומה: מועדון וקדנציה לא מתאימים', () => {
  valid(jobless)
  rejected(employed, (c) => (c.clubId = null))
  rejected(jobless, (c) => (c.clubId = 'hun-1'))
  rejected(jobless, (c) => (c.manager.stints.at(-1).end = null))
  rejected(employed, (c) => delete c.manager.stints[0].since)
  rejected(jobless, (c) => (c.manager.stints.at(-1).end.reason = 'x'))
  rejected(jobless, (c) => (c.manager.stints.at(-1).end.cost = 5))
  rejected(jobless, (c) => (c.board = structuredClone(employed.board)))
  rejected(jobless, (c) => (c.facilities = structuredClone(employed.facilities)))
  rejected(jobless, (c) => (c.finance.ledger = structuredClone(employed.finance.ledger)))
  rejected(jobless, (c) => (c.sponsors = structuredClone(employed.sponsors)))
})

test('v12 פגומה: jobs חסר אצל מאמן או קיים אצל בעלים', () => {
  rejected(employed, (c) => (c.jobs = null))
  rejected(jobless, (c) => (c.jobs = null))
  rejected(owner, (c) => (c.jobs = structuredClone(employed.jobs)))
})

test('v12 פגומה: משרות, הצעות ומו"מ', () => {
  const c = withMarket(jobless)
  valid(c)
  const own = withMarket(employed)
  valid(own)
  rejected(own, (x) => (x.jobs.vacancies[0].clubId = x.clubId))
  rejected(c, (x) => (x.jobs.vacancies[0].reason = 'x'))
  rejected(c, (x) => (x.jobs.vacancies[0].until = x.date))
  rejected(c, (x) => x.jobs.vacancies.push({ ...x.jobs.vacancies[0] }))
  rejected(c, (x) => (x.jobs.vacancies[1].answer = { ok: 1, text: 'כן' }))
  rejected(c, (x) => {
    x.jobs.offers[0].clubId = x.jobs.vacancies[0].clubId = 'zzz-1'
    x.jobs.talk = null
  })
  rejected(c, (x) => (x.jobs.offers[0].kind = 'x'))
  rejected(c, (x) => (x.jobs.offers[0].clubId = 'mne-1' === x.jobs.vacancies[0].clubId ? 'mne-2' : 'mne-1'))
  // מו"מ בלי הצעה ובלי תשובה חיובית
  rejected(c, (x) => (x.jobs.offers = []))
  rejected(c, (x) => (x.jobs.talk = { ...x.jobs.talk, clubId: x.jobs.vacancies[1].clubId }, x.jobs.vacancies[1].answer = { ok: false, text: 'לא' }))
  // NaN נשמר ב-JSON כ-null
  rejected(c, (x) => (x.jobs.talk.interest = NaN))
  rejected(c, (x) => (x.jobs.talk.years = NaN))
  rejected(c, (x) => (x.manager.reputation = NaN))
  rejected(c, (x) => (x.jobs.hired = { 'zzz-1': x.date }))
  rejected(c, (x) => (x.jobs.calls[0].kind = 'x'))
  rejected(c, (x) => (x.jobs.recap = 1))
})

test('v12 פגומה: היסטוריה וארכיון', () => {
  assert.ok(jobless.history.length && employed.history.length)
  rejected(employed, (c) => delete c.history[0].clubId)
  rejected(employed, (c) => (c.history[0].clubId = 'zzz-1'))
  rejected(employed, (c) => (c.history[0].partial = true))
  rejected(employed, (c) => delete c.archive)
  rejected(jobless, (c) => (c.archive['zzz-1'] = structuredClone(Object.values(c.archive)[0])))
  rejected(employed, (c) => (c.archive[c.clubId] = { records: structuredClone(c.records), legends: {} }))
  rejected(jobless, (c) => delete Object.values(c.archive)[0].records)
})

test('גרסה חדשה מהמוכר נדחית עם הודעה מתאימה', () => {
  assert.throws(() => parseImport(JSON.stringify({ career: { ...employed, version: 13 } })), /חדשה יותר/)
})
