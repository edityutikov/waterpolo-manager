import { matchRating } from '../world/rating.js'
import { clamp } from '../world/rng.js'

// שיחות המאמן והמצב המנטלי. לכל שחקן:
// talks = { team, solo }: המסר הקבוצתי והאישי הפעילים { id, good, k, until }. until לפי m.gameTime (שניות משחק).
// mental = -10 עד 10, מתחיל ב-0 וחוזר אליו לאט. mind = מה שהמנוע קורא, מחושב פעם בשנייה ב-refreshMind.

// up = מה שהמסר משפר, cost = המחיר שלו. ערכים יחסיים: 0.05 = 5%.
// guard: חטיפות וחסימות. foul, pass: ירידה בסיכוי לעבירה ולמסירה כושלת. speed, drain: שחייה ועייפות.
const EFFECT = {
  encourage: { up: { shot: 0.05, pass: 0.1 }, cost: {} },
  scold: { up: { guard: 0.1 }, cost: { foul: -0.05 } },
  praise: { up: { pass: 0.12, shot: 0.03 }, cost: {} },
  calm: { up: { foul: 0.18, pass: 0.12 }, cost: { speed: -0.02 } },
  push: { up: { speed: 0.04 }, cost: { drain: 0.12, foul: -0.06 } },
}
const KEYS = ['shot', 'pass', 'guard', 'foul', 'speed', 'drain']

export const TALK = {
  cooldown: 150, // שניות משחק בין שיחות במשחק החי, משותף לקבוצה ולשחקן
  live: { k: 0.6, seconds: 90 },
  stop: { k: 1, seconds: 240 }, // פסק זמן והפסקה בין רבעים
  solo: 1.4, // מילה אישית חזקה יותר ממסר לכולם
  failed: -0.5, // שיחה שנכשלה הופכת את התועלת, והמחיר נשאר
  meh: 0.25,
  captain: 0.25, // תוספת לעוצמה כשקפטן במנהיגות 99 במים
}
const MENTAL = { good: 6, meh: 1, bad: -5, fade: 10 / 240, form: 0.0012 }

// פיגור של 3 ומעלה מוריד עד 3% למי שאין לו ניסיון. קפטן במים מקטין את הירידה עד 60%.
const BEHIND = { gap: -3, drop: 0.03, captain: 0.6 }

export const NEUTRAL_MIND = { form: 1, shot: 0, pass: 0, guard: 0, foul: 0, speed: 0, drain: 0 }

// המנהיגות של הקפטן, 0-1. אם אין קפטן, או שהוא בספסל, פצוע או מורחק: 0.
export function leadOf(m, teamIdx) {
  const { captainId } = m.teams[teamIdx]
  if (!captainId) return 0
  const captain = m.agents.find((a) => a.p.id === captainId && a.state === 'play')
  return captain ? captain.p.leadership / 99 : 0
}

export function refreshMind(m, seconds = 0) {
  for (const team of m.teams) {
    team.lead = leadOf(m, team.idx)
    const behind = team.score - m.teams[1 - team.idx].score <= BEHIND.gap
    for (const p of team.roster) {
      p.mental -= Math.sign(p.mental) * Math.min(Math.abs(p.mental), MENTAL.fade * seconds)
      const mind = { ...NEUTRAL_MIND, form: 1 + p.mental * MENTAL.form }
      if (behind) mind.form -= BEHIND.drop * (1 - p.experience / 100) * (1 - BEHIND.captain * team.lead)
      for (const slot of ['team', 'solo']) {
        const talk = p.talks[slot]
        if (!talk) continue
        if (talk.until <= m.gameTime) {
          p.talks[slot] = null
          continue
        }
        const { up, cost } = EFFECT[talk.id]
        for (const key of KEYS) mind[key] += (up[key] ?? 0) * talk.k * (talk.good ? 1 : TALK.failed) + (cost[key] ?? 0) * Math.abs(talk.k)
      }
      p.mind = mind
    }
  }
}

// ---------- איך השחקן מגיב ----------

const USUAL = 6.3 // ציון של מי שעוד לא שיחק מספיק

// כמה המסר מתאים לרגע הזה, מ-(3-) בערך עד 4
function fit(m, team, p, id) {
  const diff = team.score - m.teams[1 - team.idx].score
  const rating = matchRating({ ...p.stats, exclusions: p.fouls }, p.position === 'GK', p.stats.conceded, diff) ?? USUAL
  const late = m.quarter === 4 && m.clock < 240
  const misses = p.stats.shots - p.stats.goals
  switch (id) {
    case 'encourage':
      return (diff >= 4 ? -2.5 : diff > 0 ? 0.3 : diff === 0 ? 1.2 : diff >= -3 ? 2.2 : 1.2) + (misses >= 2 ? 0.8 : 0)
    case 'scold':
      return (diff < 0 ? 1.6 : diff === 0 ? 0.2 : diff >= 3 ? -1.5 : -0.5) + (rating >= 7 ? -3.2 : rating < 6 ? 1.6 : 0) + (p.morale < 45 ? -1 : 0)
    case 'praise':
      return (diff > 0 ? 1.7 : diff === 0 ? 0.7 : 0) + (rating >= 7 ? 1.3 : rating < 5.5 ? -1.6 : 0)
    case 'calm':
      return (diff <= -4 ? -0.2 : 0.6) + (p.fouls === 2 ? 2.4 : p.fouls === 1 ? 0.4 : 0) + (late && diff > 0 ? 2 : 0)
    default:
      return (diff < 0 ? 2.2 : diff === 0 ? 1.1 : diff >= 3 ? -1 : 0) + (p.stamina < 45 ? -3.5 : p.stamina < 60 ? -1.2 : 0)
  }
}

// good | meh | bad. מורל, קפטן במים וקצת מזל מזיזים את התגובה.
function react(m, team, p, id) {
  const score = fit(m, team, p, id) + (p.morale - 65) / 40 + team.lead * 0.6 + m.coachRng.range(-0.7, 0.7)
  return score >= 2 ? 'good' : score > -0.4 ? 'meh' : 'bad'
}

// שינוי המורל בסוף המשחק: 1 עד 3 נקודות אחרי שיחות שעבדו, ו-1- אחרי שיחות שנכשלו. p.mood = שיחות טובות פחות כושלות.
export const moodOf = (p) => clamp(Math.round(p.mood / 4), -1, 3)

function apply(m, team, p, id, tone, { k, seconds }, slot) {
  const power = k * (1 + TALK.captain * team.lead) * (slot === 'solo' ? TALK.solo : 1) * (tone === 'meh' ? TALK.meh : 1)
  p.talks[slot] = { id, good: tone !== 'bad', k: power, until: m.gameTime + seconds }
  p.mental = clamp(p.mental + MENTAL[tone] * k * (slot === 'solo' ? TALK.solo : 1), -10, 10)
  p.mood += tone === 'good' ? 1 : tone === 'bad' ? -1 : 0
}

const WORTH = { good: 1, meh: 0.25, bad: -0.75 }

// מסר לכולם (playerId ריק) או לשחקן אחד. הקורא כבר בדק שמותר. מחזיר { tone, counts }.
export function deliverTalk(m, team, id, playerId, power) {
  refreshMind(m)
  const slot = playerId ? 'solo' : 'team'
  const inWater = new Set(m.agents.filter((a) => a.team === team.idx).map((a) => a.p))
  const counts = { good: 0, meh: 0, bad: 0 }
  for (const p of team.roster) {
    if (playerId ? p.id !== playerId : p.hurt || p.fouls >= 3) continue
    const tone = react(m, team, p, id)
    apply(m, team, p, id, tone, power, slot)
    if (playerId || inWater.has(p)) counts[tone]++
  }
  refreshMind(m)
  const total = counts.good + counts.meh + counts.bad
  const mean = Object.keys(counts).reduce((s, tone) => s + counts[tone] * WORTH[tone], 0) / total
  return { tone: mean >= 0.55 ? 'good' : mean >= 0.05 ? 'meh' : 'bad', counts }
}

// מאמן המחשב מדבר עם כל הקבוצה, רק בפסקי זמן ובהפסקות
export function aiTalk(m, team) {
  const diff = team.score - m.teams[1 - team.idx].score
  const water = m.agents.filter((a) => a.team === team.idx && a.slot !== 'GK')
  const fresh = water.reduce((s, a) => s + a.p.stamina, 0) / water.length
  const late = m.quarter === 4
  const id = diff <= -4 && fresh > 65 ? 'push' : diff <= 0 ? 'encourage' : late ? 'calm' : 'praise'
  deliverTalk(m, team, id, null, TALK.stop)
}
