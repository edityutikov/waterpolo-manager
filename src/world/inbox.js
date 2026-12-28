const MAX_MESSAGES = 40

// הודעה חדשה בראש התיבה. unread = כמה מהראשונות ברשימה עוד לא נקראו.
export const notify = (career, kind, text) => ({
  ...career,
  inbox: [{ year: career.year, day: career.day, kind, text }, ...career.inbox].slice(0, MAX_MESSAGES),
  unread: Math.min(MAX_MESSAGES, (career.unread ?? 0) + 1),
})
export const readInbox = (career) => (career.unread ? { ...career, unread: 0 } : career)
