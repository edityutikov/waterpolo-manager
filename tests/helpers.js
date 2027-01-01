import assert from 'node:assert/strict'
import { STAFF_SALARY } from '../src/data/staff.js'
import { isKnockout } from '../src/world/cups.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { parseImport } from '../src/state/saves.js'
import { createCareer } from '../src/world/generateWorld.js'
import { dateOfStage } from '../src/world/calendar.js'
import { quickSim } from '../src/world/quickSim.js'
import { isSeasonOver } from '../src/world/seasonEnd.js'
import { squadOf, userFixture } from '../src/world/squads.js'
import { offerBlock, searchPlayers } from '../src/world/transfers.js'

export const make = (extra) => createCareer({ seed: 42, managerName: 'אדי', clubId: 'isr-1', ...extra })

// קופה ותקציבים גדולים, כדי לבדוק העברות בלי מגבלת כסף
export const rich = (budget = 5e6, extra) => {
  const c = make(extra)
  return {
    ...c,
    clubs: { ...c.clubs, [c.clubId]: { ...c.clubs[c.clubId], budget } },
    finance: { ...c.finance, transferBudget: budget, wageCap: 1e6 },
  }
}
// הצוות שלי בדיוק ברמות שנבחרו, וכל תפקיד שלא צוין ריק: withStaff(c, { doctor: 5 })
export const withStaff = (c, levels = {}) => ({
  ...c,
  staff: {
    ...c.staff,
    [c.clubId]: Object.fromEntries(
      Object.entries(levels).map(([role, level]) => [role, { id: `t-${role}`, role, name: `בדיקה ${role}`, age: 45, nationality: 'isr', level, salary: STAFF_SALARY[level], years: 3 }]),
    ),
  },
})
// תאריך של אירוע בלוח: at(c, 'league', 4) = סוף השבוע החמישי של הליגה
export const at = (c, type, stage = 0) => dateOfStage(c.calendar, type, stage)
// העולם החדש ביום המשחק הראשון, בלי לשחק את טרום-העונה
export const kickoff = (c) => ({ ...c, date: c.fixtures.filter((f) => [f.home, f.away].includes(c.clubId)).map((f) => f.date).sort()[0] })
// ההודעות שנוספו בין שני מצבים
export const fresh = (after, before) => {
  const known = after.inbox.indexOf(before.inbox[0])
  return known < 0 ? after.inbox : after.inbox.slice(0, known)
}
export const mine = (c) => squadOf(c, c.clubId)
export const valid = (c) => parseImport(JSON.stringify({ career: c }))
// השחקן הטוב ביותר שאפשר להגיש עליו הצעה
export const target = (c, filters) => searchPlayers(c, { onlyInterested: true, ...filters }).find((p) => !offerBlock(c, p))

const seedOf = (career) => 5 + career.calendar.findIndex((e) => e.date === career.date)

// משחק המשתמש מדומה, כדי לקדם את הלוח מהר. בלי משחק: שבוע שלם.
export function playDay(career) {
  const f = userFixture(career)
  const result = f && quickSim(squadOf(career, f.home), squadOf(career, f.away), seedOf(career), { knockout: isKnockout(f), neutral: Boolean(f.neutral) })
  return gameReducer({ slot: 1, career }, { type: 'FINISH_DAY', date: career.date, result }).career
}

export function playUntil(career, date) {
  let c = career
  while (c.date < date) c = playDay(c)
  return c
}

export function playSeason(career, onDay) {
  let c = career
  while (!isSeasonOver(c)) {
    const before = c
    c = playDay(c)
    onDay?.(c, before)
  }
  return c
}
// שמירה שהומרה, בלי מה שגרסאות 11 ו-12 הוסיפו (השאלות, מעקב, סקאוטינג, מצב משחק, מועדון לכל עונה והודעה אחת): להשוואה עם המקור
export function before11(c) {
  const { shortlist, scouting, market, mode, manager, board, jobs, archive, history, ...rest } = c
  assert.deepEqual([mode, board, jobs, archive], ['owner', null, null, {}])
  assert.ok(history.every((h) => h.clubId === c.clubId) && manager.stints.every((s) => s.since === null))
  const { loanListed, loanOffers, loanTalks, rivalBids, ...old } = market
  assert.deepEqual([shortlist, scouting, loanListed, loanOffers, loanTalks, rivalBids], [{}, { jobs: [], reports: [] }, [], [], {}, []])
  assert.ok(Object.values(c.players).every((p) => p.loan === undefined) && c.inbox[0].text.includes('השאלות'))
  return { ...rest, managerName: manager.name, history: history.map((h) => Object.fromEntries(Object.entries(h).filter(([key]) => key !== 'clubId'))), market: old, inbox: c.inbox.slice(1), unread: c.unread - 1 }
}
// העונה בלי מה שנוסף לה בגרסה 10 לצורך הפרסים, להשוואה עם שמירה ישנה
export function oldSeason(season) {
  const next = { ...season }
  for (const key of ['score', 'rated', 'conceded']) delete next[key]
  return next
}
