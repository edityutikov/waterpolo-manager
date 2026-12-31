import { notify } from './inbox.js'
import { clamp } from './rng.js'
import { squadOf } from './squads.js'

// קפטן אחד לכל קבוצה: career.captains = { clubId: playerId | null }. null אפשרי רק אצל המשתמש, אחרי שהקפטן עזב.
// career.captainOpen: אפשר להחליף קפטן, מפתיחת העונה ועד סוף המשחק הרשמי הראשון שלי.

export const captainOf = (career, clubId = career.clubId) => career.captains[clubId] ?? null
export const isCaptain = (career, p) => Boolean(p.clubId) && captainOf(career, p.clubId) === p.id

const captainScore = (p) => p.leadership * 0.6 + p.experience * 0.3 + p.overall * 0.1
// מושאל לא יכול להיות קפטן: הוא חוזר בסוף העונה
export const captainCandidates = (squad) => squad.filter((p) => !p.loan).sort((a, b) => captainScore(b) - captainScore(a) || a.id.localeCompare(b.id))

export const naturalCaptains = (career) =>
  Object.fromEntries(Object.keys(career.clubs).map((id) => [id, captainCandidates(squadOf(career, id))[0].id]))

// למה אי אפשר לבחור קפטן עכשיו. null = אפשר.
export const captainBlock = (career) =>
  career.captainOpen || captainOf(career) === null ? null : 'הקפטן נבחר לכל העונה. אפשר להחליף אותו רק לפני המשחק הרשמי הראשון, או אם הוא עוזב'

export function setCaptain(career, id) {
  if (career.players[id]?.clubId !== career.clubId || career.players[id].loan || captainBlock(career) || captainOf(career) === id) return career
  return { ...career, captains: { ...career.captains, [career.clubId]: id } }
}

// ---------- עזיבה ----------

// מכת המורל לסגל: 8 במנהיגות 50, ו-11 במנהיגות 90
export const leaveBlow = ({ leadership }) => Math.round(4 + leadership * 0.08)

// אחרי שהסגלים השתנו: מי שהקפטן שלה עזב סופגת מכת מורל. קבוצת מחשב ממנה מחליף, ואצל המשתמש הבחירה נפתחת.
// retired: מזהים של מי שפרש ממשחק. פרישה לא פוגעת במורל.
export function settleCaptains(before, career, retired = new Set()) {
  if (!career.captains) return career // שמירה ישנה באמצע המרה: הקפטנים נקבעים בסופה
  const captains = { ...career.captains }
  const blows = new Map()
  let next = career
  for (const [clubId, id] of Object.entries(captains)) {
    if (id === null || career.players[id]?.clubId === clubId) continue
    const old = before.players[id]
    const blow = retired.has(id) ? 0 : leaveBlow(old)
    if (blow) blows.set(clubId, blow)
    captains[clubId] = clubId === career.clubId ? null : captainCandidates(squadOf(career, clubId))[0].id
    if (clubId === career.clubId) next = notify(next, 'captain', `דחוף: הקפטן ${old.name} ${blow ? `${career.players[id]?.loan ? 'יצא להשאלה' : 'עזב'}, והמורל של כל הסגל ירד ב-${blow}` : 'פרש'}. צריך לבחור קפטן חדש ב"קבוצה", בלשונית "בוגרים".`)
  }
  if (Object.entries(captains).every(([id, x]) => x === career.captains[id])) return career
  const hit = (p) => (blows.has(p.clubId) ? { ...p, morale: clamp(p.morale - blows.get(p.clubId), 20, 100) } : p)
  return { ...next, captains, players: blows.size ? Object.fromEntries(Object.entries(next.players).map(([id, p]) => [id, hit(p)])) : next.players }
}
