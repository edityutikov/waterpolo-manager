import { BODY_EFFECT, bodyOf, massOf, tallOf } from '../data/physique.js'
import { FIELD_SLOTS, SLOTS, positionFit, slotFit } from '../data/positions.js'
import { sharpFactor } from './condition.js'
import { DOUBT_FORM, canPlay, isDoubtful, isFit } from './squads.js'

const readiness = (p) => (0.75 + 0.25 * Math.min(1, p.stamina / 80)) * sharpFactor(p.sharpness) * (p.injury ? DOUBT_FORM : 1)
const BENCH_FIELD = 7 // בספסל: 7 שחקני שדה ושוער מחליף אחד

export const slotScore = (player, slot) => player.overall * slotFit(player, slot) * readiness(player)
const ownScore = (p) => slotScore(p, p.position)
const isKeeper = (p) => p.position === 'GK'
const fits = (p, slot) => Boolean(p) && positionFit(p.position, slot) > 0

// מי שאפשר לרשום: הכשירים, ומי שבספק והמאמן בחר לשבץ (chosen)
const available = (players, chosen) => players.filter((p) => isFit(p) || (canPlay(p) && chosen.has(p.id)))

// ספסל מלא: 7 שחקני שדה ושוער. עם פצועים הוא מתקצר לפי מספר הזמינים.
function benchSize(players) {
  const keepers = players.filter(isKeeper).length
  const field = players.length - keepers
  return { field: Math.min(BENCH_FIELD, field - FIELD_SLOTS.length), keepers: Math.min(1, keepers - 1) }
}
export const lineupIds = (lineup) => [...SLOTS.map((s) => lineup.starters[s]).filter(Boolean), ...lineup.bench]

// משבצת שהמאמן רוקן היא null, והיא נשארת ריקה עד שהוא ממלא אותה. משבצת חסרה (undefined) מתמלאת לבד.
export const emptySlots = (lineup) => SLOTS.filter((s) => lineup.starters[s] === null)

// למאמן בלי מועדון
export const emptyLineup = () => ({ starters: Object.fromEntries(SLOTS.map((s) => [s, null])), bench: [] })

// מספיק כשירים כדי לעלות למים
export function canField(players) {
  const size = benchSize(players.filter(isFit))
  return size.keepers >= 0 && size.field >= 0
}

// עד 15 הרשומים למשחק מתוך הסגל
export function matchSquad(players, lineup) {
  const ids = new Set(lineupIds(lineup))
  return players.filter((p) => ids.has(p.id))
}

// הרכב: { starters: {GK: id, CF: id, ...}, bench: [7 שחקני שדה ושוער מחליף] }. פצועים לא נכנסים,
// ומי שבספק נכנס רק אם הוא כבר ב-keep.
// keep: שיבוצים קיימים שנשמרים, והשאר מושלם מהטובים שנותרו
export function autoLineup(squad, keep = { starters: {}, bench: [] }) {
  const players = available(squad, new Set([...Object.values(keep.starters), ...keep.bench]))
  const byId = new Map(players.map((p) => [p.id, p]))
  const free = new Set(players)
  const starters = {}
  for (const slot of SLOTS) {
    const p = byId.get(keep.starters[slot])
    if (!p) continue
    starters[slot] = p.id
    free.delete(p)
  }
  const pairs = []
  for (const slot of SLOTS) for (const p of players) pairs.push({ slot, p, score: slotScore(p, slot) })
  pairs.sort((a, b) => b.score - a.score)
  // קודם עמדות טבעיות, ואז השלמה מהטובים שנותרו
  for (const natural of [true, false]) {
    for (const { slot, p, score } of pairs) {
      if (starters[slot] || !free.has(p) || score === 0) continue
      if (natural && p.position !== slot) continue
      starters[slot] = p.id
      free.delete(p)
    }
  }
  const kept = keep.bench.map((id) => byId.get(id)).filter((p) => p && free.has(p))
  const rest = [...free].filter((p) => !kept.includes(p)).sort((a, b) => ownScore(b) - ownScore(a))
  const pool = [...kept, ...rest]
  const bench = [...pool.filter((p) => !isKeeper(p)).slice(0, BENCH_FIELD), ...pool.filter(isKeeper).slice(0, 1)]
  return { starters, bench: bench.map((p) => p.id) }
}

// הרכב לא גמור: מי שעזב או נפצע פשוט יורד ממנו, ושום משבצת לא מתמלאת לבד
function cleanDraft(lineup, players) {
  const ids = new Set(available(players, new Set(lineupIds(lineup))).map((p) => p.id))
  return {
    starters: Object.fromEntries(SLOTS.map((s) => [s, ids.has(lineup.starters[s]) ? lineup.starters[s] : null])),
    bench: lineup.bench.filter((id) => ids.has(id)),
  }
}

// אחרי שינוי בסגל או בכשירות: מי שעזב או נפצע מוחלף, ומקום שהתפנה בספסל מתמלא
export function repairLineup(lineup, players) {
  if (lineup?.starters && emptySlots(lineup).length) return cleanDraft(lineup, players)
  return isValidLineup(lineup, players) ? lineup : autoLineup(players, lineup)
}

// ---------- ניקוי ההרכב ושיבוץ מחדש ----------

// שבע המשבצות מתרוקנות והספסל נשאר
export const clearStarters = (lineup) => ({ ...lineup, starters: Object.fromEntries(SLOTS.map((s) => [s, null])) })

// הרכב מלא להשוואות ולתצוגה, גם כשיש בו משבצות ריקות
export const fullLineup = (lineup, players) =>
  emptySlots(lineup).length ? autoLineup(players, { ...lineup, starters: Object.fromEntries(Object.entries(lineup.starters).filter(([, id]) => id)) }) : lineup

function isValidDraft(lineup, players) {
  const ids = lineupIds(lineup)
  const byId = new Map(available(players, new Set(ids)).map((p) => [p.id, p]))
  const bench = lineup.bench.map((id) => byId.get(id))
  return (
    new Set(ids).size === ids.length && ids.every((id) => byId.has(id)) &&
    bench.filter(isKeeper).length <= 1 && bench.filter((p) => !isKeeper(p)).length <= BENCH_FIELD &&
    SLOTS.every((s) => lineup.starters[s] === null || fits(byId.get(lineup.starters[s]), s))
  )
}

// הרכב שמותר לשמור: מלא וחוקי, או כזה שחסרות בו משבצות
export const isLegalLineup = (lineup, players) =>
  Boolean(lineup?.starters) && Array.isArray(lineup.bench) && (emptySlots(lineup).length ? isValidDraft(lineup, players) : isValidLineup(lineup, players))

// שיבוץ במשבצת ריקה, מהספסל, מחוץ לטופס או ממשבצת אחרת. null = אי אפשר.
// כשהמשבצת האחרונה מתמלאת הספסל מושלם מהטובים שנותרו.
export function placePlayer(lineup, slot, id, players) {
  if (lineup.starters[slot] !== null) return null
  const starters = Object.fromEntries(SLOTS.map((s) => [s, s === slot ? id : lineup.starters[s] === id ? null : lineup.starters[s]]))
  const next = { starters, bench: lineup.bench.filter((x) => x !== id) }
  if (emptySlots(next).length) return isValidDraft(next, players) ? next : null
  if (!isValidDraft(next, players)) return null
  const full = autoLineup(players, next)
  return isValidLineup(full, players) ? full : null
}

// מועד חדש: מי שעדיין פצוע יוצא מהטופס, גם אם שובץ בספק. להמשיך איתו זו החלטה חדשה בכל משחק.
export function healthyLineup(lineup, players) {
  const hurt = new Set(players.filter((p) => !isFit(p)).map((p) => p.id))
  return repairLineup(
    {
      starters: Object.fromEntries(Object.entries(lineup.starters).filter(([, id]) => id === null || !hurt.has(id))),
      bench: lineup.bench.filter((id) => !hurt.has(id)),
    },
    players,
  )
}

export function isValidLineup(lineup, players) {
  if (!lineup?.starters || !Array.isArray(lineup.bench)) return false
  const ids = lineupIds(lineup)
  const byId = new Map(available(players, new Set(ids)).map((p) => [p.id, p]))
  const size = benchSize([...byId.values()])
  if (lineup.bench.length !== size.field + size.keepers) return false
  if (new Set(ids).size !== ids.length || !ids.every((id) => byId.has(id))) return false
  if (lineup.bench.filter((id) => isKeeper(byId.get(id))).length !== size.keepers) return false
  return SLOTS.every((s) => fits(byId.get(lineup.starters[s]), s))
}

// החלפת מקומות בין שני שחקנים, כולל מי שמחוץ לטופס המשחק. מחזיר null אם ההחלפה לא חוקית או לא משנה דבר.
export function swapPlayers(lineup, idA, idB, players) {
  const current = lineupIds(lineup)
  if (!current.includes(idA) && !current.includes(idB)) return null
  const swap = (id) => (id === null ? null : id === idA ? idB : id === idB ? idA : id)
  const next = {
    starters: Object.fromEntries(SLOTS.map((s) => [s, swap(lineup.starters[s])])),
    bench: lineup.bench.map(swap),
  }
  if (isLegalLineup(next, players)) return next
  if (emptySlots(next).length) return null
  // שחקן בספק מצטרף לספסל קצר: מי שפינה לו את המקום נשאר רשום
  if (!players.some((p) => (p.id === idA || p.id === idB) && isDoubtful(p))) return null
  const filled = autoLineup(players, next)
  return isValidLineup(filled, players) && lineupIds(next).every((id) => lineupIds(filled).includes(id)) ? filled : null
}

// התכונות אחרי השפעת הגוף, בקירוב לנוסחאות של המנוע המלא
function withBody(p) {
  const body = bodyOf(p)
  const mass = massOf(body)
  return {
    ...p.attrs,
    strength: p.attrs.strength + mass * BODY_EFFECT.duel,
    speed: p.attrs.speed - mass * 4,
    endurance: p.attrs.endurance - mass * 6,
    blocking: p.attrs.blocking + tallOf(body) * BODY_EFFECT.block,
  }
}

function keeperLevel(p) {
  const a = p.attrs
  return a.reflexes * 0.32 + a.angles * 0.26 + a.reach * 0.14 + a.oneOnOne * 0.23 + a.composure * 0.05 + tallOf(bodyOf(p)) * 1.5
}

// חוזק הקבוצה עבור הסימולציה המהירה ותצוגה מקדימה
export function teamStrength(players, lineup) {
  const byId = Object.fromEntries(players.map((p) => [p.id, p]))
  const field = FIELD_SLOTS.map((slot) => {
    const p = byId[lineup.starters[slot]]
    return { a: withBody(p), k: slotFit(p, slot) * readiness(p) }
  })
  const bench = lineup.bench.map((id) => byId[id]).filter((p) => !isKeeper(p))
  const benchAvg = bench.reduce((s, p) => s + p.overall, 0) / Math.max(1, bench.length)
  const avg = (fn) => field.reduce((s, f) => s + fn(f.a) * f.k, 0) / field.length
  const attack = avg((a) => a.power * 0.18 + a.technique * 0.22 + a.passing * 0.23 + a.speed * 0.13 + a.endurance * 0.05 + a.strength * 0.14 + a.composure * 0.05) * 0.8 + benchAvg * 0.2
  const defense = avg((a) => a.marking * 0.32 + a.blocking * 0.22 + a.speed * 0.14 + a.endurance * 0.07 + a.strength * 0.2 + a.composure * 0.05) * 0.8 + benchAvg * 0.2
  const goalie = byId[lineup.starters.GK]
  const keeper = keeperLevel(goalie) * sharpFactor(goalie.sharpness)
  return { attack, defense, keeper, overall: Math.round(attack * 0.4 + defense * 0.35 + keeper * 0.25) }
}
