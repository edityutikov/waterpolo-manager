import { advanceDay } from './advanceDay.js'
import { captainOf } from './captain.js'
import { isSeasonOver, weekOf } from './calendar.js'
import { fitJobs } from './jobs.js'
import { isJobless } from './manager.js'
import { SPONSOR_WEEK, vacantSlots } from './sponsors.js'
import { prepNow, squadOf, userFixture } from './squads.js'

// ההתקדמות בלוח, ביחידות של שבוע. כאן בלבד נקבע לאן קופצים.

const isMine = (career, f) => f.home === career.clubId || f.away === career.clubId
const playsLater = (career) => career.fixtures.some((f) => isMine(career, f) && f.date > career.date && weekOf(career, f.date) === weekOf(career))

// אירוע הכנה של השבוע הזה שעוד לא נגמר. הוא מחכה למאמן כמו משחק.
export const waitingPrep = (career) => {
  const event = prepNow(career)
  return event && !event.done ? event : undefined
}

// סוגר את התאריך הנוכחי (עם תוצאת המשחק שלי, אם היה), ואת שאר השבוע. עוצר במשחק הבא שלי או בתחילת השבוע הבא.
// תאריכים שבהם רק אחרים משחקים, לפני משחק שלי באותו שבוע, נסגרים בדרך.
export function advance(career, result) {
  if (!result && waitingPrep(career)) return career
  const week = weekOf(career)
  let next = advanceDay(career, result)
  if (next === career) return career
  // בלי מועדון אין משחקים, ולכן נסגר שבוע שלם. מי שאיבד את התפקיד בדרך עוצר מיד.
  while (!isSeasonOver(next) && isJobless(next) === isJobless(career) && !userFixture(next) && (weekOf(next) === week || playsLater(next))) next = advanceDay(next)
  return next
}

// ---------- המשך לאירוע הבא ----------

export const STOPS = {
  end: 'העונה הסתיימה',
  match: 'הגיע המשחק הבא שלך',
  prep: 'הגיע אירוע ההכנה שקבעת',
  injury: 'שחקן שלך נפצע',
  offer: 'התקבלה הצעת רכש',
  loan: 'התקבלה הצעת השאלה',
  watch: 'יש חדש ברשימת המעקב',
  approach: 'קבוצה אחרת פנתה לשחקן שלך',
  contract: 'יש עדכון על חוזים',
  captain: 'הקפטן עזב. בחר קפטן חדש',
  fired: 'הקדנציה שלך במועדון הסתיימה',
  coach: 'ההנהלה מציעה לך חוזה חדש',
  job: 'מועדון רוצה אותך כמאמן',
  vacancy: 'התפנתה משרה שמתאימה לך',
  sponsor: 'חסר ספונסר, והליגה נפתחת בשבוע הבא',
}

function newMessages(before, after) {
  const known = after.inbox.indexOf(before.inbox[0])
  return known < 0 ? after.inbox : after.inbox.slice(0, known)
}

// מה קרה בשבוע הזה שמצדיק עצירה. null = שום דבר.
export function stopReason(before, after) {
  const jobless = isJobless(after)
  if (jobless && !isJobless(before)) return 'fired'
  if (isSeasonOver(after)) return 'end'
  const newOffer = after.jobs?.offers.some((o) => !before.jobs.offers.some((x) => x.clubId === o.clubId && x.since === o.since))
  if (jobless) {
    if (newOffer) return 'job'
    const known = fitJobs(before)
    return fitJobs(after).some((id) => !known.includes(id)) ? 'vacancy' : null
  }
  if (userFixture(after)) return 'match'
  if (waitingPrep(after)) return 'prep'
  if (captainOf(before) !== null && captainOf(after) === null) return 'captain'
  const has = (list, key, x) => list.some((y) => y[key] === x[key])
  if (newOffer) return 'job'
  if (after.board?.talk && !before.board.talk) return 'coach'
  if (after.market.offers.some((o) => !has(before.market.offers, 'id', o))) return 'offer'
  if (after.market.loanOffers.some((o) => !has(before.market.loanOffers, 'id', o))) return 'loan'
  if (after.market.approaches.some((a) => !has(before.market.approaches, 'playerId', a))) return 'approach'
  if (squadOf(after, after.clubId).some((p) => p.injury && before.players[p.id] && !before.players[p.id].injury)) return 'injury'
  if (newMessages(before, after).some((m) => m.kind === 'contract')) return 'contract'
  if (newMessages(before, after).some((m) => m.kind === 'shortlist')) return 'watch'
  // פעם אחת בלבד, בשבוע האחרון שבו עוד אפשר לבחור
  const lastCall = weekOf(after) === SPONSOR_WEEK(after) && weekOf(before) < weekOf(after)
  return lastCall && vacantSlots(after).length ? 'sponsor' : null
}

// מדלג על שבועות בלי משחק שלי עד שקורה משהו. stop = הסיבה לעצירה.
export function advanceToEvent(career) {
  let next = career
  for (;;) {
    const before = next
    next = advance(before)
    if (next === before) return { career, stop: null }
    const stop = stopReason(before, next)
    if (stop) return { career: next, stop }
  }
}
