// איזון ההנהלה במצב "מאמן בלבד": עונה או שתיים לכל סגנון, בזרע קבוע. הסגנונות ב-calibrateBoard.js.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boardSeasons } from './calibrateBoard.js'
import { valid } from './helpers.js'

const season = (clubId, style) => boardSeasons(clubId, { style, seed: 1, seasons: 1 }).rows[0]
const lowest = (rows) => Math.min(...rows.map((r) => r.low))

test('מאמן סביר (hun-5): לא מפוטר ולא מקבל אולטימטום', () => {
  const r = season('hun-5', 'normal')
  assert.equal(r.fired, null)
  assert.equal(r.ultimatums, 0)
  valid(r.end)
})

test('עונה מוצלחת (hun-5): אמון 75 ומעלה בסוף העונה', () => {
  const r = season('hun-5', 'good')
  assert.equal(r.fired, null)
  assert.ok(r.end.board.trust >= 75, `${r.end.board.trust}`)
})

test('מפסיד הכול (isr-10): מפוטר רק אחרי אולטימטום, בין 9 ל-20 משחקים רשמיים', () => {
  const r = season('isr-10', 'loser')
  assert.equal(r.fired?.reason, 'ultimatum')
  assert.equal(r.ultimatums, 1)
  const { matches: played } = r.end.manager.stints.at(-1)
  assert.ok(played >= 9 && played <= 20, `${played}`)
  valid(r.end)
})

test('עונה חלשה (hun-5): מגיעה למשבר, אולטימטום או אמון מתחת ל-35', () => {
  const r = season('hun-5', 'weak')
  assert.ok(r.ultimatums > 0 || r.lowTrust < 35, `אולטימטומים ${r.ultimatums}, שפל אמון ${r.lowTrust}`)
})

// אצל המאמן שתי עונות, כי בראשונה הקופה של isr-10 קטנה מדי ואף בקשה שעולה כסף לא מאושרת.
// אצל הבעלים מספיקה הראשונה: שפל של שתי עונות יכול רק להיות נמוך יותר.
test('מבקש ומבזבז הכול (isr-10): אף אישור לא חוצה את הרזרבה, והשפל לא גרוע מזה של הבעלים', () => {
  const run = (mode, seasons) => boardSeasons('isr-10', { style: 'greedy', seed: 1, seasons, mode }).rows
  const manager = run('manager', 2)
  const approved = manager.filter((r) => Number.isFinite(r.spare))
  assert.ok(approved.length > 0, 'לא אושרה אף בקשה שעולה כסף')
  for (const r of approved) assert.ok(r.spare >= 0, `${r.spare}`)
  const owner = run('owner', 1)
  assert.ok(lowest(manager) >= lowest(owner), `מאמן ${lowest(manager)}, בעלים ${lowest(owner)}`)
})
