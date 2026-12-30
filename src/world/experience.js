import { clamp, createRng, hashSeed } from './rng.js'

// שני פרמטרים מחוץ לדירוג הכללי, בסולם 1-99:
// experience = ניסיון. גדל רק ממשחקים רשמיים, ומשפיע במנוע על כל שחקן.
// leadership = מנהיגות. קבועה כמעט, ועיקר ההשפעה שלה הוא כשהשחקן הוא הקפטן (captain.js).

const MIN = 1
const MAX = 99
const round = (v) => Math.round(clamp(v, MIN, MAX) * 100) / 100

// ניסיון התחלתי לפי גיל ורמה: בערך 8 בגיל 17, 42 בגיל 25 ו-84 בגיל 35. קבוע לכל שחקן, בלי לגעת במחולל של העולם.
export function startTraits({ id, name, age, overall }) {
  const rng = createRng(hashSeed('traits', id, name))
  return {
    experience: round(8 + (age - 17) * 4.2 + (overall - 60) * 0.35 + rng.gauss() * 4),
    leadership: Math.round(clamp(50 + (age - 25) + rng.gauss() * 15, MIN, MAX)),
  }
}

// ---------- צמיחה ----------

const GAIN = 0.42 // משחק ליגה מלא
const FULL_MINUTES = 16
const WEIGHT = { league: 1, cup: 1.5, playoff: 2, euro: 2 }
const YOUTH_GAME = 0.15
// ככל שהניסיון גבוה יותר, כל משחק מלמד פחות
const room = (experience) => (100 - experience) / 70

export const gainExperience = (experience, seconds, comp) => round(experience + GAIN * WEIGHT[comp] * Math.min(1, seconds / 60 / FULL_MINUTES) * room(experience))
export const youthExperience = (experience) => round(experience + YOUTH_GAME * room(experience))

const LEADER_AGE = 32
export const growLeadership = (leadership, age) => (age <= LEADER_AGE ? Math.min(MAX, leadership + 1) : leadership)
