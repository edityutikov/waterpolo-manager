// מספר הגרסה, "מה חדש" והמסך הדולק
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { CHANGELOG } from '../src/data/changelog.js'
import { keepAwake } from '../src/ui/wakeLock.js'

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')

test('הגרסה מנוהלת ב-package.json, ושני יומני השינויים תואמים לה', () => {
  const { version } = JSON.parse(read('package.json'))
  const lock = JSON.parse(read('package-lock.json'))
  assert.match(version, /^\d+\.\d+\.\d+$/)
  assert.deepEqual([lock.version, lock.packages[''].version], [version, version])
  const file = [...read('CHANGELOG.md').matchAll(/^## (\S+)/gm)].map((m) => m[1])
  assert.deepEqual(CHANGELOG.map((x) => x.version), file)
  assert.equal(CHANGELOG[0].version, version)
  assert.ok(file.includes('1.0.0'))
  for (const { title, items } of CHANGELOG) assert.ok(title && items.length >= 1 && items.every((t) => t.length > 5 && t.length <= 100))
})

// דפדפן מדומה: סופר נעילות פעילות
function browser({ fail = false } = {}) {
  const target = () => {
    const on = new Map()
    return { on, addEventListener: (k, f) => on.set(k, f), removeEventListener: (k) => on.delete(k), fire: (k) => on.get(k)?.() }
  }
  const b = { active: 0, asked: 0, fail, doc: { ...target(), visibilityState: 'visible' }, win: target() }
  b.nav = {
    wakeLock: {
      async request(type) {
        assert.equal(type, 'screen')
        b.asked++
        if (b.fail) throw new Error('NotAllowedError')
        b.active++
        const lock = { released: false, async release() { if (!lock.released) b.active--; lock.released = true } }
        b.lock = lock
        return lock
      },
    },
  }
  b.show = (state) => {
    b.doc.visibilityState = state
    b.doc.fire('visibilitychange')
  }
  return b
}
const settle = () => new Promise((r) => setTimeout(r, 0))

test('המסך נשאר דולק בחזית, משתחרר בהסתרה, וחוזר בכניסה מחדש', async () => {
  const b = browser()
  const stop = keepAwake(b.nav, b.doc, b.win)
  await settle()
  assert.equal(b.active, 1)
  b.win.fire('pointerup')
  await settle()
  assert.equal(b.asked, 1) // נגיעות לא מבקשות נעילה נוספת
  b.show('hidden')
  await settle()
  assert.equal(b.active, 0)
  b.win.fire('pointerup')
  await settle()
  assert.equal(b.active, 0)
  b.show('visible')
  await settle()
  assert.equal(b.active, 1)
  b.show('hidden') // הסתרה באמצע הבקשה
  b.show('visible')
  b.show('hidden')
  await settle()
  assert.equal(b.active, 0)
  b.show('visible')
  await settle()
  stop()
  await settle()
  assert.equal(b.active, 0)
  assert.equal(b.doc.on.size + b.win.on.size, 0)
})

test('המערכת שחררה את הנעילה, או סירבה בהתחלה: המגע הבא מבקש שוב', async () => {
  const b = browser({ fail: true })
  keepAwake(b.nav, b.doc, b.win)
  await settle()
  assert.equal(b.active, 0)
  b.fail = false
  b.win.fire('pointerup')
  await settle()
  assert.equal(b.active, 1)
  await b.lock.release()
  b.win.fire('pointerup')
  await settle()
  assert.equal(b.active, 1)
})

test('דפדפן בלי תמיכה: בלי שגיאה ובלי מאזינים', () => {
  const b = browser()
  keepAwake({}, b.doc, b.win)()
  assert.equal(b.doc.on.size + b.win.on.size, 0)
})
