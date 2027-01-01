// פרופיל המאמן: career.manager. קיים בשני מצבי המשחק. הקדנציה האחרונה ב-stints עם end = המאמן בלי מועדון, ואז career.clubId הוא null.
// stint.since = התאריך שבו הגיע באמצע הדרך. null = מפתיחת העונה של from.

import { END_REASONS, REPUTATION } from '../data/board.js'
import { CUP_FINAL, EURO_FINAL, cupWinner, isKnockout, winnerOf } from './cups.js'
import { notify } from './inbox.js'
import { champion } from './playoffs.js'
import { levelOf } from './players.js'
import { clamp } from './rng.js'
import { leagueClubIds, squadOf } from './squads.js'

const round1 = (v) => Math.round(v * 10) / 10
const BEST = 13 // כמה שחקנים קובעים את רמת הסגל
const OUTCOME_KEYS = { win: 'wins', draw: 'draws', loss: 'losses' }

const noTrophies = () => ({ league: 0, cup: 0, euro: 0 })
const playsIn = (f, id) => f.home === id || f.away === id

export const boardRuns = (career) => career.mode === 'manager'
export const currentStint = (career) => career.manager?.stints.at(-1) ?? null
export const isJobless = (career) => Boolean(currentStint(career)?.end)
const active = (career) => Boolean(career.manager) && !isJobless(career)

export const startReputation = (prestige) =>
  clamp(Math.round(REPUTATION.base + (prestige - REPUTATION.from) * REPUTATION.slope), 1, 100)

export const newStint = (clubId, year, since = null) => ({ clubId, from: year, since, seasons: 0, matches: 0, wins: 0, draws: 0, losses: 0, trophies: noTrophies(), end: null })

export const newManager = ({ name, clubId, prestige, year }) => ({
  name,
  reputation: startReputation(prestige),
  seasonsManaged: 0,
  matches: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  trophies: noTrophies(),
  stints: [newStint(clubId, year)],
})

// תיקו קיים רק בליגה ובבתים: בנוקאאוט גם הכרעה בפנדלים היא ניצחון או הפסד
export function matchOutcome(fixture, clubId) {
  if (!isKnockout(fixture) && fixture.result.home === fixture.result.away) return 'draw'
  return winnerOf(fixture) === clubId ? 'win' : 'loss'
}

export function trophyOf(career, fixture) {
  const { clubId } = career
  if (!fixture.result || !playsIn(fixture, clubId)) return null
  if (fixture.comp === 'playoff') return fixture.round === 1 && champion(career.fixtures, fixture.leagueId) === clubId ? 'league' : null
  const final = { cup: CUP_FINAL, euro: EURO_FINAL }[fixture.comp]
  return fixture.round === final && winnerOf(fixture) === clubId ? fixture.comp : null
}

export function squadLevel(career, clubId) {
  const best = squadOf(career, clubId).map((p) => p.overall).sort((a, b) => b - a).slice(0, BEST)
  return best.length ? best.reduce((s, v) => s + v, 0) / best.length : levelOf(career.clubs[clubId].prestige)
}

export const strengthOf = (career, clubId) => (levelOf(career.clubs[clubId].prestige) + squadLevel(career, clubId)) / 2

export function placeBy(career, score) {
  const { clubId } = career
  const rows = leagueClubIds(career, career.clubs[clubId].leagueId)
    .map((id) => ({ id, value: score(id) }))
    .sort((a, b) => b.value - a.value || a.id.localeCompare(b.id, 'en', { numeric: true }))
  const mine = rows.find((r) => r.id === clubId)
  const rival = rows.find((r) => r.id !== clubId)
  return { expected: rows.indexOf(mine) + 1, teams: rows.length, lead: mine.value - (rival?.value ?? mine.value) }
}

export const prestigePlace = (career) => placeBy(career, (id) => career.clubs[id].prestige)
// המשחקים של העונה הזאת שלפני ההגעה למועדון שייכים למאמן הקודם
export const sinceArrival = (career, f) => f.date >= (currentStint(career)?.since ?? '')

export const strengthPlace = (career) => placeBy(career, (id) => strengthOf(career, id))

// עליות נחלשות ככל שהמוניטין גבוה מהמועדון. ירידות כמו שהן.
export function growReputation(career, amount) {
  if (!active(career) || !amount) return career
  const { manager } = career
  const { prestige } = career.clubs[career.clubId]
  const factor = amount > 0 ? clamp((prestige + REPUTATION.reach - manager.reputation) / REPUTATION.span, REPUTATION.minGrow, 1) : 1
  const reputation = round1(clamp(manager.reputation + amount * factor, 1, 100))
  return reputation === manager.reputation ? career : { ...career, manager: { ...manager, reputation } }
}

// מעדכן את הסך ואת הקדנציה הנוכחית יחד, כדי שהסכומים תמיד יתאימו
function patchBoth(career, patch) {
  const { manager } = career
  const stints = [...manager.stints.slice(0, -1), patch(currentStint(career))]
  return { ...career, manager: { ...patch(manager), stints } }
}

export function recordMatch(career, fixture) {
  const { clubId } = career
  if (!active(career) || !fixture?.result || !playsIn(fixture, clubId)) return career
  const outcome = matchOutcome(fixture, clubId)
  const key = OUTCOME_KEYS[outcome]
  const trophy = trophyOf(career, fixture)
  let next = patchBoth(career, (row) => ({
    ...row,
    matches: row.matches + 1,
    [key]: row[key] + 1,
    trophies: trophy ? { ...row.trophies, [trophy]: row.trophies[trophy] + 1 } : row.trophies,
  }))
  if (trophy) next = growReputation(next, REPUTATION.trophies[trophy])
  if (outcome === 'win' && (fixture.comp === 'cup' || fixture.comp === 'euro')) {
    const rival = fixture.home === clubId ? fixture.away : fixture.home
    if (strengthOf(career, rival) - strengthOf(career, clubId) >= REPUTATION.upsetGap) next = growReputation(next, REPUTATION.upset)
  }
  return next
}

export function closeManagerSeason(career, entry) {
  if (!active(career)) return career
  const next = patchBoth(career, (row) =>
    'seasonsManaged' in row ? { ...row, seasonsManaged: row.seasonsManaged + 1 } : { ...row, seasons: row.seasons + 1 },
  )
  // המקום הסופי נזקף למאמן לפי חלק מחזורי הליגה שהוא ניהל
  const league = career.fixtures.filter((f) => f.comp === 'league' && playsIn(f, career.clubId))
  const share = league.length ? league.filter((f) => sinceArrival(career, f)).length / league.length : 1
  const beat = share * clamp((prestigePlace(career).expected - entry.position) * REPUTATION.place, -REPUTATION.maxPlace, REPUTATION.maxPlace)
  const done = boardRuns(career) ? career.board?.goals.find((g) => g.id === 'league')?.done : null
  const goal = done === true ? REPUTATION.goal : done === false ? -REPUTATION.goal : 0
  return growReputation(growReputation(next, beat), goal)
}

// שינוי המוניטין בהתפטרות: רק תחת אולטימטום פעיל, ופחות מפיטורים
export const resignCost = (career) => (career.board?.ultimatum ? REPUTATION.resigned : 0)
const endCost = (career, reason) => (reason === 'contract' || reason === 'moved' ? 0 : reason === 'resigned' ? resignCost(career) : REPUTATION.fired)

// סוגר את הקדנציה בלבד. את המועדון עצמו עוזבים ב-leaveClub (switchClub.js).
export function endTenure(career, reason) {
  if (!active(career)) return career
  const cost = endCost(career, reason)
  const punished = growReputation(career, cost)
  const end = { date: career.date, year: career.year, reason, trust: career.board ? Math.round(career.board.trust) : null, cost }
  const stints = [...punished.manager.stints.slice(0, -1), { ...currentStint(punished), end }]
  const board = career.board && { ...career.board, ultimatum: null, talk: null }
  const next = { ...punished, manager: { ...punished.manager, stints }, board }
  return notify(next, 'board', `${END_REASONS[reason]}. התפקיד שלך ב${career.clubs[career.clubId].name} הסתיים.`)
}

// לשמירה ישנה, בלי פרופיל: מה שאפשר לשחזר מההיסטוריה ומהמשחקים של העונה
export function pastManager(career) {
  const { clubId, history, fixtures, year } = career
  const club = career.clubs[clubId]
  const counts = { matches: 0, wins: 0, draws: 0, losses: 0 }
  const add = (key, n) => {
    counts[key] += n
    counts.matches += n
  }
  for (const h of history) {
    if (h.year === year) continue // משחקי העונה הזו נספרים מהלוח
    add('wins', h.won)
    add('draws', h.drawn)
    add('losses', h.lost)
  }
  for (const f of fixtures) if (f.result && playsIn(f, clubId)) add(OUTCOME_KEYS[matchOutcome(f, clubId)], 1)

  const titles = history.flatMap((h) => h.titles)
  if (!history.some((h) => h.year === year)) {
    if (champion(fixtures, club.leagueId) === clubId) titles.push('league')
    if (cupWinner(fixtures, 'cup', club.leagueId) === clubId) titles.push('cup')
    if (cupWinner(fixtures, 'euro') === clubId) titles.push('euro')
  }
  const trophies = noTrophies()
  for (const t of titles) trophies[t]++

  const base = newManager({ name: career.managerName, clubId, prestige: club.prestige, year: history[0]?.year ?? year })
  const manager = {
    ...base,
    ...counts,
    seasonsManaged: history.length,
    trophies,
    stints: [{ ...base.stints[0], ...counts, seasons: history.length, trophies: { ...trophies } }],
  }
  return titles.reduce((next, t) => growReputation(next, REPUTATION.trophies[t]), { ...career, manager }).manager
}
