import { NAME_POOLS } from '../data/namePools.js'
import { MAX_LEFTIES, NATURAL, createPhysique } from '../data/physique.js'
import { WEIGHTS, attrsOf, overallOf } from '../data/positions.js'
import { WEEK_SHARE } from './calendar.js'
import { startTraits } from './experience.js'
import { OPENING_SHARPNESS } from './condition.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { foreignCap, isForeign } from './squads.js'

const WING = { speed: 6, endurance: 3, strength: -6, power: 0, technique: 3, passing: 0, marking: -2, blocking: -4, composure: 0 }
const DRIVER = { speed: 2, endurance: 1, strength: -4, power: 5, technique: 2, passing: 3, marking: -2, blocking: -1, composure: 0 }
export const BIAS = {
  GK: { reflexes: 3, angles: 2, reach: 2, oneOnOne: 1, outlet: -3, composure: 0 },
  CF: { speed: -7, endurance: -3, strength: 8, power: 2, technique: 3, passing: -2, marking: -5, blocking: -4, composure: 0 },
  CB: { speed: -2, endurance: 1, strength: 6, power: -4, technique: -5, passing: -3, marking: 6, blocking: 5, composure: 1 },
  LW: WING,
  RW: WING,
  LD: DRIVER,
  RD: DRIVER,
}

const NATIONS = Object.keys(NAME_POOLS)

// 15 שחקני השדה בסגל חדש. 6 הראשונים הם הפותחים.
const EACH = ['CF', 'CB', 'LW', 'RW', 'LD', 'RD']
export const FIELD_TEMPLATE = [...EACH, ...EACH, 'CB', 'LD', 'RD']
export const roundTo = (v, step) => Math.round(v / step) * step

// רמת השחקן הממוצעת במועדון לפי היוקרה שלו
export const levelOf = (prestige) => 39 + prestige * 0.43

export const emptySeason = () => ({ apps: 0, goals: 0, assists: 0, saves: 0, exclusions: 0 })

// שכר שבועי לשחקן בדירוג 50
export const WAGE_BASE = 450 * WEEK_SHARE

// שווי בשוק ושכר שבועי
export function priceOf({ overall, potential, age }) {
  const ageFactor = age < 24 ? 1.35 : age < 29 ? 1.15 : age < 32 ? 0.8 : 0.45
  return {
    value: roundTo(Math.pow(overall / 50, 7) * 12000 * ageFactor * (1 + (potential - overall) / 40), 500),
    salary: roundTo(Math.pow(overall / 50, 4) * WAGE_BASE, 10),
  }
}

// ---------- סטטיסטיקת קריירה ----------

// p.past = [הופעות, שערים, הצלות] במשחקים רשמיים של הבוגרים, רק מעונות שהסתיימו. חסר = אין עדיין.
// העונה הנוכחית נשארת ב-season, ונכנסת ל-past פעם אחת, כשהיא מתאפסת.
// marks קיים רק אצל שחקן נוער, ואצלו עונת הבוגרים נמצאת ב-elsewhere.
const seniorSeason = (p) => (p.marks ? p.elsewhere?.season : p.season) ?? emptySeason()
export function careerStats(p) {
  const [apps, goals, saves] = p.past ?? [0, 0, 0]
  const now = seniorSeason(p)
  return { apps: apps + now.apps, goals: goals + now.goals, saves: saves + now.saves }
}

// מחליף בין הסטטיסטיקה של הנוער לזו של הבוגרים, ושומר את השנייה בצד
export const switchLevel = ({ season, ratings, elsewhere }) => ({ ...(elsewhere ?? { season: emptySeason(), ratings: [] }), elsewhere: { season, ratings } })

// עונה חדשה: הסטטיסטיקה מתאפסת, גם זו של הרמה השנייה, ומה שנצבר בבוגרים עובר לקריירה
export function resetSeason(p) {
  const { apps, goals, saves } = careerStats(p)
  const next = { ...p, season: emptySeason(), ratings: [], ...(apps > 0 && { past: [apps, goals, saves] }) }
  delete next.elsewhere
  return next
}

// ---------- חוזה ----------

// contract = כמה עונות נשארו בחוזה הבוגרים, כולל הנוכחית. 1 = עונה אחרונה, 0 = אין חוזה.
// השכר נקבע בחתימה ולא משתנה עד החוזה הבא.
export const MAX_YEARS = 4
export const CONTRACT_AGE = 19 // עד אז מי שגדל בנוער משחק בלי חוזה ובלי שכר
export const AUTO_YEARS = 2 // ובגיל 19 הוא חותם לבד על חוזה ראשון באורך הזה
export const isUnsigned = (p) => !p.contract
export const isLastSeason = (p) => p.contract === 1

// סיכוי לכל אורך חוזה בעולם חדש, לפי גיל. בסך הכול כ-22% מהשחקנים נמצאים בעונתם האחרונה.
const YEARS_BY_AGE = [
  [23, [15, 25, 32, 28]],
  [30, [22, 30, 28, 20]],
  [99, [45, 55, 0, 0]],
]
export function startContract(rng, age, max = MAX_YEARS) {
  const weights = YEARS_BY_AGE.find(([to]) => age <= to)[1]
  return rng.weighted([1, 2, 3, 4].slice(0, max), (years) => weights[years - 1])
}
export const withStartContract = (seed, p) => ({ ...p, contract: startContract(createRng(hashSeed(seed, 'contract', p.id)), p.age) })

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

// הדגש הטבעי של הלאום, אחרי קיזוז ההשפעה שלו על הדירוג הכללי בעמדה
function naturalBias(nationality, position) {
  const natural = NATURAL[nationality]
  if (!natural || position === 'GK') return () => 0
  const shift = Object.entries(natural).reduce((s, [key, v]) => s + v * WEIGHTS[position][key], 0)
  return (key) => (natural[key] ?? 0) - shift
}

const leftiesIn = (squad) => squad.filter((p) => p.hand === 'left').length

// base = רמה כללית רצויה. growth = כמה נקודות פוטנציאל מעל הדירוג הנוכחי. local = בלי זרים.
export function createPlayer(rng, { id, club, position, number, age, base, growth, used, local = false, canBeLefty }) {
  const { name, nationality } = pickName(rng, club, used, local)
  const physique = createPhysique(rng, { nationality, position, canBeLefty })
  const natural = naturalBias(nationality, position)
  const attrs = {}
  for (const key of attrsOf(position)) attrs[key] = Math.round(clamp(base + BIAS[position][key] + natural(key) + rng.gauss() * 4, 8, 99))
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
    ...physique,
    overall,
    potential,
    startOverall: overall, // הדירוג בפתיחת העונה, להצגת ההתקדמות
    ...startTraits({ id, name, age, overall }),
    ...priceOf({ overall, potential, age }),
    contract: 0, // בלי חוזה בוגרים. סגלי הבוגרים מקבלים אותו אחרי היצירה.
    stamina: rng.int(94, 100),
    sharpness: OPENING_SHARPNESS,
    morale: rng.int(60, 80),
    attrs,
    injury: null, // { type, days }
    ratings: [],
    season: emptySeason(),
  }
}

export function generateRoster(club, rng) {
  const used = new Set()
  let foreigners = 0
  let lefties = 0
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
      canBeLefty: lefties < MAX_LEFTIES,
    })
    if (isForeign(player, club)) foreigners++
    if (player.hand === 'left') lefties++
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

const PROSPECT_YEARS = 3
// שחקן צעיר שממלא מקום בסגל של מועדון (AI, או השלמת סגל)
export function createProspect(rng, { id, club, position, squad, age = rng.int(18, 21), bonus = 0 }) {
  const player = createPlayer(rng, {
    id,
    club,
    position,
    number: freeNumber(squad, position),
    age,
    base: levelOf(club.prestige) - 8 + (age - 19) * 1.5 + rng.gauss() * 3,
    growth: Math.max(1, rng.range(4, 15) + bonus),
    used: new Set(squad.map((p) => p.name)),
    local: true,
    canBeLefty: leftiesIn(squad) < MAX_LEFTIES,
  })
  return { ...player, contract: PROSPECT_YEARS }
}

// שינוי תכונות עם חישוב מחדש של הדירוג. הפוטנציאל אף פעם לא נמוך מהדירוג.
export function withAttrs(p, attrs) {
  const clean = Object.fromEntries(attrsOf(p.position).map((k) => [k, Math.round(clamp(attrs[k], 8, 99) * 100) / 100]))
  const overall = overallOf(clean, p.position)
  return { ...p, attrs: clean, overall, potential: Math.max(p.potential, overall) }
}
