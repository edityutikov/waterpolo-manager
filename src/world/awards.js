import { AWARD_NAMES, boostOf } from '../data/awards.js'
import { LEAGUES } from '../data/leagues.js'
import { cupWinner } from './cups.js'
import { notify } from './inbox.js'
import { MIN_RATED_SECONDS } from './rating.js'
import { clamp } from './rng.js'
import { leagueClubIds, squadOf } from './squads.js'
import { topScorers } from './standings.js'

// ---------- ציון עונתי ----------

// הציון שמוצג במשחק חי עשיר יותר מזה של משחק מדומה, ולכן גבוה ממנו. הפרסים נקבעים לפי ציון נפרד, רק ממה שנמדד בשניהם,
// כדי שמי ששיחק את המשחקים שלו בשידור חי לא יקבל יתרון. נשמר ב-season: score = סכום, rated = כמה משחקים, ו-conceded לשוער.
const FULL_GAME = 32 * 60
const PAR = 12 // שערים לקבוצה במשחק
// נמדד על 60 משחקים חיים מול 1,200 מדומים: בחי הפותחים כובשים ובעיקר מבשלים יותר, ולשוער יש יותר הצלות על כל שער שספג (savesPerGoal)
const QUICK = { goal: 0.55, assist: 0.3, savesPerGoal: 0.925 }
const LIVE = { goal: 0.5, assist: 0.135, savesPerGoal: 1.7 }

export function seasonScore(stat, isKeeper, goalsAgainst, margin) {
  const scale = stat.turnovers === undefined ? QUICK : LIVE
  let r = 6 + clamp(margin, -6, 6) * 0.08 + stat.goals * scale.goal + stat.assists * scale.assist - stat.exclusions * 0.25
  if (isKeeper) {
    const conceded = stat.conceded ?? goalsAgainst
    r += 0.4 + (PAR * (stat.seconds / FULL_GAME) - conceded) * 0.1 + (stat.saves / scale.savesPerGoal - conceded) * 0.1
  }
  return clamp(r, 1, 10)
}

const round = (v) => Math.round(v * 100) / 100

// מה שמשחק רשמי אחד מוסיף לעונה לצורך הפרסים
export function awardStats(season, stat, isKeeper, goalsAgainst, margin) {
  const next = isKeeper ? { conceded: (season.conceded ?? 0) + (stat.conceded ?? goalsAgainst) } : {}
  if (stat.seconds < MIN_RATED_SECONDS) return next
  return { ...next, score: round((season.score ?? 0) + seasonScore(stat, isKeeper, goalsAgainst, margin)), rated: (season.rated ?? 0) + 1 }
}

// ---------- בחירת הזוכים ----------

const MIN_SHARE = 0.6 // מהמשחקים הרשמיים של הקבוצה
const ROOKIE_SHARE = 0.4
export const ROOKIE_AGE = 21

const average = ({ season }) => season.score / season.rated
const goalsPerGame = ({ season }) => season.goals / season.apps
const perGoal = ({ season }) => season.conceded / season.apps

const mvpValue = (p) => average(p) + goalsPerGame(p) * 0.2
const keeperValue = (p) => average(p) - perGoal(p) * 0.05
const rookieValue = (p) => average(p) + (p.overall - p.startOverall) * 0.05

const top = (list, value) => [...list].sort((a, b) => value(b) - value(a) || a.id.localeCompare(b.id))[0]

function gamesByClub(career) {
  const games = {}
  for (const f of career.fixtures) if (f.result) for (const id of [f.home, f.away]) games[id] = (games[id] ?? 0) + 1
  return games
}

const NOTES = {
  mvp: ({ season: s, position }) => (position === 'GK' ? `${s.saves} הצלות` : `${s.goals} שערים, ${s.assists} בישולים`),
  keeper: (p) => `${perGoal(p).toFixed(1)} ספיגות למשחק`,
  rookie: (p) => `גיל ${p.age}, דירוג ${p.overall}`,
  scorer: ({ season }) => `${season.goals} שערים`,
}
NOTES.euro = NOTES.mvp

// כל הזוכים של ליגה אחת: [type, player]. פרס בלי מועמד מתאים פשוט לא מחולק.
function leagueWinners(career, leagueId, games) {
  const ids = leagueClubIds(career, leagueId)
  const enough = (share) => (p) => p.season.rated > 0 && p.season.rated >= games[p.clubId] * share
  const squads = ids.flatMap((id) => squadOf(career, id))
  const regulars = squads.filter(enough(MIN_SHARE))
  const mvp = top(regulars, mvpValue)
  return [
    ['mvp', mvp],
    ['keeper', top(regulars.filter((p) => p.position === 'GK'), keeperValue)],
    ['rookie', top(squads.filter((p) => p.age <= ROOKIE_AGE && p !== mvp).filter(enough(ROOKIE_SHARE)), rookieValue)],
    ['scorer', topScorers(career.players, ids, 1)[0]],
  ].filter(([, p]) => p)
}

// אין סטטיסטיקה נפרדת למפעל, ולכן זה השחקן הבולט העונה בקבוצה שזכתה בו
function euroWinner(career, games) {
  const id = cupWinner(career.fixtures, 'euro')
  const player = id && top(squadOf(career, id).filter((p) => p.season.rated > 0 && p.season.rated >= games[id] * MIN_SHARE), mvpValue)
  return player ? [['euro', player]] : []
}

const entryOf = ([type, p]) => ({
  type, name: p.name, clubId: p.clubId, position: p.position, number: p.number, face: p.face, ...(p.mirrored && { mirrored: true }), note: NOTES[type](p),
})

// בסיום העונה: תג לכל זוכה בכל הליגות, וארכיון רק לליגה שלי ולמצטיין אירופה. בלי מועדון אין ליגה שלי.
export function giveAwards(career) {
  const games = gamesByClub(career)
  const home = career.clubs[career.clubId]?.leagueId
  const euro = euroWinner(career, games)
  const winners = LEAGUES.map((l) => [l.id, leagueWinners(career, l.id, games)])
  const players = { ...career.players }
  for (const [type, { id }] of [...winners.flatMap(([, list]) => list), ...euro]) {
    players[id] = { ...players[id], awards: [...(players[id].awards ?? []), { type, year: career.year }] }
  }
  const shown = [...(winners.find(([id]) => id === home)?.[1] ?? []), ...euro]
  let next = { ...career, players }
  for (const p of new Set(shown.map(([, x]) => x))) {
    if (p.clubId !== career.clubId) continue
    const names = shown.filter(([, x]) => x === p).map(([type]) => AWARD_NAMES[type])
    const { value, morale } = boostOf(players[p.id], career.year)
    next = notify(next, 'award', `${p.name} זכה בפרס ${names.join(' ובפרס ')}! בעונה הבאה: מורל \u2066+${morale}\u2069 ושווי \u2066+${Math.round((value - 1) * 100)}%\u2069.`)
  }
  return { next, awards: shown.map(entryOf) }
}
