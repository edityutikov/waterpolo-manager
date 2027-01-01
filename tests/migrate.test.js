// המרת קריירות אמיתיות מגרסאות 2 עד 6 לגרסה הנוכחית. הקבצים ב-fixtures נוצרו עם הקוד של הגרסאות עצמן, אחרי עונה ו-11 מועדים.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { MAX_LEFTIES } from '../src/data/physique.js'
import { attrsOf, overallOf } from '../src/data/positions.js'
import { NEW_DRILLS, noUnits } from '../src/data/training.js'
import { toDates } from '../src/state/calendarV7.js'
import { migrateCareer } from '../src/state/migrate.js'
import { SLOT_IDS, listSaves, loadCareer, parseImport, saveCareer } from '../src/state/saves.js'
import { addDays, bosmanDate } from '../src/world/calendar.js'
import { seasonBudgets, wageBill } from '../src/world/finance.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { foreignCount, isForeign, squadOf } from '../src/world/squads.js'
import { offerBlock, sellBlock } from '../src/world/transfers.js'
import { promoteBlock, promoteYouth } from '../src/world/youth.js'
import { before11, mine, oldSeason, playDay, playSeason, valid } from './helpers.js'

const read = (v) => gunzipSync(readFileSync(new URL(`./fixtures/save-${v}.json.gz`, import.meta.url))).toString()
const text = { v2: read('v2'), v3: read('v3'), v4: read('v4'), v5: read('v5'), v6: read('v6') }
const old = Object.fromEntries(Object.entries(text).map(([v, t]) => [v, JSON.parse(t).career]))
// השמירה הישנה אחרי המרת התאריכים והסכומים השבועיים בלבד: מולה בודקים שכל השאר לא השתנה
const dated = Object.fromEntries(Object.entries(old).map(([v, c]) => [v, toDates(c)]))
const now = Object.fromEntries(Object.entries(text).map(([v, t]) => [v, parseImport(t)]))
const KEY = 'waterpolo-manager:save:1'
const memory = (entries = {}) => {
  const data = new Map(Object.entries(entries))
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) }
}
// כל מספר בשמירה סופי. NaN הופך ב-JSON ל-null, ולכן נבדק לפני כן.
function finite(value, path = '') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), path)
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) finite(v, `${path}.${k}`)
}

// v9: לכל שחקן נוספו ניסיון, מנהיגות ופנים, ולקריירה קפטנים. v10: ציון עונתי, אגדות ושיאים. בודקים שהם שם, ומחזירים את השמירה בלעדיהם כדי להשוות את כל השאר.
function plain({ experience, leadership, face, mirrored, ...p }) {
  assert.ok(experience >= 1 && leadership >= 1 && face && mirrored !== false, p.id)
  return { ...p, season: oldSeason(p.season) }
}
const plainAll = (map) => Object.fromEntries(Object.entries(map).map(([id, p]) => [id, plain(p)]))
function before9(c) {
  assert.equal(c.version, 12)
  const { captains, captainOpen, legends, records, sponsors, facilities, ...rest } = before11(c)
  assert.ok(legends && records && sponsors.main && sponsors.kit && facilities.training && facilities.academy)
  assert.ok(captainOpen && Object.entries(captains).every(([id, x]) => c.players[x].clubId === id))
  return { ...rest, players: plainAll(c.players), freeAgents: plainAll(c.freeAgents), youth: { ...c.youth, u18: c.youth.u18.map(plain), u16: c.youth.u16.map(plain) } }
}

// v7: לכל שחקן נוסף חוזה, ולשוק נוספו מו"מ על חוזים ופניות. כל השאר נשאר כמו שהיה.
const noContract = ({ contract, ...p }) => (assert.ok(contract >= 1 && contract <= 4), p)
const oldMarket = ({ contracts, approaches, approachFrom, ...market }) => {
  assert.ok(!Object.keys(contracts).length && !approaches.length && approachFrom >= '2027-12-25')
  return market
}
// הודעות ההמרה נכנסות מעל ההודעות שכבר היו
const keptInbox = (a, b) => assert.deepEqual(b.inbox.slice(b.unread), a.inbox.slice(0, b.inbox.length - b.unread))

// v6: הטקטיקה הקודמת נשארת כטקטיקה יחידה, וכל היחידות עוברות למיקוד הקודם
const sameTactics = ({ tactics: a }, { tactics: b }) => assert.deepEqual(b, { attack: [a.attack], defense: [a.defense], intensity: a.intensity, side: 'right', spot: 'CB', manUp: '4-2', manDown: 'zone' })
const sameTraining = ({ training: { focus, ...a } }, { training: b }) => assert.deepEqual(b, { ...a, units: { ...noUnits(), [focus]: a.sessions * 2 }, zonal: 50, ...NEW_DRILLS })

for (const v of ['v2', 'v3']) {
  test(`${v}: ממשיכים מאותה נקודה, בלי לאבד דבר`, () => {
    const [a, b] = [dated[v], before9(now[v])]
    for (const key of ['seed', 'managerName', 'clubId', 'year', 'date', 'calendar', 'clubs', 'fixtures', 'seeds', 'history']) assert.deepEqual(b[key], a[key], key)
    sameTactics(a, b)
    assert.deepEqual(b.finance.ledger, a.finance.ledger)
    for (const key of ['listed', 'offers', 'talks']) assert.deepEqual(b.market[key], a.market[key])
    assert.deepEqual(b.inbox.slice(-a.inbox.length), a.inbox.slice(0, b.inbox.length))
    assert.deepEqual(b.lineup.starters, a.lineup.starters)
    for (const id of a.lineup.bench) assert.ok(b.lineup.bench.includes(id))
    assert.equal(b.lineup.bench.length, 8)
    // כל שחקן נשאר, עם אותם נתונים חוץ מתכונות, גוף ופציעה
    for (const p of [...Object.values(a.players), ...a.youth.candidates]) {
      const kid = b.youth.u18.find((x) => x.id === p.id)
      const { attrs, hand, height, weight, injury, sharpness, contract, ...rest } = b.players[p.id] ?? kid
      assert.ok(kid ? contract === 0 : contract >= 1 && contract <= 4)
      const { attrs: before, ...same } = p
      if (kid) {
        assert.deepEqual(rest.marks, [])
        delete rest.marks
        // מספר פנוי בשכבה, וסטטיסטיקה מהמחזורים שהושלמו בליגת הנוער
        for (const key of ['number', 'season', 'ratings']) {
          delete rest[key]
          delete same[key]
        }
      }
      assert.deepEqual(rest, same)
      assert.equal(overallOf(attrs, p.position), p.overall)
      assert.deepEqual(Object.keys(attrs), attrsOf(p.position))
      assert.ok(before && hand && height && weight && injury === null)
      assert.ok(kid ? sharpness === 57 : [62, 70, 82].includes(sharpness))
    }
    finite(b)
  })

  test(`${v}: ההמרה דטרמיניסטית, לא משנה את המקור, והתכונות נשענות על הישנות`, () => {
    assert.deepEqual(parseImport(text[v]), now[v])
    const source = structuredClone(old[v])
    migrateCareer(source)
    assert.deepEqual(source, old[v])
    // מי שהיה חזק בתכונה ביחס לרמה שלו נשאר חזק בתכונה המקבילה
    const field = Object.values(old[v].players).filter((p) => p.position !== 'GK')
    const mean = (list) => list.reduce((sum, x) => sum + x, 0) / list.length
    const correlation = (from, to) => {
      const a = field.map((p) => p.attrs[from] - p.overall)
      const b = field.map((p) => now[v].players[p.id].attrs[to] - p.overall)
      const [ma, mb] = [mean(a), mean(b)]
      const spread = (list, m) => Math.sqrt(mean(list.map((x) => (x - m) ** 2)))
      return mean(a.map((x, i) => (x - ma) * (b[i] - mb))) / (spread(a, ma) * spread(b, mb))
    }
    for (const [from, to] of [['swim', 'speed'], ['shoot', 'power'], ['shoot', 'technique'], ['pass', 'passing'], ['def', 'marking'], ['str', 'strength']]) assert.ok(correlation(from, to) > 0.7, to)
  })

  test(`${v}: שמאליים, אימונים ותקציבים`, () => {
    const c = now[v]
    const players = Object.values(c.players)
    const share = players.filter((p) => p.hand === 'left').length / players.length
    assert.ok(share > 0.1 && share < 0.16, `${share}`)
    for (const id of Object.keys(c.clubs)) assert.ok(squadOf(c, id).filter((p) => p.hand === 'left').length <= MAX_LEFTIES)
    assert.equal(c.training.sessions, 6)
    assert.equal(c.training.mandown, 50)
    assert.deepEqual(c.training.units, { ...noUnits(), [v === 'v2' ? 'swimming' : 'shooting']: 12 })
    assert.equal(c.training.powerplay, old[v].training.powerplay)
    const { transferBudget, wageCap } = v === 'v2' ? seasonBudgets(c.clubs[c.clubId].budget, wageBill(mine(c))) : dated.v3.finance
    assert.deepEqual([c.finance.transferBudget, c.finance.wageCap], [transferBudget, wageCap])
    assert.deepEqual(c.market.pending, v === 'v2' ? [] : dated.v3.market.pending)
  })

  test(`${v}: משחקים עד סוף העונה, עוברים לעונה הבאה וממשיכים, והשמירה תקינה בכל מועד`, () => {
    let c = now[v]
    for (let i = 0; i < 3; i++) {
      c = playDay(c)
      valid(c)
      finite(c)
    }
    c = playSeason(c)
    valid(c)
    assert.equal(c.history.length, old[v].history.length + 1)
    c = startNextSeason(c)
    finite(c)
    valid(c)
    for (let i = 0; i < 4; i++) c = playDay(c)
    finite(c)
    valid(c)
  })
}

test('v2: כל סגל מושלם ל-17 במקומיים ברמת המועדון, עם שני שוערים וכובעים שונים', () => {
  const a = old.v2
  const c = now.v2
  let gap = 0
  for (const club of Object.values(c.clubs)) {
    const squad = squadOf(c, club.id)
    const added = squad.filter((p) => !a.players[p.id])
    assert.equal(squad.length, Math.max(17, squadOf(a, club.id).length))
    assert.equal(added.length, squad.length - squadOf(a, club.id).length)
    assert.ok(added.every((p) => !isForeign(p, club)))
    assert.ok(squad.filter((p) => p.position === 'GK').length >= 2)
    assert.equal(new Set(squad.map((p) => p.number)).size, squad.length)
    const mean = (list) => list.reduce((s, p) => s + p.overall, 0) / list.length
    gap += (mean(added) - mean(squadOf(a, club.id))) / 64
  }
  assert.ok(gap > -8 && gap < 0, `${gap}`) // מחליפים: מעט מתחת לממוצע הסגל
  assert.ok(c.nextId > a.nextId)
  assert.match(c.inbox.map((m) => m.text).join(), /הצטרפו אליך/)
})

test('v3: סגל לא מושלם, גם כשיש בו 15 שחקנים', () => {
  const a = structuredClone(old.v3)
  const keep = new Set([...Object.values(a.lineup.starters), ...a.lineup.bench])
  for (const p of squadOf(a, a.clubId)) if (!keep.has(p.id)) delete a.players[p.id]
  a.market = { ...a.market, listed: [], pending: [], offers: [], talks: {} }
  const c = parseImport(JSON.stringify({ career: a }))
  assert.equal(mine(c).length, 15)
  assert.equal(Object.keys(c.players).length, Object.keys(a.players).length)
})

test('הגנת קיים: זרים מעל המכסה נשארים, ואי אפשר להוסיף זר עד שיורדים מתחתיה', () => {
  const c = now.v2
  const club = c.clubs[c.clubId]
  assert.equal(foreignCount(mine(c), club), 4) // המכסה בישראל היא 2
  assert.match(c.inbox.map((m) => m.text).join(), /4 זרים והמכסה היא 2/)
  const rich = { ...c, clubs: { ...c.clubs, [club.id]: { ...club, budget: 5e6 } }, finance: { ...c.finance, transferBudget: 5e6, wageCap: 1e6 } }
  const others = Object.values(c.players).filter((p) => p.clubId !== club.id && p.overall < 60)
  assert.match(offerBlock(rich, others.find((p) => p.nationality !== 'isr')), /מכסת הזרים מלאה \(4\/2/)
  assert.equal(offerBlock(rich, others.find((p) => p.nationality === 'isr')), null)
  const abroad = mine(c).find((p) => isForeign(p, club) && p.position !== 'GK')
  assert.equal(sellBlock(c, abroad), null) // למכור זר תמיד אפשר
  // זר שהגיע בנוער של v2
  const young = c.youth.u18.find((p) => isForeign(p, club))
  assert.equal(promoteBlock(c), null)
  assert.match(promoteBlock(c, young), /מכסת הזרים/)
  assert.equal(promoteYouth(c, young.id), c)
  const local = c.youth.u18.find((p) => !isForeign(p, club))
  assert.ok(promoteYouth(c, local.id).players[local.id])
})

test('v4: ימי פציעה, מועמדי הנוער ב-עד 18, צוות לפי יוקרה וליגת נוער עד המחזור הנוכחי', () => {
  const [a, b] = [dated.v4, before9(now.v4)]
  for (const key of ['seed', 'managerName', 'clubId', 'year', 'date', 'calendar', 'clubs', 'fixtures', 'seeds', 'history', 'lineup', 'finance']) assert.deepEqual(b[key], a[key], key)
  assert.deepEqual(oldMarket(b.market), a.market)
  sameTactics(a, b)
  sameTraining(a, b)
  const types = { shoulder: 'shoulder', finger: 'sprain', strain: 'groin' }
  assert.ok(Object.values(a.players).filter((p) => p.injury).length > 10)
  for (const p of Object.values(a.players)) {
    const { sharpness, ...rest } = noContract(b.players[p.id])
    assert.deepEqual(rest, { ...p, injury: p.injury && { type: types[p.injury.type], days: p.injury.weeks * 7 } })
    assert.equal(sharpness === 45, Boolean(p.injury))
  }
  for (const p of a.youth.candidates) {
    const kid = b.youth.u18.find((x) => x.id === p.id)
    assert.deepEqual([kid.name, kid.overall, kid.potential, kid.attrs, kid.height], [p.name, p.overall, p.potential, p.attrs, p.height])
  }
  assert.equal(b.youth.candidates, undefined)
  const rounds = a.fixtures.filter((f) => f.comp === 'league' && f.date < a.date && (f.home === a.clubId || f.away === a.clubId)).length
  for (const layer of ['u18', 'u16']) {
    assert.ok(b.youth[layer].length >= 15 && b.youth[layer].length <= 22)
    assert.equal(b.youth.tables[layer][a.clubId].played, rounds)
  }
  assert.deepEqual(Object.keys(b.staff).sort(), Object.keys(a.clubs).sort())
  assert.ok(b.staffMarket.length >= 14)
  assert.match(b.inbox.map((m) => m.text).join(), /מחלקת נוער מלאה/)
  finite(b)
  assert.deepEqual(parseImport(text.v4), now.v4)
  const source = structuredClone(old[`v${a.version}`])
  migrateCareer(source)
  assert.deepEqual(source, old[`v${a.version}`])
})

test('v5: כל השאר נשמר בדיוק, וכושר המשחק נקבע לפי המקום בסגל', () => {
  const [a, b] = [dated.v5, before9(now.v5)]
  assert.deepEqual(a.tactics, { attack: 'counter', defense: 'zone', intensity: 'aggressive' })
  sameTactics(a, b)
  sameTraining(a, b)
  assert.equal(b.training.units.powerplay, 14)
  const { players, youth, inbox } = b
  const changed = ['version', 'players', 'tactics', 'training', 'youth', 'inbox', 'market']
  assert.ok(b.unread === 6 || b.unread === 7) // רק הודעות המעבר חדשות
  assert.deepEqual(oldMarket(b.market), a.market)
  for (const key of Object.keys(a)) if (!changed.includes(key)) assert.deepEqual(b[key], a[key], key)
  assert.deepEqual(Object.keys(b).sort(), [...Object.keys(a), 'unread', 'freeAgents', 'prep'].sort())
  keptInbox(a, b)
  assert.match(inbox[b.unread - 1].text, /14 היחידות/)

  const starters = new Set(Object.values(a.lineup.starters))
  for (const p of Object.values(a.players)) {
    assert.deepEqual(noContract(players[p.id]), { ...p, sharpness: players[p.id].sharpness })
    if (p.clubId !== a.clubId) assert.ok([45, 62, 70, 82].includes(players[p.id].sharpness))
    else assert.equal(players[p.id].sharpness, p.injury ? 45 : starters.has(p.id) ? 82 : a.lineup.bench.includes(p.id) ? 70 : 62)
  }
  for (const id of Object.keys(a.clubs)) assert.equal(squadOf(b, id).filter((p) => p.sharpness === 82).length, 7)
  for (const layer of ['u18', 'u16']) assert.deepEqual(youth[layer], a.youth[layer].map((p) => ({ ...p, sharpness: 57, contract: 0 })))
  assert.deepEqual({ ...youth, u18: 0, u16: 0 }, { ...a.youth, u18: 0, u16: 0 })
  finite(b)
  assert.deepEqual(parseImport(text.v5), now.v5)
  const source = structuredClone(old[`v${a.version}`])
  migrateCareer(source)
  assert.deepEqual(source, old[`v${a.version}`])
})

test('v5: בפתיחת עונה כולם מתחילים מאותו כושר משחק', () => {
  const a = structuredClone(old.v5)
  a.day = 0
  assert.ok(Object.values(migrateCareer(a).players).every((p) => p.sharpness === 57))
})

test('v6: הכול נשמר, ונוספים חוזים לפי גיל, מאגר חופשיים ושלושה מדי תרגול', () => {
  const [a, b] = [dated.v6, before9(now.v6)]
  assert.equal(a.version, 6)
  const changed = ['version', 'tactics', 'players', 'training', 'youth', 'inbox', 'market']
  assert.deepEqual(b.tactics, { ...a.tactics, manUp: '4-2', manDown: 'zone' })
  for (const key of Object.keys(a)) if (!changed.includes(key)) assert.deepEqual(b[key], a[key], key)
  assert.deepEqual(Object.keys(b).sort(), [...Object.keys(a), 'unread', 'freeAgents', 'prep'].sort())
  assert.deepEqual(b.training, { ...a.training, ...NEW_DRILLS })
  assert.equal(Object.keys(b.freeAgents).length, 24)
  assert.ok(a.market.pending.length > 0)
  assert.deepEqual(oldMarket(b.market), a.market)
  keptInbox(a, b)
  for (const p of Object.values(a.players)) assert.deepEqual(noContract(b.players[p.id]), p)
  for (const layer of ['u18', 'u16']) assert.deepEqual(b.youth[layer], a.youth[layer].map((p) => ({ ...p, contract: 0 })))
  const share = (from, to) => {
    const list = Object.values(b.players).filter((p) => p.age >= from && p.age <= to)
    return list.filter((p) => p.contract === 1).length / list.length
  }
  assert.ok(share(14, 50) >= 0.18 && share(14, 50) <= 0.27, `${share(14, 50)}`)
  assert.ok(share(14, 23) < share(24, 30) && share(24, 30) < share(31, 50))
  assert.ok(Object.values(b.players).every((p) => p.age < 31 || p.contract <= 2))
  finite(b)
  assert.deepEqual(parseImport(text.v6), now.v6)
  const source = structuredClone(old[`v${a.version}`])
  migrateCareer(source)
  assert.deepEqual(source, old[`v${a.version}`])
})

test('v6 מזמן הפיתוח: שחקן בלי שכר נשאר בלי חוזה, חתום בנוער מקבל חוזה, ומדי התרגול לא נדרסים', () => {
  const a = structuredClone(old.v6)
  const senior = squadOf(a, a.clubId)[0]
  Object.assign(a.players[senior.id], { age: 17, salary: 0 })
  Object.assign(a.youth.u18[0], { signed: true, salary: 640 })
  Object.assign(a, { unread: 3, training: { ...a.training, attack: 71, defense: 64, center: 58 } })
  const b = parseImport(JSON.stringify({ career: a }))
  assert.equal(b.players[senior.id].contract, 0)
  assert.deepEqual([b.youth.u18[0].contract, b.youth.u18[0].salary, 'signed' in b.youth.u18[0]], [2, 300, false])
  assert.deepEqual([b.training.attack, b.training.defense, b.training.center], [71, 64, 58])
  assert.ok(b.unread >= 4)
})

test('v6 אחרי פתיחת בוסמן: שלושה שבועות חסד לפני שקבוצות פונות לשחקנים', () => {
  const c = now.v6
  assert.equal(c.market.approachFrom, bosmanDate(c.calendar))
  const late = migrateCareer({ ...structuredClone(old.v6), day: 19 })
  assert.equal(late.market.approachFrom, addDays(late.date, 21))
})

for (const v of ['v2', 'v3', 'v4', 'v5', 'v6']) {
  test(`${v}: שלוש עונות אחרי ההמרה, בלי קריסה או NaN`, () => {
    let c = now[v]
    for (let y = 0; y < 3; y++) {
      c = playSeason(c, (x) => finite(x))
      valid(c)
      c = startNextSeason(c)
      finite(c)
      valid(c)
    }
    assert.equal(c.year, old[v].year + 3)
  })
}

test('הדפדפן: השמירה הישנה מוצגת, נפתחת, ומוחלפת רק בשמירה הבאה', () => {
  for (const v of ['v2', 'v3', 'v4', 'v5', 'v6']) {
    const store = memory({ [KEY]: text[v] })
    const [card] = listSaves(store)
    assert.equal(card.converts, true)
    assert.equal(card.club.id, old[v].clubId)
    assert.deepEqual([card.year, card.over], [old[v].year, false])
    const career = loadCareer(1, store)
    assert.equal(store.getItem(KEY), text[v]) // הצגה ופתיחה לא כתבו דבר
    saveCareer(1, career, store)
    assert.equal(listSaves(store)[0].converts, false)
    assert.deepEqual(loadCareer(1, store), career)
  }
})

test('קובץ ישן פגום: נדחה בהודעה ברורה, מסומן כפגום, והמקור לא משתנה', () => {
  const user = (c) => c.players[c.lineup.starters.CF]
  const damage = [
    (c) => delete c.players,
    (c) => (c.players = {}),
    (c) => delete c.youth,
    (c) => delete c.training,
    (c) => delete c.clubs['hun-1'],
    (c) => (c.nextId = 'x'),
    (c) => delete user(c).attrs,
    (c) => delete user(c).attrs.shoot,
    (c) => (user(c).attrs.shoot = '80'),
    (c) => (user(c).nationality = 'constructor'),
    (c) => (user(c).position = 'XX'),
    (c) => (user(c).overall = null),
    (c) => (user(c).clubId = 'nowhere'),
    (c) => c.fixtures.pop(),
    (c) => (c.day = 40),
    (c) => (c.training.focus = 'x'),
    (c) => (c.clubs[c.clubId].budget = null),
  ]
  for (const v of ['v2', 'v3']) {
    for (const fn of damage) {
      const c = structuredClone(old[v])
      fn(c)
      const raw = JSON.stringify({ savedAt: 1, career: c })
      const store = memory({ [KEY]: raw })
      assert.throws(() => parseImport(raw), /אינו שמירה תקינה/, `${v} ${fn}`)
      assert.equal(listSaves(store)[0].broken, true)
      assert.throws(() => loadCareer(1, store))
      assert.equal(store.getItem(KEY), raw)
    }
  }
  // נזקים שמיוחדים לגרסה 4
  for (const fn of [
    (c) => delete c.youth,
    (c) => delete c.youth.candidates,
    (c) => (c.youth.candidates = Array(5).fill(c.youth.candidates[0])),
    (c) => (user(c).injury = { type: 'finger', weeks: 9 }),
    (c) => (user(c).injury = { type: 'x', weeks: 1 }),
    (c) => (user(c).injury = { type: 'finger', days: 7 }),
    (c) => delete user(c).attrs,
    (c) => delete c.clubs['hun-1'],
    (c) => (c.day = 40),
  ]) {
    const c = structuredClone(old.v4)
    fn(c)
    assert.throws(() => parseImport(JSON.stringify({ career: c })), /אינו שמירה תקינה/, `v4 ${fn}`)
  }
  // ולגרסה 5
  for (const fn of [
    (c) => (c.training.focus = 'zonal'), // נושא שלא היה קיים אז
    (c) => (c.training.focus = 'x'),
    (c) => (c.training.sessions = 11),
    (c) => (c.tactics.attack = 'patient2'),
    (c) => (c.tactics.defense = ['zone', 'press']),
    (c) => delete c.tactics,
    (c) => delete c.youth.u16,
    (c) => delete c.staff,
    (c) => delete c.lineup,
    (c) => delete user(c).stamina,
  ]) {
    const c = structuredClone(old.v5)
    fn(c)
    assert.throws(() => parseImport(JSON.stringify({ career: c })), /אינו שמירה תקינה/, `v5 ${fn}`)
  }
  // הרכב חסר או שבור נבנה מחדש מהסגל
  const noLineup = { ...old.v2, lineup: undefined }
  assert.equal(parseImport(JSON.stringify({ career: noLineup })).lineup.bench.length, 8)
  const short = structuredClone(old.v2)
  for (const p of squadOf(short, 'hun-2').slice(0, 5)) delete short.players[p.id]
  assert.throws(() => parseImport(JSON.stringify({ career: short })), /אינו שמירה תקינה/)
  assert.equal(SLOT_IDS.length, 3)
})
