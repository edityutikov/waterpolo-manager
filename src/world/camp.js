import { CAMP_DRILLS, CAMP_FOCUSES, CAMP_HOSTS, CAMP_LEVELS, campLevel } from '../data/prep.js'
import { LEAGUE_BY_ID } from '../data/leagues.js'
import { weeklySponsor } from './finance.js'
import { rollInjuries } from './injuries.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { campDiscount } from './sponsors.js'
import { isFit, prepNow } from './squads.js'
import { effect } from './staff.js'
import { DRILLS, raiseDrills, staffBoost, trainPlayer } from './training.js'
import { isIdle } from './weekView.js'

// מחנה אימונים. ההשפעה ניתנת כשיוצאים למחנה, חוץ מהירידה ברעננות: היא יורדת אחרי ההתאוששות של אותו שבוע (campFatigue),
// ולכן היא מורגשת בפתיחת השבוע שאחריו, וחוזרת לאט בשבוע רגיל אחד.

const round100 = (v) => Math.round(v / 100) * 100
export const campCost = (career, level) => round100(weeklySponsor(career.clubs[career.clubId]) * campLevel(level).cost * (1 - campDiscount(career)))

// מי מחכה למשחקי המחנה: בחו"ל קבוצה טובה מהמדינה המארחת, ובמחנה עלית שתיים מצמרת אירופה
export function campRivals(career, week, level) {
  const { games } = campLevel(level)
  if (!games) return []
  const me = career.clubs[career.clubId]
  const rng = createRng(hashSeed(career.seed, career.year, 'camp', week, level))
  const free = (list) => list.filter((c) => c.id !== me.id && isIdle(career, c.id, week))
  const byLevel = (a, b) => b.prestige - a.prestige || a.id.localeCompare(b.id)
  const clubs = Object.values(career.clubs)
  if (level === 'elite') {
    const top = free(clubs.filter((c) => c.leagueId !== me.leagueId)).sort(byLevel).slice(0, 10)
    return Array.from({ length: games }, () => top.splice(rng.int(0, top.length - 1), 1)[0].id)
  }
  const host = rng.pick(CAMP_HOSTS.filter((id) => id !== me.leagueId))
  // הקרובה לרמה שלי מלמעלה, ואם אין כזו: הטובה במדינה
  const hosts = free(clubs.filter((c) => c.leagueId === host)).sort(byLevel)
  return hosts.length ? [(hosts.filter((c) => c.prestige >= me.prestige).at(-1) ?? hosts[0]).id] : []
}

export const campPlace = (career, level, rivals) =>
  level === 'local' ? 'בבית' : level === 'elite' ? 'מרכז אימונים אירופי' : rivals.length ? LEAGUE_BY_ID[career.clubs[rivals[0]].leagueId].country : 'בחו"ל'

export const validCamp = (level, focus, drills) =>
  Boolean(campLevel(level)) && CAMP_FOCUSES.some((f) => f.id === focus) && Array.isArray(drills) &&
  (focus === 'tactics' ? drills.length === CAMP_DRILLS && new Set(drills).size === CAMP_DRILLS && drills.every((k) => Object.hasOwn(DRILLS, k)) : drills.length === 0)

const round1 = (v) => Math.round(v * 10) / 10

// מה המחנה ייתן עם הצוות של היום
export function campEffect(career, level, focus) {
  const camp = campLevel(level)
  const out = (role) => effect(career, role, 'camp')
  if (focus === 'fitness') return { sharpness: round1(camp.sharpness * out('fitness')), weeks: camp.weeks * out('fitness'), drain: Math.round(camp.drain * effect(career, 'physio', 'campDrain')) }
  if (focus === 'tactics') return { drill: round1(camp.drill * out('assistant')) }
  return { morale: Math.round(camp.morale * out('assistant')), heal: Math.round(camp.heal * out('physio')) }
}

// היציאה למחנה. מחזיר את הקריירה, ומשפט סיכום.
export function runCamp(career, { level, focus, drills }) {
  const give = campEffect(career, level, focus)
  const mine = Object.values(career.players).filter((p) => p.clubId === career.clubId)
  const players = { ...career.players }
  let { training } = career
  let note
  if (focus === 'fitness') {
    const rng = createRng(hashSeed(career.seed, career.year, career.date, 'campWork'))
    const boost = staffBoost(career, career.clubId)
    for (const p of mine.filter(isFit)) {
      players[p.id] = { ...trainPlayer(p, { swimming: 0.5, strength: 0.5 }, rng, give.weeks, boost), sharpness: round1(Math.min(100, p.sharpness + give.sharpness)) }
    }
    note = `כושר המשחק עלה ב-${give.sharpness}. הרעננות תרד ב-${give.drain} בסוף השבוע, ותחזור בשבוע שאחריו.`
  } else if (focus === 'tactics') {
    training = raiseDrills(training, Object.fromEntries(drills.map((k) => [k, give.drill])))
    note = 'מדי התרגול שבחרת עלו, ויתחילו לדעוך בלי אימון המשך.'
  } else {
    let healed = 0
    for (const p of mine) {
      const days = p.injury ? p.injury.days - give.heal : 0
      if (p.injury && days <= 0) healed++
      players[p.id] = { ...p, morale: clamp(p.morale + give.morale, 20, 100), injury: p.injury && days > 0 ? { ...p.injury, days } : null }
    }
    note = `המורל עלה ב-${give.morale}, והפציעות התקצרו ב-${give.heal} ימים${healed ? `. חזרו לכשירות: ${healed}` : ''}.`
  }
  const { risk } = CAMP_LEVELS.find((l) => l.id === level)
  const next = rollInjuries({ ...career, players, training }, 'camp', (p) => (p.clubId === career.clubId ? risk : 0))
  return { next, note, drain: give.drain ?? 0 }
}

// נקרא בסוף שבוע המחנה, אחרי ההתאוששות. before = הקריירה באותו שבוע.
export function campFatigue(career, before) {
  const drain = prepNow(before)?.camp?.drain
  if (!drain) return career
  const players = { ...career.players }
  for (const p of Object.values(players)) {
    // מי שלא היה במחנה, כי הצטרף אחריו או היה פצוע, לא מתעייף
    if (p.clubId === career.clubId && !p.injury && before.players[p.id]?.clubId === career.clubId && !before.players[p.id].injury) players[p.id] = { ...p, stamina: Math.max(20, p.stamina - drain) }
  }
  return { ...career, players }
}
