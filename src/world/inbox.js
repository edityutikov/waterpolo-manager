const MAX_MESSAGES = 40

// הודעה חדשה בראש התיבה
export const notify = (career, kind, text) => ({
  ...career,
  inbox: [{ year: career.year, day: career.day, kind, text }, ...career.inbox].slice(0, MAX_MESSAGES),
})
