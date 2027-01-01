import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FINANCE_VIEWS, MARKET_VIEWS, SCREENS, TEAM_VIEWS, clearPlace, deleteCareer, resumeLast, saveCareer, savePlace } from '../src/state/saves.js'
import { boardRuns } from '../src/world/manager.js'
import { make } from './helpers.js'

const memory = () => {
  const map = new Map()
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) }
}
const career = make()

test('מיקום שמור: כל מסך נפתח מחדש באותה קריירה, כולל דוח מועדון', () => {
  const s = memory()
  saveCareer(2, career, s)
  for (const tab of SCREENS) {
    savePlace({ slot: 2, tab }, s)
    const back = resumeLast(s)
    assert.deepEqual([back.slot, back.tab, back.reportId], [2, tab, null])
    assert.equal(back.career.manager.name, career.manager.name)
  }
  savePlace({ slot: 2, tab: 'competitions', reportId: 'ita-1' }, s)
  assert.deepEqual([resumeLast(s).tab, resumeLast(s).reportId], ['competitions', 'ita-1'])
})

test('מיקום שמור: תת-הלשונית ב"קבוצה" נזכרת, ומיקום ישן של "סגל" נפתח ב"בוגרים"', () => {
  const s = memory()
  saveCareer(1, career, s)
  for (const view of TEAM_VIEWS) {
    savePlace({ slot: 1, tab: 'team', view }, s)
    assert.deepEqual([resumeLast(s).tab, resumeLast(s).view], ['team', view])
  }
  s.setItem('wpm-last', JSON.stringify({ slot: 1, tab: 'squad', reportId: null }))
  assert.deepEqual([resumeLast(s).tab, resumeLast(s).view], ['team', 'seniors'])
  savePlace({ slot: 1, tab: 'team', view: 'toString' }, s)
  assert.equal(resumeLast(s).view, 'seniors')
})

test('מיקום שמור: תת-הלשונית ב"כספים" נזכרת, ומיקום ישן בלעדיה נפתח ב"תקציב ותנועות"', () => {
  const s = memory()
  saveCareer(1, career, s)
  assert.deepEqual(FINANCE_VIEWS, ['budget', 'sponsors', 'facilities', 'board'])
  for (const financeView of FINANCE_VIEWS) {
    savePlace({ slot: 1, tab: 'finance', financeView }, s)
    assert.deepEqual([resumeLast(s).tab, resumeLast(s).financeView, resumeLast(s).view], ['finance', financeView, 'seniors'])
  }
  s.setItem('wpm-last', JSON.stringify({ slot: 1, tab: 'finance', view: 'staff', reportId: null }))
  assert.deepEqual([resumeLast(s).financeView, resumeLast(s).view], ['budget', 'staff'])
  savePlace({ slot: 1, tab: 'finance', financeView: 'toString' }, s)
  assert.equal(resumeLast(s).financeView, 'budget')
})

// המסך עצמו (FinanceScreen) מציג "תקציב" כשאין הנהלה. כאן נבדקים הנתונים שהוא נשען עליהם.
test('מיקום שמור: "הנהלה" שנשמרה נפתחת בקריירת בעלים בלי הנהלה, ולכן המסך מציג "תקציב"', () => {
  const s = memory()
  for (const [mode, runs] of [['owner', false], ['manager', true]]) {
    saveCareer(1, make({ mode }), s)
    savePlace({ slot: 1, tab: 'finance', financeView: 'board' }, s)
    const back = resumeLast(s)
    assert.deepEqual([back.financeView, boardRuns(back.career), back.career.board !== null], ['board', runs, runs])
  }
})

test('מיקום שמור: חמש תתי-הלשוניות ב"העברות" נזכרות, וערך חסר או לא חוקי נפתח ב"קנייה"', () => {
  const s = memory()
  saveCareer(1, career, s)
  assert.deepEqual(MARKET_VIEWS, ['buy', 'sell', 'loans', 'watch', 'pending'])
  for (const marketView of MARKET_VIEWS) {
    savePlace({ slot: 1, tab: 'market', marketView }, s)
    assert.deepEqual([resumeLast(s).tab, resumeLast(s).marketView, resumeLast(s).financeView], ['market', marketView, 'budget'])
  }
  s.setItem('wpm-last', JSON.stringify({ slot: 1, tab: 'market', view: 'staff', financeView: 'sponsors', reportId: null }))
  assert.deepEqual([resumeLast(s).marketView, resumeLast(s).financeView], ['buy', 'sponsors'])
  savePlace({ slot: 1, tab: 'market', marketView: 'toString' }, s)
  assert.equal(resumeLast(s).marketView, 'buy')
})

test('מיקום שמור: יציאה יזומה מנקה אותו, והקריירה נשארת', () => {
  const s = memory()
  saveCareer(1, career, s)
  savePlace({ slot: 1, tab: 'market' }, s)
  clearPlace(s)
  assert.equal(resumeLast(s), null)
  assert.equal(s.map.size, 1)
})

test('מיקום שמור: מידע חסר או פגום מחזיר למסך הפתיחה או לבית, בלי ליפול', () => {
  const s = memory()
  assert.equal(resumeLast(s), null)
  savePlace({ slot: 1, tab: 'home' }, s)
  assert.equal(resumeLast(s), null) // אין שמירה במשבצת
  saveCareer(1, career, s)
  savePlace({ slot: 1, tab: 'nope', reportId: 'toString' }, s)
  assert.deepEqual([resumeLast(s).tab, resumeLast(s).reportId], ['home', null])
  for (const bad of ['', '{', 'null', '5', '{"slot":9,"tab":"home"}', '{"slot":"__proto__"}']) {
    s.setItem('wpm-last', bad)
    assert.equal(resumeLast(s), null, bad)
  }
  savePlace({ slot: 1, tab: 'home' }, s)
  s.setItem([...s.map.keys()].find((k) => k.includes('save')), '{"career":{"version":6}}')
  assert.equal(resumeLast(s), null)
  deleteCareer(1, s)
  assert.equal(resumeLast(s), null)
  assert.equal(resumeLast({ getItem: () => { throw new Error('חסום') } }), null)
  savePlace({ slot: 1, tab: 'home' }, { setItem: () => { throw new Error('מלא') } })
})
