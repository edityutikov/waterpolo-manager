// הגבול העליון: כל המתקנים וכל הצוות ברמה 5 לאורך ארבע עונות, בלי אינפלציה של תכונות
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fourSeasons, mean } from './calibrateEconomy.js'

test('מתקנים 5 וצוות 5, ארבע עונות: ממוצע הליגה, הכוכבים והצעירים נשארים בטווח', () => {
  const years = fourSeasons('ita-1', { top: true, seed: 5 })
  for (const y of years) {
    assert.ok(Math.abs(y.after - years[0].before) <= 1, `ליגה: ${y.after - years[0].before}`)
    assert.ok(y.stars >= 30 && y.stars <= 55, `85+: ${y.stars}`)
    assert.ok(mean(y.gains(false)) >= 1.8 && mean(y.gains(false)) <= 4, `${mean(y.gains(false))}`)
    assert.ok(y.single < 10.5, `תכונה בודדת: ${y.single}`)
  }
  const mine = mean(years.flatMap((y) => y.gains(true)))
  assert.ok(mine >= 2 && mine <= 4, `הצעירים שלי: ${mine}`)
})
