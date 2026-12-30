import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { test } from 'node:test'
import { capInk, ringOf } from '../src/art/avatar.js'
import { BOYS, PORTRAIT_COUNTS, PORTRAIT_NAMES, assignPortraits, portraitGroup, portraitOf } from '../src/art/portraits.js'
import { youthPlayers } from '../src/world/youth.js'
import { make } from './helpers.js'

const DIR = new URL('../public/portraits/', import.meta.url)
const indexOf = (name) => Number(name.split('_')[1])
const many = (n, extra) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, position: 'CF', age: 25, clubId: 'isr-1', ...extra }))
const own = (career) => [...Object.values(career.players).filter((p) => p.clubId === career.clubId), ...youthPlayers(career)]

test('פורטרטים: בדיוק 224 קובצי WebP מרובעים, במשקל כולל של עד 1.5MB', () => {
  const files = readdirSync(DIR)
  assert.equal(PORTRAIT_NAMES.length, 224)
  assert.deepEqual([...files].sort(), PORTRAIT_NAMES.map((n) => `${n}.webp`).sort())
  for (const f of files) {
    const b = readFileSync(new URL(f, DIR))
    assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 16), 'RIFFWEBPVP8 ', f)
    assert.deepEqual([b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff], [192, 192], f)
  }
  assert.ok(files.reduce((s, f) => s + statSync(new URL(f, DIR)).size, 0) <= 1.5 * 1024 * 1024)
})

test('פורטרטים: המאגר לפי תפקיד וגיל, כולל הגבולות', () => {
  const group = (age, position = 'LW') => portraitGroup({ age, position })
  assert.deepEqual([14, 20, 21, 29, 30, 39].map((a) => group(a)), ['young', 'young', 'prime', 'prime', 'vet', 'vet'])
  assert.deepEqual([15, 25, 26, 38].map((a) => group(a, 'GK')), ['gk', 'gk', 'gk', 'gk'])
  const career = make()
  for (const p of [...Object.values(career.players), ...youthPlayers(career), ...Object.values(career.freeAgents)]) {
    const { name } = portraitOf(career, p)
    assert.ok(PORTRAIT_NAMES.includes(name), name)
    assert.equal(name.split('_')[0], portraitGroup(p))
  }
})

test('פורטרטים: שוערים מקבלים את החצי שלהם, בוגרים בלי פני נער, וגולשים רק כשנגמר', () => {
  const half = (age, n) => [...assignPortraits(many(n, { position: 'GK', age })).values()].filter((x) => indexOf(x) < 16).length
  const names = [...assignPortraits(many(8, { position: 'GK', age: 24 })).values()].map(indexOf)
  assert.ok(names.every((i) => i < 16 && !BOYS.gk.includes(i)))
  assert.equal(half(18, 16), 16)
  assert.equal(half(26, 16), 0)
  assert.equal(half(18, 20), 16)
  assert.equal(new Set(assignPortraits(many(32, { position: 'GK', age: 30 })).values()).size, 32)
})

test('פורטרטים: עד גיל 16 פנים צעירות, ומי שכבר קיבל כאלה שומר עליהן בגיל 17', () => {
  for (const [group, list] of Object.entries(BOYS)) {
    assert.equal(new Set(list).size, list.length)
    assert.ok(list.every((i) => i >= 0 && i < PORTRAIT_COUNTS[group]))
  }
  for (const [position, group] of [['CF', 'young'], ['GK', 'gk']]) {
    const names = [...assignPortraits(many(BOYS[group].length, { position, age: 16 })).values()]
    assert.deepEqual(names.map(indexOf).sort((a, b) => a - b), BOYS[group])
  }
  const alone = (id, age) => assignPortraits([{ id, age, position: 'CF' }]).get(id)
  const kept = many(200).filter(({ id }) => alone(id, 16) === alone(id, 17)).length
  assert.ok(kept > 80, `${kept}`)
  for (const { id } of many(200)) if (BOYS.young.includes(indexOf(alone(id, 17)))) assert.equal(alone(id, 16), alone(id, 17))
})

test('פורטרטים: אין כפילויות באף מועדון, גם יחד עם הנוער', () => {
  for (const seed of [1, 42, 777]) {
    const career = make({ seed })
    const mine = own(career).map((p) => portraitOf(career, p))
    assert.equal(new Set(mine.map((x) => x.name)).size, mine.length)
    assert.ok(mine.every((x) => !x.flip))
    for (const clubId of Object.keys(career.clubs)) {
      const names = Object.values(career.players).filter((p) => p.clubId === clubId).map((p) => portraitOf(career, p).name)
      assert.equal(new Set(names).size, names.length, clubId)
    }
  }
  // המקרה הקיצוני: סגל מלא של צעירים ושתי שכבות נוער מלאות
  const full = [...many(40, { age: 16 }), ...many(18, { age: 20 }).map((p) => ({ ...p, id: `s${p.id}` }))]
  assert.equal(new Set(assignPortraits(full).values()).size, 58)
})

test('פורטרטים: השיוך קבוע, לא תלוי בסדר הרשימה, ולא משנה את השמירה', () => {
  const career = make()
  const before = JSON.stringify(career)
  const first = own(career).map((p) => portraitOf(career, p).name)
  const copy = JSON.parse(before)
  assert.deepEqual(own(copy).map((p) => portraitOf(copy, p).name), first)
  assert.deepEqual([...assignPortraits(own(career).reverse())].sort(), [...assignPortraits(own(career))].sort())
  assert.equal(JSON.stringify(career), before)
})

test('פורטרטים: שיקוף רק לשחקן מחוץ למועדון שלי עם פורטרט שכבר אצלי', () => {
  const career = make()
  const mine = new Set(own(career).map((p) => portraitOf(career, p).name))
  const others = [...Object.values(career.players).filter((p) => p.clubId !== career.clubId), ...Object.values(career.freeAgents)].map((p) => portraitOf(career, p))
  assert.ok(others.some((x) => x.flip) && others.some((x) => !x.flip))
  for (const x of others) assert.equal(x.flip, mine.has(x.name))
})

test('הטבעת והמספר: נבחר לפני פציעה, פציעה לפני צד, ומספר בהיר רק על כובע אדום', () => {
  const field = { position: 'CF', injury: null }
  const keeper = { position: 'GK', injury: null }
  const hurt = (days) => ({ ...keeper, injury: { type: 'shoulder', days } })
  assert.equal(ringOf({ player: field }), 'normal')
  assert.equal(ringOf({ player: keeper }), 'keeper')
  assert.equal(ringOf({ player: field, side: 'home' }), 'normal')
  assert.equal(ringOf({ player: keeper, side: 'away' }), 'away')
  assert.equal(ringOf({ player: hurt(10) }), 'out')
  assert.equal(ringOf({ player: hurt(2), side: 'away' }), 'doubt')
  assert.equal(ringOf({ player: field, out: true, side: 'away' }), 'out')
  assert.equal(ringOf({ player: hurt(10), selected: true }), 'selected')
  assert.equal(capInk('GK'), '#ffffff')
  assert.notEqual(capInk('CF'), '#ffffff')
})
