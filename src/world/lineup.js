import { FIELD_SLOTS, SLOTS, positionFit } from '../data/positions.js'

const readiness = (p) => 0.75 + 0.25 * Math.min(1, p.stamina / 80)

export const slotScore = (player, slot) => player.overall * positionFit(player.position, slot) * readiness(player)

// הרכב: { starters: {GK: id, CF: id, ...}, bench: [6 ids] }
export function autoLineup(players) {
  const free = new Set(players)
  const starters = {}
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
  const bench = [...free].sort((a, b) => b.overall - a.overall).map((p) => p.id)
  return { starters, bench }
}

export function isValidLineup(lineup, players) {
  if (!lineup?.starters || !Array.isArray(lineup.bench)) return false
  const byId = Object.fromEntries(players.map((p) => [p.id, p]))
  const ids = [...SLOTS.map((s) => lineup.starters[s]), ...lineup.bench]
  if (ids.length !== players.length || new Set(ids).size !== ids.length) return false
  if (!ids.every((id) => byId[id])) return false
  return SLOTS.every((s) => positionFit(byId[lineup.starters[s]].position, s) > 0)
}

// החלפת מקומות בין שני שחקנים. מחזיר null אם ההחלפה לא חוקית (שוער מול שחקן שדה).
export function swapPlayers(lineup, idA, idB, players) {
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
  const bench = lineup.bench.map((id) => byId[id]).filter((p) => p.position !== 'GK')
  const benchAvg = bench.reduce((s, p) => s + p.overall, 0) / Math.max(1, bench.length)
  const avg = (fn) => field.reduce((s, f) => s + fn(f.a) * f.k, 0) / field.length
  const attack = avg((a) => a.shoot * 0.4 + a.pass * 0.25 + a.swim * 0.2 + a.str * 0.15) * 0.8 + benchAvg * 0.2
  const defense = avg((a) => a.def * 0.55 + a.swim * 0.25 + a.str * 0.2) * 0.8 + benchAvg * 0.2
  const keeper = byId[lineup.starters.GK].attrs.def
  return { attack, defense, keeper, overall: Math.round(attack * 0.4 + defense * 0.35 + keeper * 0.25) }
}
