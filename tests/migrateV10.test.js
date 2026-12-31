// המרת שתי שמירות אמיתיות מגרסה 10: מהקוד של 1.7.0 (בלי ספונסרים ומתקנים), ומהקוד שאחריו (עם חוזים חתומים ושני מתקנים בבנייה)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { migrateCareer } from '../src/state/migrate.js'
import { listSaves, loadCareer, parseImport, saveCareer } from '../src/state/saves.js'
import { totalsByType, weeklySponsor } from '../src/world/finance.js'
import { answerLoan, loanOfferBlock, loanOutBlock } from '../src/world/loans.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { graduates, releaseGraduates } from '../src/world/youth.js'
import { before11, make, mine, playDay, playSeason, valid } from './helpers.js'

const KEY = 'waterpolo-manager:save:1'
const text = Object.fromEntries(['v10', 'v10-economy'].map((k) => [k, gunzipSync(readFileSync(new URL(`./fixtures/save-${k}.json.gz`, import.meta.url))).toString()]))
const old = Object.fromEntries(Object.entries(text).map(([k, t]) => [k, JSON.parse(t).career]))
const now = Object.fromEntries(Object.entries(text).map(([k, t]) => [k, parseImport(t)]))
const memory = (entries = {}) => {
  const data = new Map(Object.entries(entries))
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) }
}

for (const k of Object.keys(old)) {
  test(`${k}: כל מה שהיה נשמר בדיוק, והשדות החדשים ריקים`, () => {
    const [a, b] = [old[k], before11(now[k])]
    assert.deepEqual([a.version, b.version, a.market.pending.length, a.market.listed.length], [10, 11, 1, 1])
    for (const key of Object.keys(a)) if (!['version', 'inbox', 'unread'].includes(key)) assert.deepEqual(b[key], a[key], key)
    assert.deepEqual(b.inbox, a.inbox.slice(0, b.inbox.length))
    assert.equal(now[k].unread, Math.min(40, a.unread + 1))
    assert.deepEqual(Object.keys(b).filter((key) => !(key in a)).sort(), k === 'v10' ? ['facilities', 'sponsors'] : [])
    assert.deepEqual(Object.keys(now[k]).sort(), Object.keys(make()).sort())
    assert.deepEqual(Object.keys(now[k].market).sort(), Object.keys(make().market).sort())
  })

  test(`${k}: דטרמיניסטית, לא נוגעת במקור, ואותה תוצאה מהדפדפן ומקובץ`, () => {
    const source = structuredClone(old[k])
    migrateCareer(source)
    assert.deepEqual(source, old[k])
    const storage = memory({ [KEY]: text[k] })
    assert.equal(listSaves(storage)[0].converts, true)
    assert.deepEqual(loadCareer(1, storage), now[k])
    assert.equal(storage.getItem(KEY), text[k])
    saveCareer(1, now[k], storage)
    assert.equal(listSaves(storage)[0].converts, false)
    assert.deepEqual(loadCareer(1, storage), now[k])
  })

  test(`${k}: ממשיכים לשחק עד העונה הבאה, והרכישה שסוכמה לפני ההמרה מתבצעת`, () => {
    const [deal] = now[k].market.pending
    let c = playSeason(now[k])
    assert.equal(c.players[deal.playerId].clubId, c.clubId)
    c = startNextSeason(releaseGraduates(c, graduates(c).map((p) => p.id)))
    assert.ok(Object.values(valid(c).players).every((p) => !p.loan || p.loan.since >= c.date))
    valid(playDay(c))
  })
}

test('בלי ספונסרים: חוזים בגובה החסות שהייתה. עם ספונסרים: אותם חוזים ואותה בנייה', () => {
  const plain = now.v10
  assert.equal(plain.sponsors.main.base + plain.sponsors.kit.base, weeklySponsor(plain.clubs[plain.clubId]))
  const { sponsors, facilities } = old['v10-economy']
  assert.ok(sponsors.main.company && sponsors.kit.company && sponsors.main.profile !== 'legacy')
  assert.ok(facilities.training.weeksLeft > 1 && facilities.academy.weeksLeft > 1)
  assert.deepEqual([now['v10-economy'].sponsors, now['v10-economy'].facilities], [sponsors, facilities])
  const next = playDay(now['v10-economy'])
  assert.equal(next.facilities.training.weeksLeft, facilities.training.weeksLeft - 1)
  assert.ok(totalsByType(next.finance.ledger).sponsor > totalsByType(now['v10-economy'].finance.ledger).sponsor)
})

test('קובץ v10 פגום נדחה עם הודעה ברורה', () => {
  for (const fn of [(c) => delete c.market, (c) => (c.players = null), (c) => (c.sponsors = null), (c) => (c.market.pending[0].from = 'x'), (c) => (c.version = '10')]) {
    const c = structuredClone(old['v10-economy'])
    fn(c)
    assert.throws(() => parseImport(JSON.stringify({ career: c })), /שמירה תקינה|בגרסה אחרת/, `${fn}`)
  }
})

test('שמירת v11 עם השאלה, מעקב או סקאוטינג פגומים נדחית', () => {
  // עולם עם השאלות אמיתיות של קבוצות מחשב, ומושאל אחד שלי
  let c = make()
  c = playDay(c)
  const kid = mine(c).find((p) => p.position !== 'GK' && !loanOutBlock(c, p))
  const host = Object.keys(c.clubs).find((clubId) => clubId !== c.clubId && !loanOfferBlock(c, { playerId: kid.id, clubId }))
  c = { ...c, market: { ...c.market, loanOffers: [{ id: 't', playerId: kid.id, clubId: host, share: 60, role: 'starter' }] } }
  c = answerLoan(c, 't', true)
  const other = Object.values(c.players).find((p) => !p.loan && p.clubId !== c.clubId && p.age < 29).id
  c = { ...c, shortlist: { [other]: [] }, scouting: { jobs: [{ playerId: other, weeksLeft: 1 }], reports: [] } }
  valid(c)
  const loanOf = (x) => x.players[kid.id].loan
  const broken = {
    'אם לא קיימת': (x) => (loanOf(x).from = 'nope'),
    'אם זהה לקולטת': (x) => (loanOf(x).from = host),
    'אחוז לא חוקי': (x) => (loanOf(x).share = 120),
    'עונה אחרונה בהשאלה': (x) => (x.players[kid.id].contract = 1),
    'מעמד לא קיים': (x) => (loanOf(x).role = 'star'),
    'קפטן מושאל': (x) => (x.captains[host] = kid.id),
    'מצב מעקב לא קיים': (x) => (x.shortlist[other] = ['nope']),
    'מעקב מעל 30': (x) => (x.shortlist = Object.fromEntries(Object.keys(x.players).slice(0, 31).map((id) => [id, []]))),
    'דוח כפול': (x) => (x.scouting.reports = [{ playerId: other, year: x.year }, { playerId: other, year: x.year }]),
    'יותר מ-60 דוחות': (x) => (x.scouting.reports = Object.keys(x.players).slice(0, 61).map((playerId) => ({ playerId, year: x.year }))),
    'בדיקה של 9 שבועות': (x) => (x.scouting.jobs[0].weeksLeft = 9),
    'חסר סקאוטינג': (x) => delete x.scouting,
    'חסר שדה בשוק': (x) => delete x.market.loanOffers,
  }
  for (const [name, fn] of Object.entries(broken)) {
    const x = structuredClone(c)
    fn(x)
    assert.throws(() => valid(x), /שמירה תקינה/, name)
  }
})
