// לוח העונה: רשימת אירועים עם תאריכים אמיתיים, ששמורה בקריירה (career.calendar) וממוינת לפי תאריך.
// אירוע: { date: 'YYYY-MM-DD', week, type, stage }. המיקום בעונה הוא career.date, תמיד תאריך של אירוע.
// ההתקדמות (advance.js) קופצת שבוע שלם. מעבר ליום-יום ישנה רק את הקפיצה, ולא את הלוח ואת המפעלים.

const DAY = 24 * 3600 * 1000
export const addDays = (date, days) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10)
export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)

export const SEASON_WEEKS = 38
export const LEAGUE_WEEKS = 18 // סופי שבוע של ליגה
// הקצבים השבועיים נקבעו במקור לעונה של 18 שבועות. בעונה הארוכה כל שבוע הוא החלק הזה, כדי שהסך העונתי יישמר.
export const WEEK_SHARE = 18 / SEASON_WEEKS

const [WED, FRI, SAT, SUN] = [-3, -1, 0, 1] // ביחס לשבת של אותו שבוע
export const TYPE_NAMES = {
  preseason: 'טרום-עונה', league: 'ליגה', cup: 'גביע המדינה', euro: 'ליגת האלופות',
  winter: 'פגרת חורף', free: 'שבוע פנוי', playoff: 'פלייאוף', end: 'סיום העונה',
}

// מועדי הפלייאוף: 0-2 לחצי הגמר ו-3-7 לגמר. מי משחק בכל מועד נקבע ב-playoffs.js.
export const PLAYOFF_DATES = 8
const PLAN = [
  { week: 0, type: 'preseason' }, { week: 1, type: 'preseason' }, { week: 2, type: 'preseason' },
  ...[3, 4, 6, 7, 9, 10, 12, 13, 14, 21, 22, 23, 25, 26, 27, 29, 30, 31].map((week) => ({ week, type: 'league' })),
  { week: 5, type: 'euro', on: WED }, { week: 5, type: 'cup' },
  { week: 8, type: 'euro', on: WED }, { week: 8, type: 'cup' },
  { week: 11, type: 'euro', on: WED }, { week: 11, type: 'free' },
  ...[15, 16, 17, 18, 19, 20].map((week) => ({ week, type: 'winter' })),
  { week: 24, type: 'euro', on: WED }, { week: 24, type: 'cup' },
  { week: 28, type: 'cup' },
  { week: 32, type: 'playoff' }, { week: 33, type: 'playoff', on: WED }, { week: 33, type: 'playoff' },
  { week: 34, type: 'playoff', on: WED }, { week: 34, type: 'playoff' },
  { week: 35, type: 'euro', on: FRI }, { week: 35, type: 'euro', on: SUN },
  { week: 36, type: 'playoff' }, { week: 37, type: 'playoff', on: WED }, { week: 37, type: 'playoff' },
  { week: SEASON_WEEKS, type: 'end' },
]

export const sortEvents = (events) => [...events].sort((a, b) => a.date.localeCompare(b.date))

// העונה נפתחת בשבת הראשונה מ-8 בספטמבר, ולכן המחזור הראשון תמיד סביב תחילת אוקטובר והגמר בסוף מאי
export function buildCalendar(year) {
  const first = new Date(Date.UTC(year, 8, 8))
  const start = addDays(first.toISOString().slice(0, 10), (6 - first.getUTCDay() + 7) % 7)
  const count = {}
  return sortEvents(PLAN.map(({ week, type, on = SAT }) => ({ date: addDays(start, week * 7 + on), week, type }))).map((e) => {
    count[e.type] = (count[e.type] ?? -1) + 1
    return { ...e, stage: count[e.type] }
  })
}

// ---------- מיקום בעונה ----------

export const endDate = (calendar) => calendar.at(-1).date
export const isSeasonOver = (career) => career.date >= endDate(career.calendar)
export const eventsOn = (career, date = career.date) => career.calendar.filter((e) => e.date === date)
export const nextDate = (career, date = career.date) => career.calendar.find((e) => e.date > date)?.date
export const weekOf = (career, date = career.date) => career.calendar.find((e) => e.date >= date)?.week ?? SEASON_WEEKS
export const dateOfStage = (calendar, type, stage) => calendar.find((e) => e.type === type && e.stage === stage)?.date
export const weekEvents = (career, week = weekOf(career)) => career.calendar.filter((e) => e.week === week)
// המועד האחרון בשבוע: אחריו משלמים משכורות ומסכמים את שבוע האימונים
export const isWeekEnd = (career) => weekEvents(career).at(-1)?.date === career.date
export const restDays = (career) => {
  const next = nextDate(career)
  return next ? daysBetween(career.date, next) : 7
}
// כמה משכורות שבועיות נשארו העונה, כולל זו של השבוע הנוכחי
export const weeksLeft = (career) => Math.max(0, SEASON_WEEKS - weekOf(career))

// ליגות קצרות נפרסות על אותם 18 סופי שבוע. הסיבוב הראשון תמיד נגמר לפני הפגרה, והמחזור האחרון תמיד בסוף השבוע האחרון.
export const leagueSlot = (round, rounds) => Math.round((round * (LEAGUE_WEEKS - 1)) / (rounds - 1))

// ---------- חלון ההעברות וחוק בוסמן ----------

const OPEN = new Set(['preseason', 'winter'])
const openWeeks = (calendar) => [...new Set(calendar.filter((e) => OPEN.has(e.type)).map((e) => e.week))]
const isOpenWeek = (career, week) => weekEvents(career, week).some((e) => OPEN.has(e.type))

// קיץ: טרום-העונה. חורף: כל שבועות הפגרה.
export const isWindowOpen = (career) => !isSeasonOver(career) && isOpenWeek(career, weekOf(career))

// פתוח: כמה שבועות נשארו, כולל הנוכחי. סגור: מתי ייפתח (null = בעונה הבאה).
export function windowStatus(career) {
  const week = weekOf(career)
  if (isWindowOpen(career)) {
    let weeks = 1
    while (isOpenWeek(career, week + weeks)) weeks++
    return { open: true, weeks }
  }
  const next = isSeasonOver(career) ? undefined : openWeeks(career.calendar).find((w) => w > week)
  return { open: false, opens: next === undefined ? null : weekEvents(career, next)[0].date }
}

// לאיזו פגרה השבוע שייך: 'preseason', 'winter', או null באמצע העונה
export const breakOf = (career, week) => weekEvents(career, week).find((e) => OPEN.has(e.type))?.type ?? null

// חוק בוסמן: מפתיחת פגרת החורף אפשר לחתום קדם-חוזה עם שחקן בעונתו האחרונה
export const bosmanDate = (calendar) => dateOfStage(calendar, 'winter', 0)
export const isBosmanOpen = (career) => career.date >= bosmanDate(career.calendar)
export const bosmanWeek = (career) => weekOf(career, bosmanDate(career.calendar))

export const seasonLabel = (year) => `${year}/${String((year + 1) % 100).padStart(2, '0')}`
