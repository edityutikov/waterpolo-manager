import { youthExperience } from './experience.js'
import { levelOf } from './players.js'
import { matchRating } from './rating.js'
import { createRng, hashSeed } from './rng.js'
import { leagueClubIds } from './squads.js'
import { effect } from './staff.js'

// ליגת נוער מדומה: כל שכבה משחקת באותם זיווגים של ליגת הבוגרים, מול שכבות הנוער של אותם מועדונים.
// לקבוצות האחרות אין סגלי נוער שמורים, ורמתן נגזרת מהיוקרה וממאמן הנוער שלהן.
const EDGE = { u18: -10, u16: -18 } // ממוצע 7 הטובים בשכבה, ביחס לרמת הבוגרים של המועדון
const GOALS = 9
const HOME = 1.03

const emptyRow = () => ({ played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 })
const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length

export const topSeven = (squad) => mean(squad.map((p) => p.overall).sort((a, b) => b - a).slice(0, 7))

function strengthOf(career, clubId, layer) {
  if (clubId === career.clubId) return topSeven(career.youth[layer])
  const luck = createRng(hashSeed(career.seed, career.year, 'youthClub', layer, clubId)).gauss() * 2
  return levelOf(career.clubs[clubId].prestige) + EDGE[layer] + effect(career, 'youth', 'intake', clubId) * 0.7 + luck
}

function addResult(row = emptyRow(), gf, ga) {
  const outcome = gf > ga ? 'won' : gf < ga ? 'lost' : 'drawn'
  return { ...row, played: row.played + 1, [outcome]: row[outcome] + 1, gf: row.gf + gf, ga: row.ga + ga, points: row.points + (gf > ga ? 3 : gf === ga ? 1 : 0) }
}

const SCORER = { CF: 1.25, CB: 0.6, LW: 1, RW: 1, LD: 1.15, RD: 1.15 }

// הרכב המשחק נקבע לבד: בעיקר הטובים, עם רוטציה. ומי שמשחק מקבל סטטיסטיקה וציון.
function playSquad(squad, goalsFor, goalsAgainst, rng) {
  const form = new Map(squad.map((p) => [p.id, p.overall + rng.gauss() * 4]))
  const pick = (list, n) => list.sort((a, b) => form.get(b.id) - form.get(a.id)).slice(0, n)
  const keeper = pick(squad.filter((p) => p.position === 'GK'), 1)[0]
  const field = pick(squad.filter((p) => p.position !== 'GK'), 12)
  const stats = new Map([keeper, ...field].map((p) => [p.id, { goals: 0, assists: 0, saves: 0, exclusions: 0 }]))
  for (let i = 0; i < goalsFor; i++) {
    const scorer = rng.weighted(field, (p) => SCORER[p.position] * Math.pow(p.attrs.power + p.attrs.technique, 2))
    stats.get(scorer.id).goals++
    if (rng.chance(0.6)) stats.get(rng.pick(field.filter((p) => p !== scorer)).id).assists++
  }
  for (let i = rng.poisson(6); i > 0; i--) {
    const s = stats.get(rng.pick(field).id)
    s.exclusions = Math.min(3, s.exclusions + 1)
  }
  stats.get(keeper.id).saves = Math.round(rng.range(0.75, 1.1) * goalsAgainst)
  return squad.map((p) => {
    const s = stats.get(p.id)
    if (!s) return p
    const season = { apps: p.season.apps + 1 }
    for (const key of ['goals', 'assists', 'saves', 'exclusions']) season[key] = p.season[key] + s[key]
    return { ...p, experience: youthExperience(p.experience), season, ratings: [...p.ratings, matchRating(s, p === keeper, goalsAgainst, goalsFor - goalsAgainst)].slice(-5) }
  })
}

// משחקי שתי השכבות במועד ליגה אחד. במועד בלי משחקי ליגה לא קורה דבר.
export function playYouthRound(career, date) {
  const { leagueId } = career.clubs[career.clubId]
  const fixtures = career.fixtures.filter((f) => f.comp === 'league' && f.leagueId === leagueId && f.date === date)
  const youth = { ...career.youth, tables: { ...career.youth.tables } }
  for (const layer of ['u18', 'u16']) {
    const table = { ...youth.tables[layer] }
    for (const f of fixtures) {
      const rng = createRng(hashSeed(career.seed, career.year, layer, f.id))
      const gap = strengthOf(career, f.home, layer) - strengthOf(career, f.away, layer)
      const home = rng.poisson(GOALS * Math.exp(0.03 * gap) * HOME)
      const away = rng.poisson((GOALS * Math.exp(-0.03 * gap)) / HOME)
      table[f.home] = addResult(table[f.home], home, away)
      table[f.away] = addResult(table[f.away], away, home)
      if (f.home === career.clubId) youth[layer] = playSquad(youth[layer], home, away, rng)
      if (f.away === career.clubId) youth[layer] = playSquad(youth[layer], away, home, rng)
    }
    youth.tables[layer] = table
  }
  return { ...career, youth }
}

export function youthTable(career, layer) {
  return leagueClubIds(career, career.clubs[career.clubId].leagueId)
    .map((clubId) => ({ clubId, ...(career.youth.tables[layer][clubId] ?? emptyRow()) }))
    .sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || a.clubId.localeCompare(b.clubId, 'en', { numeric: true }))
}

export const youthPosition = (career, layer) => youthTable(career, layer).findIndex((r) => r.clubId === career.clubId) + 1
