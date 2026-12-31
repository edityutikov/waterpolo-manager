// ארבע עונות עם השאלות לשני הכיוונים. הבדיקות השבועיות (מי איפה, סגלים, מכסות ומשכורות) נמצאות ב-calibrateLoans.js.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { development, loanSeasons, mean } from './calibrateLoans.js'

const sum = (list) => list.reduce((s, v) => s + v, 0)

for (const [clubId, seed] of [['isr-1', 42], ['isr-10', 7], ['ita-1', 5]]) {
  test(`${clubId}: 4 עונות בלי שחקן שנעלם, מוכפל או תקוע, והשכר מדויק`, () => {
    const years = loanSeasons(clubId, seed)
    for (const y of years) {
      assert.ok(y.ai >= 20 && y.ai <= 30, `השאלות מחשב: ${y.ai}`)
      assert.ok(y.out >= 1 && y.out <= 3 && y.in >= 1, `יצאו ${y.out}, נכנסו ${y.in}`)
      assert.ok(y.extra < 10 && y.kb < 1000, `${y.kb}KB, תוספת ${y.extra}KB`)
    }
    assert.ok(sum(years.map((y) => y.bought)) >= 1, 'אף מושאל לא נקנה')
    // העולם לא מתנפח: לפני ההשאלות העלייה בארבע עונות הייתה 0.46-0.87
    const rise = years[3].level - mean(Object.values(years[0].start.players).map((p) => p.overall))
    assert.ok(rise > 0.2 && rise < 1.1, `${rise}`)
  })
}

test('מושאל שמשחק מתקדם לפחות ב-30% יותר ממי שנשאר, בממוצע', () => {
  const list = [['isr-1', 2], ['ita-1', 3], ['isr-10', 5]].flatMap(([clubId, seed]) => development(clubId, seed))
  assert.equal(list.length, 6)
  assert.ok(list.every((d) => d.loan > d.home))
  const ratio = mean(list.map((d) => d.loan / d.home))
  assert.ok(ratio >= 1.3 && ratio < 1.7, `${ratio}`)
})
