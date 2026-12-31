// הכלכלה לאורך ארבע עונות עם מאמן סביר: הספונסרים מול החסות של המערכת הקודמת, ומתקנים כיעד לעודפים
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TRACK_IDS } from '../src/data/facilities.js'
import { fourSeasons, mean } from './calibrateEconomy.js'
import { valid } from './helpers.js'

const levels = (c) => TRACK_IDS.map((id) => c.facilities[id].level)

test('קבוצת תחתית (isr-10), רק חוזי ברירת מחדל: הקופה לא יורדת למינוס', () => {
  const years = fourSeasons('isr-10', { how: 'basic' })
  for (const y of years) {
    assert.ok(y.low > 0, `${y.low}`)
    assert.ok(y.income > 0.82 && y.income < 0.88, `${y.income}`)
    valid(y.end)
    valid(y.next)
  }
})

// הזרע הקשה ביותר שנמדד: גם הכלכלה הקודמת ירדה בו ל-34K-. מותר מינוס זמני, אסורה הידרדרות.
test('קבוצת תחתית בזרע קשה, רק ברירת מחדל: מינוס מוגבל, והקופה מתאוששת', () => {
  const years = fourSeasons('isr-10', { how: 'basic', seed: 7 })
  const cash = years.map((y) => y.end.clubs['isr-10'].budget)
  assert.ok(Math.min(...years.map((y) => y.low)) > -110000, `${years.map((y) => y.low)}`)
  assert.ok(cash[3] > cash[2], `${cash}`)
})

test('צמרת ישראל (isr-1): משדרגת מתקנים מהעודפים ונשארת יציבה', () => {
  const years = fourSeasons('isr-1', { build: true })
  const income = mean(years.map((y) => y.income))
  assert.ok(income > 0.85 && income < 1.12, `${income}`)
  assert.ok(years.every((y) => y.low > 0))
  // אימונים 3 או 4, לפי מה שהרוויחו באותו זרע: גם לפני ההשאלות יצאו 4/3 בזרע 5
  assert.deepEqual(levels(years[0].start), [2, 2])
  assert.ok(levels(years[3].end).every((l) => l === 3 || l === 4), `${levels(years[3].end)}`)
  valid(years[3].next)
})

test('ענקית אירופית (ita-1): מגיעה לרמה 5 בשני המסלולים בלי לקרוס, והספונסרים לא מתנפחים', () => {
  const years = fourSeasons('ita-1', { build: true })
  const income = mean(years.map((y) => y.income))
  assert.ok(income > 0.9 && income < 1.15, `${income}`)
  assert.ok(years.every((y) => y.low > 5e5))
  assert.deepEqual(levels(years[3].end), [5, 5])
  assert.ok(-years[1].totals.upkeep > 150000)
  valid(years[3].next)
})
