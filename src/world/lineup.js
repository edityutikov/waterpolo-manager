import { FIELD_SLOTS, SLOTS, positionFit } from '../data/positions.js'

const readiness = (p) => 0.75 + 0.25 * Math.min(1, p.stamina / 80)
const BENCH_FIELD = 7 // בספסל: 7 שחקני שדה ושוער מחליף אחד

export const slotScore = (player, slot) => player.overall * positionFit(player.position, slot) * readiness(player)
const ownScore = (p) => slotScore(p, p.position)
const isKeeper = (p) => p.position === 'GK'
export const lineupIds = (lineup) => [...SLOTS.map((s) => lineup.starters[s]), ...lineup.bench]

// 15 הרשומים למשחק מתוך הסגל
export function matchSquad(players, lineup) {
  const ids = new Set(lineupIds(lineup))
  return players.filter((p) => ids.has(p.id))
}

// הרכב: { starters: {GK: id, CF: id, ...}, bench: [7 שחקני שדה ושוער מחליף] }
// keep: שיבוצים קיימים שנשמרים, והשאר מושלם מהטובים שנותרו
export function autoLineup(players, keep = { starters: {}, bench: [] }) {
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

// אחרי שינוי בסגל: מי שעזב מוחלף, השאר נשארים במקומם
export const repairLineup = (lineup, players) => (isValidLineup(lineup, players) ? lineup : autoLineup(players, lineup))

export function isValidLineup(lineup, players) {
  if (!lineup?.starters || !Array.isArray(lineup.bench) || lineup.bench.length !== BENCH_FIELD + 1) return false
  const byId = new Map(players.map((p) => [p.id, p]))
  const ids = lineupIds(lineup)
  if (new Set(ids).size !== ids.length || !ids.every((id) => byId.has(id))) return false
  if (lineup.bench.filter((id) => isKeeper(byId.get(id))).length !== 1) return false
  return SLOTS.every((s) => positionFit(byId.get(lineup.starters[s]).position, s) > 0)
}

// החלפת מקומות בין שני שחקנים, כולל מי שמחוץ לטופס המשחק. מחזיר null אם ההחלפה לא חוקית או לא משנה דבר.
export function swapPlayers(lineup, idA, idB, players) {
  const current = lineupIds(lineup)
  if (!current.includes(idA) && !current.includes(idB)) return null
  const swap = (id) => (id === idA ? idB : id === idB ? idA : id)
  const next = {
    starters: Object.fromEntries(SLOTS.map((s) => [s, swap(lineup.starters[s])])),
    bench: lineup.bench.map(swap),
  }
  return isValidLineup(next, players) ? next : null
}

// חוזק הקבוצה עבור הסימולציה המהירה ותצוגה מקדימה
export function teamStrength(players, lineup) {
  const byId = Object.fromEntries(players.map((p) => [p.id, p]))
  const field = FIELD_SLOTS.map((slot) => {
    const p = byId[lineup.starters[slot]]
    return { a: p.attrs, k: positionFit(p.position, slot) * readiness(p) }
  })
  const bench = lineup.bench.map((id) => byId[id]).filter((p) => !isKeeper(p))
  const benchAvg = bench.reduce((s, p) => s + p.overall, 0) / Math.max(1, bench.length)
  const avg = (fn) => field.reduce((s, f) => s + fn(f.a) * f.k, 0) / field.length
  const attack = avg((a) => a.shoot * 0.4 + a.pass * 0.25 + a.swim * 0.2 + a.str * 0.15) * 0.8 + benchAvg * 0.2
  const defense = avg((a) => a.def * 0.55 + a.swim * 0.25 + a.str * 0.2) * 0.8 + benchAvg * 0.2
  const keeper = byId[lineup.starters.GK].attrs.def
  return { attack, defense, keeper, overall: Math.round(attack * 0.4 + defense * 0.35 + keeper * 0.25) }
}
