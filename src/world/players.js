import { NAME_POOLS } from '../data/namePools.js'
import { ATTRS, overallOf } from '../data/positions.js'
import { clamp } from './rng.js'
import { foreignCap, isForeign } from './squads.js'

const BIAS = {
  GK: { swim: -14, shoot: -32, def: 5, pass: -2, str: 2 },
  CF: { swim: -7, shoot: 3, def: -5, pass: -2, str: 8 },
  CB: { swim: -1, shoot: -6, def: 6, pass: -3, str: 5 },
  LW: { swim: 6, shoot: 2, def: -3, pass: 0, str: -7 },
  RW: { swim: 6, shoot: 2, def: -3, pass: 0, str: -7 },
  LD: { swim: 2, shoot: 4, def: -2, pass: 3, str: -6 },
  RD: { swim: 2, shoot: 4, def: -2, pass: 3, str: -6 },
}

const NATIONS = Object.keys(NAME_POOLS)

// 15 שחקני השדה בסגל חדש. 6 הראשונים הם הפותחים.
const EACH = ['CF', 'CB', 'LW', 'RW', 'LD', 'RD']
export const FIELD_TEMPLATE = [...EACH, ...EACH, 'CB', 'LD', 'RD']
const roundTo = (v, step) => Math.round(v / step) * step

// רמת השחקן הממוצעת במועדון לפי היוקרה שלו
export const levelOf = (prestige) => 39 + prestige * 0.43

export const emptySeason = () => ({ apps: 0, goals: 0, assists: 0, saves: 0, exclusions: 0 })

// שווי בשוק ושכר שבועי
export function priceOf({ overall, potential, age }) {
  const ageFactor = age < 24 ? 1.35 : age < 29 ? 1.15 : age < 32 ? 0.8 : 0.45
  return {
    value: roundTo(Math.pow(overall / 50, 7) * 12000 * ageFactor * (1 + (potential - overall) / 40), 500),
    salary: roundTo(Math.pow(overall / 50, 4) * 450, 10),
  }
}

function pickName(rng, club, used, local) {
  const foreign = !local && rng.chance(0.06 + club.prestige / 700)
  const nationality = foreign ? rng.pick(NATIONS.filter((n) => n !== club.leagueId)) : club.leagueId
  const pool = NAME_POOLS[nationality]
  let name
  do name = `${rng.pick(pool.first)} ${rng.pick(pool.last)}`
  while (used.has(name))
  used.add(name)
  return { name, nationality }
}

// base = רמה כללית רצויה. growth = כמה נקודות פוטנציאל מעל הדירוג הנוכחי. local = בלי זרים.
export function createPlayer(rng, { id, club, position, number, age, base, growth, used, local = false }) {
  const { name, nationality } = pickName(rng, club, used, local)
  const attrs = {}
  for (const key of ATTRS) attrs[key] = Math.round(clamp(base + BIAS[position][key] + rng.gauss() * 4, 8, 99))
  const overall = overallOf(attrs, position)
  const potential = Math.round(clamp(overall + growth, overall, 99))
  return {
    id,
    clubId: club.id,
    number,
    name,
    age,
    nationality,
    position,
    overall,
    potential,
    startOverall: overall, // הדירוג בפתיחת העונה, להצגת ההתקדמות
    ...priceOf({ overall, potential, age }),
    stamina: rng.int(94, 100),
    morale: rng.int(60, 80),
    attrs,
    ratings: [],
    season: emptySeason(),
  }
}

export function generateRoster(club, rng) {
  const used = new Set()
  let foreigners = 0
  const make = (position, number, depth) => {
    const age = Math.round(clamp(25.5 + rng.gauss() * 4.8, 17, 36))
    const youth = age < 22 ? (22 - age) * 1.6 : 0
    const player = createPlayer(rng, {
      id: `${club.id}-p${number}`,
      club,
      position,
      number,
      age,
      base: levelOf(club.prestige) + rng.gauss() * 3.5 + (depth === 0 ? 3 : -3) - youth,
      growth: age < 28 ? (28 - age) * rng.range(0.4, 1.7) : 0,
      used,
      local: foreigners >= foreignCap(club), // המכסה מלאה: מכאן רק מקומיים
    })
    if (isForeign(player, club)) foreigners++
    return player
  }
  // כמו בכדורמים: כובעים 1 ו-13 לשוערים, 2-12 ו-14 ואילך לשחקני שדה
  const field = FIELD_TEMPLATE.map((pos, i) => make(pos, i < 11 ? i + 2 : i + 3, i < 6 ? 0 : 1))
  return [make('GK', 1, 0), ...field, make('GK', 13, 1)]
}

// מספר הכובע הפנוי הנמוך ביותר
export function freeNumber(squad, position) {
  const taken = new Set(squad.map((p) => p.number))
  for (const n of position === 'GK' ? [1, 13] : []) if (!taken.has(n)) return n
  let n = 2
  while (taken.has(n) || n === 13) n++
  return n
}

// שחקן צעיר שממלא מקום בסגל של מועדון (AI, או השלמת סגל)
export function createProspect(rng, { id, club, position, squad, age = rng.int(18, 21) }) {
  return createPlayer(rng, {
    id,
    club,
    position,
    number: freeNumber(squad, position),
    age,
    base: levelOf(club.prestige) - 8 + (age - 19) * 1.5 + rng.gauss() * 3,
    growth: rng.range(4, 15),
    used: new Set(squad.map((p) => p.name)),
    local: true,
  })
}

// שינוי תכונות עם חישוב מחדש של הדירוג. הפוטנציאל אף פעם לא נמוך מהדירוג.
export function withAttrs(p, attrs) {
  const clean = Object.fromEntries(ATTRS.map((k) => [k, Math.round(clamp(attrs[k], 8, 99) * 100) / 100]))
  const overall = overallOf(clean, p.position)
  return { ...p, attrs: clean, overall, potential: Math.max(p.potential, overall) }
}
