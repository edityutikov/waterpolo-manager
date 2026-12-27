import { STAFF_SALARY } from '../src/data/staff.js'
import { isKnockout } from '../src/world/cups.js'
import { gameReducer } from '../src/state/gameReducer.js'
import { parseImport } from '../src/state/saves.js'
import { createCareer } from '../src/world/generateWorld.js'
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
export const mine = (c) => squadOf(c, c.clubId)
export const valid = (c) => parseImport(JSON.stringify({ career: c }))
// השחקן הטוב ביותר שאפשר להגיש עליו הצעה
export const target = (c, filters) => searchPlayers(c, { onlyInterested: true, ...filters }).find((p) => !offerBlock(c, p))

// משחק המשתמש מדומה, כדי לקדם את הלוח מהר
export function playDay(career) {
  const f = userFixture(career)
  const result = f && quickSim(squadOf(career, f.home), squadOf(career, f.away), 5 + career.day, { knockout: isKnockout(f), neutral: Boolean(f.neutral) })
  return gameReducer({ slot: 1, career }, { type: 'FINISH_DAY', day: career.day, result }).career
}

export function playUntil(career, day) {
  let c = career
  while (c.day < day) c = playDay(c)
  return c
}

export function playSeason(career, onDay) {
  let c = career
  while (!isSeasonOver(c)) {
    c = playDay(c)
    onDay?.(c)
  }
  return c
}
