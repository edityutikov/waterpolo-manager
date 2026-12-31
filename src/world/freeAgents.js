import { LEAGUES } from '../data/leagues.js'
import { SLOTS } from '../data/positions.js'
import { SEASON_WEEKS, weeksLeft } from './calendar.js'
import { lockFaces } from './faces.js'
import { createPlayer, freeNumber, levelOf, priceOf, startContract, switchLevel } from './players.js'
import { createRng, hashSeed } from './rng.js'
import { SQUAD_SIZE, foreignCap, foreignCount, futureSquadOf, hasForeignRoom, isForeign, leagueClubIds, squadOf } from './squads.js'

// שחקנים בלי קבוצה: career.freeAgents[id]. שחקן רגיל עם clubId: null, בלי חוזה ובלי שכר, ו-idle: כמה שבועות הוא בלי קבוצה.

export const POOL_MAX = 60
export const IDLE_MAX = SEASON_WEEKS // אחרי עונה שלמה בלי קבוצה פורשים
const IDLE_SHARPNESS = { perWeek: 1.5, floor: 35 }
const AI_WEEKLY = 0.17 // הסיכוי שקבוצת מחשב כלשהי תחתים השבוע מישהו מהמאגר
const AI_ROOM = SQUAD_SIZE + 1

export const worth = (p) => p.overall * 0.7 + p.potential * 0.3
const byWorth = (a, b) => worth(b) - worth(a) || a.id.localeCompare(b.id)

// כל שבוע בלי קבוצה מוריד 1% מדרישת השכר, עד 35%
export const idleDiscount = (p) => Math.max(0.65, 1 - p.idle * 0.01)

// הרמה הממוצעת בליגה של המועדון. ממנה נגזר מי "בכיר" ומי מבוגרי הנוער ראוי לשוק.
export function leagueLevel(career, clubId = career.clubId) {
  const ids = leagueClubIds(career, career.clubs[clubId].leagueId)
  return levelOf(ids.reduce((s, id) => s + career.clubs[id].prestige, 0) / ids.length)
}

// פיצוי התרה: השכר המלא עד סוף העונה, ועוד חצי מהשכר של העונות הבאות
export const releaseCost = (career, p) => (p.contract ? Math.round(p.salary * (weeksLeft(career) + (p.contract - 1) * SEASON_WEEKS * 0.5)) : 0)

// בוגר נוער מגיע עם הסטטיסטיקה שלו בבוגרים, ולא עם זו של ליגת הנוער
export function toFree(p) {
  const next = { ...p, ...(p.marks && switchLevel(p)), clubId: null, contract: 0, salary: 0, idle: p.idle ?? 0 }
  delete next.marks
  delete next.elsewhere
  return next
}

// עד 60 במאגר. בוחרים לסירוגין מכל לאום, כדי שגם לקבוצות בליגות חלשות יהיה ממי לבחור.
export function capPool(list) {
  if (list.length <= POOL_MAX) return list
  const groups = new Map()
  for (const p of [...list].sort(byWorth)) groups.set(p.nationality, [...(groups.get(p.nationality) ?? []), p])
  const keep = []
  for (let i = 0; keep.length < POOL_MAX; i++) for (const group of groups.values()) if (group[i] && keep.length < POOL_MAX) keep.push(group[i])
  return keep
}
export const poolOf = (list) => Object.fromEntries(capPool(list).map((p) => [p.id, p]))

// בעולם חדש, ובשמירה שהומרה: שלושה שחקנים חופשיים מכל ליגה, קצת מתחת לרמה שלה, כדי שהשוק לא יתחיל ריק
const OPENING_PER_LEAGUE = 3
export function openingPool(seed, clubs) {
  const list = LEAGUES.flatMap(({ id: leagueId }) => {
    const rng = createRng(hashSeed(seed, 'openingPool', leagueId))
    const league = Object.values(clubs).filter((c) => c.leagueId === leagueId)
    const level = levelOf(league.reduce((s, c) => s + c.prestige, 0) / league.length)
    const used = new Set()
    return Array.from({ length: OPENING_PER_LEAGUE }, (_, i) => {
      const age = rng.int(21, 33)
      const base = level + rng.range(-8, 1)
      return toFree(createPlayer(rng, { id: `f-${leagueId}-${i + 1}`, club: league[0], position: rng.pick(SLOTS), number: i + 2, age, base, growth: age < 28 ? rng.range(1, 6) : 0, used, local: true, canBeLefty: true }))
    })
  })
  return poolOf(list)
}

export const addFree = (career, players) => ({ ...career, freeAgents: poolOf([...Object.values(career.freeAgents), ...players.map(toFree)]) })

// שחקן מהמאגר בתנאים של הקבוצה שהחתימה אותו
export function joinClub(player, clubId, squad, { salary = priceOf(player).salary, contract }) {
  const next = { ...player, clubId, salary, contract, number: freeNumber(squad, player.position) }
  delete next.idle
  return next
}

const inRange = (club, p, [low, high]) => {
  const gap = p.overall - levelOf(club.prestige)
  return gap >= low && gap <= high
}
// לקבוצת מחשב יש מקום לשחקן נוסף עכשיו, בלי לפגוע בהעברות שכבר סיכמה
const hasRoom = (career, club, p) =>
  Math.max(squadOf(career, club.id).length, futureSquadOf(career, club.id).length) < AI_ROOM && hasForeignRoom(career, club, p)

// שבוע במאגר: כושר המשחק יורד, הפציעות מחלימות, ולפעמים קבוצת מחשב מחתימה מישהו
export function freeWeek(career) {
  const agents = {}
  for (const [id, p] of Object.entries(career.freeAgents)) {
    const injury = p.injury && p.injury.days > 7 ? { ...p.injury, days: p.injury.days - 7 } : null
    agents[id] = { ...p, idle: p.idle + 1, stamina: 100, injury, sharpness: Math.min(p.sharpness, Math.max(IDLE_SHARPNESS.floor, p.sharpness - IDLE_SHARPNESS.perWeek)) }
  }
  const next = { ...career, freeAgents: agents }
  const rng = createRng(hashSeed(career.seed, career.year, career.date, 'freeAgents'))
  const list = Object.values(agents)
  if (!list.length || !rng.chance(AI_WEEKLY)) return next
  const player = rng.pick(list)
  const buyers = Object.values(career.clubs).filter((club) => {
    return club.id !== career.clubId && inRange(club, player, [-4, 8]) && hasRoom(career, club, player)
  })
  if (!buyers.length) return next
  const club = rng.pick(buyers)
  delete agents[player.id]
  return lockFaces({ ...next, players: { ...career.players, [player.id]: joinClub(player, club.id, squadOf(career, club.id), { contract: rng.int(1, 2) }) } }, [player.id])
}

// ---------- בוגרי הנוער שלא הוחתמו ----------

const GRADUATE_GAP = 8 // כמה מתחת לרמת הליגה עוד נחשב שחקן ראוי

export const isWorthy = (career, p) => p.overall >= leagueLevel(career) - GRADUATE_GAP || p.potential >= leagueLevel(career)

// ראוי: קבוצת מחשב שהוא משפר אותה בעמדה מחתימה אותו, ואחרת הוא עובר לשוק החופשיים. מתחת לסף הוא פורש.
export function placeGraduate(career, player) {
  if (!isWorthy(career, player)) return { next: career, fate: 'retired' }
  const rng = createRng(hashSeed(career.seed, career.year, 'graduate', player.id))
  const buyers = Object.values(career.clubs).filter((club) => {
    if (club.id === career.clubId || !inRange(club, player, [-9, 8])) return false
    return squadOf(career, club.id).some((p) => p.position === player.position && worth(p) < worth(player)) && hasRoom(career, club, player)
  })
  if (!buyers.length || !rng.chance(0.5)) return { next: addFree(career, [player]), fate: 'free' }
  const home = buyers.filter((c) => c.leagueId === career.clubs[career.clubId].leagueId)
  const club = rng.pick(home.length ? home : buyers)
  const signed = joinClub(toFree(player), club.id, squadOf(career, club.id), { contract: 4 })
  return { next: lockFaces({ ...career, players: { ...career.players, [player.id]: signed } }, [player.id]), fate: 'signed', club }
}

// במעבר עונה: קבוצת מחשב שחסר לה שחקן בעמדה מחפשת קודם במאגר. השחקן שנמצא יוצא ממנו.
export function hireFromPool(pool, club, squad, position, rng) {
  if (!rng.chance(0.4)) return null
  const best = pool.filter((p) => p.position === position && inRange(club, p, [-6, 8]) && (!isForeign(p, club) || foreignCount(squad, club) < foreignCap(club))).sort(byWorth)[0]
  if (!best) return null
  pool.splice(pool.indexOf(best), 1)
  return joinClub(best, club.id, squad, { contract: startContract(rng, best.age, 3) })
}

