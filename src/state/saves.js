import { CLUBS } from '../data/clubs.js'
import { ATTACK_TACTICS, DEFENSE_TACTICS, INTENSITIES } from '../data/labels.js'
import { LEAGUES } from '../data/leagues.js'
import { ATTRS, SLOTS } from '../data/positions.js'
import { SAVE_VERSION, squadOf } from '../world/generateWorld.js'
import { isValidLineup } from '../world/lineup.js'
import { ROUNDS } from '../world/schedule.js'

export const SLOT_IDS = [1, 2, 3]
const keyOf = (slot) => `waterpolo-manager:save:${slot}`

const HEX = /^#[0-9a-f]{6}$/i
const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max
const isNum = (v, min, max) => Number.isFinite(v) && v >= min && v <= max
const isText = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
const has = (list, id) => list.some((x) => x.id === id)

function validPlayer(p, id, clubs) {
  return (
    isObject(p) && p.id === id && Object.hasOwn(clubs, p.clubId) && isText(p.name, 60) && isInt(p.number, 1, 13) &&
    has(LEAGUES, p.nationality) && SLOTS.includes(p.position) && isInt(p.age, 15, 50) &&
    ['overall', 'potential'].every((k) => isNum(p[k], 1, 99)) &&
    ['stamina', 'morale'].every((k) => isNum(p[k], 0, 100)) &&
    ['salary', 'value'].every((k) => isNum(p[k], 0, 1e10)) &&
    isObject(p.attrs) && ATTRS.every((k) => isNum(p.attrs[k], 1, 99)) &&
    Array.isArray(p.ratings) && p.ratings.length <= 5 && p.ratings.every((r) => isNum(r, 0, 10)) &&
    isObject(p.season) && ['apps', 'goals', 'assists', 'saves', 'exclusions'].every((k) => isInt(p.season[k], 0, 1e5))
  )
}

function validFixture(f, clubs) {
  const goals = (v) => isInt(v, 0, 200)
  return (
    isObject(f) && isText(f.id, 40) && isInt(f.round, 0, ROUNDS - 1) && has(LEAGUES, f.leagueId) &&
    Object.hasOwn(clubs, f.home) && Object.hasOwn(clubs, f.away) &&
    (f.result === null ||
      (isObject(f.result) && goals(f.result.home) && goals(f.result.away) && Array.isArray(f.result.quarters) &&
        f.result.quarters.length === 4 && f.result.quarters.every((q) => Array.isArray(q) && q.length === 2 && q.every(goals))))
  )
}

// בדיקה מלאה של קובץ מיובא: כל מה שהמסכים והמנוע נשענים עליו
export function validateCareer(c) {
  const fail = () => {
    throw new Error('הקובץ אינו שמירה תקינה של המשחק')
  }
  if (!isObject(c)) fail()
  if (c.version !== SAVE_VERSION) throw new Error('השמירה נוצרה בגרסה אחרת של המשחק')
  if (!isObject(c.clubs) || !isObject(c.players) || !Array.isArray(c.fixtures) || !isObject(c.tactics)) fail()
  if (!isText(c.managerName, 40) || !isText(c.season, 10) || !isInt(c.round, 0, ROUNDS) || !isInt(c.seed, 0, 2 ** 32)) fail()

  if (Object.keys(c.clubs).length !== CLUBS.length || !Object.hasOwn(c.clubs, c.clubId)) fail()
  for (const base of CLUBS) {
    const club = c.clubs[base.id]
    if (!isObject(club) || club.id !== base.id || club.leagueId !== base.leagueId) fail()
    if (!isText(club.name, 40) || !isText(club.short, 40) || !isNum(club.prestige, 1, 100)) fail()
    if (!Array.isArray(club.colors) || club.colors.length !== 2 || !club.colors.every((x) => HEX.test(x))) fail()
  }
  const players = Object.entries(c.players)
  if (players.length !== CLUBS.length * 13 || !players.every(([id, p]) => validPlayer(p, id, c.clubs))) fail()
  for (const club of CLUBS) {
    const squad = squadOf(c, club.id)
    if (squad.length !== 13 || squad.filter((p) => p.position === 'GK').length !== 2) fail()
  }
  if (c.fixtures.length !== LEAGUES.length * 56 || !c.fixtures.every((f) => validFixture(f, c.clubs))) fail()
  if (!isValidLineup(c.lineup, squadOf(c, c.clubId))) fail()
  if (!has(ATTACK_TACTICS, c.tactics.attack) || !has(DEFENSE_TACTICS, c.tactics.defense) || !has(INTENSITIES, c.tactics.intensity)) fail()
  return c
}

export function loadCareer(slot, storage = localStorage) {
  const raw = storage.getItem(keyOf(slot))
  return raw ? validateCareer(JSON.parse(raw).career) : null
}

export function saveCareer(slot, career, storage = localStorage) {
  storage.setItem(keyOf(slot), JSON.stringify({ savedAt: Date.now(), career }))
}

export const deleteCareer = (slot, storage = localStorage) => storage.removeItem(keyOf(slot))

// תקציר לכל משבצת. שמירה פגומה מסומנת ולא מפילה את המסך.
export function listSaves(storage = localStorage) {
  return SLOT_IDS.map((slot) => {
    try {
      const raw = storage.getItem(keyOf(slot))
      if (!raw) return { slot, empty: true }
      const { savedAt, career } = JSON.parse(raw)
      validateCareer(career)
      return { slot, savedAt, managerName: career.managerName, club: career.clubs[career.clubId], round: career.round, season: career.season }
    } catch {
      return { slot, broken: true }
    }
  })
}

export function parseImport(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('הקובץ אינו JSON תקין')
  }
  return validateCareer(data?.career)
}

export function downloadCareer(slot, storage = localStorage) {
  const raw = storage.getItem(keyOf(slot))
  if (!raw) return
  const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `waterpolo-save-${slot}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
