const DAY = 24 * 3600 * 1000
export const LEAGUE_WEEKS = 18

// מועדי אמצע שבוע: אחרי איזה סוף שבוע (0-17) הם נערכים
const MIDWEEK = {
  1: { type: 'euro', stage: 0 },
  3: { type: 'cup', stage: 0 },
  4: { type: 'euro', stage: 1 },
  6: { type: 'cup', stage: 1 },
  8: { type: 'euro', stage: 2 },
  10: { type: 'euro', stage: 3 },
  12: { type: 'cup', stage: 2 },
  14: { type: 'euro', stage: 4 },
  15: { type: 'euro', stage: 5 },
  16: { type: 'cup', stage: 3 },
}

// כל עונה: 18 סופי שבוע ו-10 מועדי אמצע שבוע. offset = ימים מפתיחת העונה.
export const CALENDAR = Array.from({ length: LEAGUE_WEEKS }, (_, week) => {
  const list = [{ type: 'league', week, offset: week * 7 }]
  if (MIDWEEK[week]) list.push({ ...MIDWEEK[week], week, offset: week * 7 + 4 })
  return list
}).flat()

export const SEASON_DAYS = CALENDAR.length

export const dayOfWeek = (week) => CALENDAR.findIndex((e) => e.type === 'league' && e.week === week)
export const dayOfStage = (type, stage) => CALENDAR.findIndex((e) => e.type === type && e.stage === stage)

// ליגות קצרות נפרסות על פני כל העונה, והמחזור האחרון תמיד בסוף השבוע האחרון
export const leagueDay = (round, rounds) => dayOfWeek(Math.round((round * (LEAGUE_WEEKS - 1)) / (rounds - 1)))

export const restDays = (day) => (day + 1 < SEASON_DAYS ? CALENDAR[day + 1].offset - CALENDAR[day].offset : 7)

// העונה נפתחת בשבת הראשונה מ-8 באוקטובר
function seasonStart(year) {
  const date = new Date(Date.UTC(year, 9, 8))
  return date.getTime() + ((6 - date.getUTCDay() + 7) % 7) * DAY
}

export const eventDate = (year, day) =>
  new Date(seasonStart(year) + CALENDAR[Math.min(day, SEASON_DAYS - 1)].offset * DAY)

export const seasonLabel = (year) => `${year}/${String((year + 1) % 100).padStart(2, '0')}`
