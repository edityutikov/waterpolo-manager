import { clamp } from './rng.js'

// שני מדדים נפרדים בסולם 0-100, ש-100 בו הוא הכי טוב:
// stamina = רעננות: יורדת במים ובאימונים, וחוזרת בספסל ובמנוחה. משפיעה על הגוף.
// sharpness = כושר משחק: עולה מדקות משחק, ויורד בישיבה בחוץ, בפגרה ובפציעה. משפיע על הביצוע.

// התכונות שרעננות נמוכה פוגעת בהן. כל השאר תלויות בכושר המשחק.
export const PHYSICAL = new Set(['speed', 'endurance', 'strength', 'reach'])

const FRESH_ENOUGH = 70 // מכאן ומעלה אין פגיעה
const FULLY_SHARP = 85
export const freshFactor = (stamina) => 0.62 + 0.38 * Math.min(1, stamina / FRESH_ENOUGH)
export const sharpFactor = (sharpness) => 0.86 + 0.14 * Math.min(1, sharpness / FULLY_SHARP)
export const tiringFactor = (sharpness) => 1 + Math.max(0, FULLY_SHARP - sharpness) * 0.004 // חלוד מתעייף מהר יותר

// מותש מאבד ריכוז, מושך ומחזיק, ונפצע יותר
const TIRED = 60
export const foulFactor = (stamina) => 1 + Math.max(0, TIRED - stamina) / 80
export const injuryFactor = (stamina) => 1 + Math.max(0, TIRED - stamina) / 100

// ---------- כושר משחק לאורך העונה ----------

export const OPENING_SHARPNESS = 57 // פתיחת עולם, ומי שמגיע מהנוער
const GAIN = 0.35 // חלק מהמרחק ל-100 במשחק מלא
const FULL_GAME = 20 // דקות
const FADE = 2.5 // נקודות בשבוע, עד רצפת האימונים. 6 שבועות פגרה מורידים עד 15.
const LIFT = 3 // נקודות בשבוע מאימונים בלבד, עד אותה רצפה
const INJURED = { fade: 5, min: 20 }

const round = (v) => Math.round(v * 10) / 10

// gain: משחקי הכנה סוגרים חלק קטן יותר מהפער (GAME_KINDS)
export const gameShare = (seconds) => Math.min(1, seconds / 60 / FULL_GAME)
export const playSharpness = (sharpness, seconds, gain = GAIN) => round(sharpness + (100 - sharpness) * gain * gameShare(seconds))

// ימים בין מועדים. floor = לאן אימונים לבדם מביאים.
export function restSharpness({ sharpness, injury }, days, floor) {
  const weeks = days / 7
  if (injury) return round(Math.max(Math.min(sharpness, INJURED.min), sharpness - INJURED.fade * weeks))
  if (sharpness < floor) return round(Math.min(floor, sharpness + LIFT * weeks))
  return round(Math.max(floor, sharpness - FADE * weeks))
}

export const summerSharpness = (sharpness) => Math.round(40 + 0.2 * sharpness)

// הרצפה: 62 בעומס רגיל, ומעליה אימון פיזי ומאמן כושר. physical = חלק היחידות הפיזיות, 0-1.
export const trainingFloor = (sessions, physical, coach) => clamp(62 + 0.6 * (sessions - 6) + 4 * physical + coach, 60, 70)
