import { LEAGUES, LEAGUE_BY_ID } from '../data/leagues.js'
import { dateOfStage } from './calendar.js'
import { COMP_NAMES, PLAYOFF_ROUNDS, winnerOf } from './cups.js'
import { pay, playoffPrize, prizeUnit } from './finance.js'
import { notify } from './inbox.js'
import { leagueClubIds } from './squads.js'
import { computeStandings } from './standings.js'

// פלייאוף הליגה: 4 הראשונות, 1 מול 4 ו-2 מול 3. משחק: { comp: 'playoff', leagueId, round, tie, game }.
// round: 0 חצי גמר, 1 גמר. tie: 0 או 1 בחצי הגמר. game: מספר המשחק בסדרה, מ-0.
// כל משחק נוצר רק אחרי הקודם, ולכן סדרה שהוכרעה מוקדם פשוט נגמרת.
// משחק 0 תמיד אצל המדורגת גבוה יותר, וכך הסדרה נקראת מהמשחקים עצמם בלי נתון נוסף.

export const PLAYOFF_TEAMS = 4
const TIES = [[0, 3], [1, 2]]
const FINAL_SLOT = 3
const SINGLE_FINAL_SLOT = 2 // פיינל-פור: הגמר שבוע אחרי חצי הגמר

export const seriesLength = (leagueId, round) => LEAGUE_BY_ID[leagueId].playoff[round]
export const winsNeeded = (length) => (length + 1) / 2
export const playoffSlot = (leagueId, round, game) => {
  if (round === 0) return game
  return seriesLength(leagueId, 1) === 1 ? SINGLE_FINAL_SLOT : FINAL_SLOT + game
}

export const leagueTable = (career, leagueId) =>
  computeStandings(leagueClubIds(career, leagueId), career.fixtures.filter((f) => f.comp === 'league' && f.leagueId === leagueId))

// ---------- מצב סדרה ----------

const gamesOf = (fixtures, leagueId, round, tie) =>
  fixtures.filter((f) => f.comp === 'playoff' && f.leagueId === leagueId && f.round === round && f.tie === tie).sort((a, b) => a.game - b.game)

// null = הסדרה עוד לא נקבעה. ids: הגבוהה בדירוג ראשונה, ו-wins באותו סדר.
export function seriesOf(fixtures, leagueId, round, tie = 0) {
  const games = gamesOf(fixtures, leagueId, round, tie)
  if (!games.length) return null
  const ids = [games[0].home, games[0].away]
  const winners = games.filter((f) => f.result).map(winnerOf)
  const wins = ids.map((id) => winners.filter((w) => w === id).length)
  const length = seriesLength(leagueId, round)
  const winner = ids.find((_, i) => wins[i] === winsNeeded(length)) ?? null
  return { leagueId, round, tie, games, ids, wins, length, winner, loser: winner && ids.find((id) => id !== winner) }
}
export const seriesOfFixture = (fixtures, f) => seriesOf(fixtures, f.leagueId, f.round, f.tie)

export const champion = (fixtures, leagueId) => seriesOf(fixtures, leagueId, 1)?.winner ?? null

// הסדרה הנוכחית או האחרונה של קבוצה. null = לא הייתה בפלייאוף.
export function clubSeries(career, clubId) {
  const { leagueId } = career.clubs[clubId]
  return [[1, 0], [0, 0], [0, 1]].map(([round, tie]) => seriesOf(career.fixtures, leagueId, round, tie)).find((s) => s?.ids.includes(clubId)) ?? null
}

// עד לאן הגיעה: 'זוכה', 'גמר', 'חצי גמר' או null
export function playoffRun(career, clubId) {
  const series = clubSeries(career, clubId)
  if (!series) return null
  return series.round === 1 && series.winner === clubId ? 'זוכה' : PLAYOFF_ROUNDS[series.round]
}

// הדירוג הסופי: אלופה, פיינליסטית, ואחריהן לפי העונה הסדירה. קובע את הכרטיסים לאירופה.
export function finalRanking(career, leagueId) {
  const table = leagueTable(career, leagueId).map((r) => r.clubId)
  const final = seriesOf(career.fixtures, leagueId, 1)
  if (!final?.winner) return table
  const top = [final.winner, final.loser]
  return [...top, ...table.filter((id) => !top.includes(id))]
}

// התוצאה בסדרה מנקודת המבט של קבוצה, למשל 2–1
export const seriesScore = (series, clubId = series.ids[0]) => {
  const [a, b] = clubId === series.ids[1] ? [series.wins[1], series.wins[0]] : series.wins
  return `\u2066${a}\u2013${b}\u2069`
}

// ---------- מהלך הפלייאוף ----------

function makeGame(career, leagueId, round, tie, game, [high, low]) {
  const [home, away] = game % 2 === 0 ? [high, low] : [low, high] // בית-חוץ-בית-חוץ-בית
  return {
    id: `playoff-${leagueId}-${round}-${tie}-${game}`,
    comp: 'playoff',
    leagueId,
    round,
    tie,
    game,
    date: dateOfStage(career.calendar, 'playoff', playoffSlot(leagueId, round, game)),
    home,
    away,
    result: null,
    ...(seriesLength(leagueId, round) === 1 && { neutral: true }),
  }
}

const isMine = (career, ids) => ids.includes(career.clubId)

// אחרי המחזור האחרון של הליגה
export function openPlayoffs(career) {
  const drawn = []
  let next = career
  for (const { id } of LEAGUES) {
    const table = leagueTable(career, id).map((r) => r.clubId)
    TIES.forEach(([a, b], tie) => drawn.push(makeGame(career, id, 0, tie, 0, [table[a], table[b]])))
    const place = table.indexOf(career.clubId)
    if (place < 0) continue
    const text = place < PLAYOFF_TEAMS
      ? `סיימתם את העונה הסדירה במקום ${place + 1} ועליתם לפלייאוף. היריבה בחצי הגמר: ${career.clubs[table[PLAYOFF_TEAMS - 1 - place]].name}.`
      : `סיימתם את העונה הסדירה במקום ${place + 1}. רק ${PLAYOFF_TEAMS} הראשונות עולות לפלייאוף.`
    next = notify(next, 'season', text)
  }
  return { ...next, fixtures: [...next.fixtures, ...drawn] }
}

function reward(career, series) {
  const unit = prizeUnit(career.clubs, series.leagueId)
  const name = `${COMP_NAMES.playoff}, ${PLAYOFF_ROUNDS[series.round]}`
  let next = pay(career, series.loser, 'prize', playoffPrize(unit, series.round, false), name)
  next = pay(next, series.winner, 'prize', playoffPrize(unit, series.round, true), name)
  if (!isMine(career, series.ids)) return next
  const won = series.winner === career.clubId
  const score = series.length > 1 ? ` ${seriesScore(series, career.clubId)} בסדרה` : ''
  const text = series.round === 1
    ? won ? `אלופים! זכיתם בגמר הפלייאוף${score}.` : `הפסדתם בגמר הפלייאוף${score}.`
    : won ? `עליתם לגמר הפלייאוף${score}.` : `הודחתם בחצי גמר הפלייאוף${score}.`
  return notify(next, 'season', text)
}

// אחרי כל מועד פלייאוף: המשחק הבא בסדרות הפתוחות, מענקים למי שסיימה, והגמר ברגע ששני חצאי הגמר הוכרעו
export function settlePlayoffs(career) {
  let next = career
  const drawn = []
  for (const { id } of LEAGUES) {
    const semis = [0, 1].map((tie) => seriesOf(career.fixtures, id, 0, tie))
    const final = seriesOf(career.fixtures, id, 1)
    for (const series of [...semis, final]) {
      const last = series?.games.at(-1)
      if (last?.date !== career.date) continue
      if (series.winner) next = reward(next, series)
      else drawn.push(makeGame(career, id, series.round, series.tie, last.game + 1, series.ids))
    }
    if (final || !semis.every((s) => s?.winner)) continue
    const table = leagueTable(career, id).map((r) => r.clubId)
    const pair = semis.map((s) => s.winner).sort((a, b) => table.indexOf(a) - table.indexOf(b))
    drawn.push(makeGame(career, id, 1, 0, 0, pair))
  }
  return drawn.length ? { ...next, fixtures: [...next.fixtures, ...drawn] } : next
}

// ---------- טקסטים ----------

// מצב הסדרה במילים, מנקודת המבט של קבוצה שמשחקת בה. null = משחק יחיד.
export function seriesStatus(series, clubId) {
  if (series.length === 1) return null
  const i = series.ids.indexOf(clubId)
  const gap = series.wins[i] - series.wins[1 - i]
  const word = series.winner ? (gap > 0 ? 'ניצחתם' : 'הפסדתם') : gap > 0 ? 'מובילים' : gap < 0 ? 'בפיגור' : 'שוויון'
  return `${word} ${seriesScore(series, clubId)} בסדרה`
}
export const gameName = (f) => (seriesLength(f.leagueId, f.round) === 1 ? 'משחק יחיד' : `משחק ${f.game + 1}`)
export const formatName = (length) => (length === 1 ? 'משחק יחיד, ניטרלי' : `עד ${winsNeeded(length)} ניצחונות`)
