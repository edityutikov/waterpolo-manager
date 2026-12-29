import { SEASON_WEEKS, isBosmanOpen, isWindowOpen, weekEvents } from './calendar.js'
import { COMP_NAMES, EURO_KNOCKOUT, firstCupStage, isKnockout, roundName, winnerOf } from './cups.js'
import { clubSeries, playoffSlot, seriesLength } from './playoffs.js'

// איך כל שבוע נראה מהצד של הקבוצה שלי, לרצועת השבועות ולוח העונה.
// שבוע פנוי הוא לא נתון שמור: אותו שבוע הוא משחק לקבוצה אחת ומנוחה לאחרת.

const isMine = (career, f) => f.home === career.clubId || f.away === career.clubId

// האם אוכל עוד לשחק במועד שהזיווגים שלו עוד לא נקבעו
function mayPlay(career, { type, stage }) {
  const { leagueId } = career.clubs[career.clubId]
  const played = career.fixtures.filter((f) => f.comp === type && f.result && isKnockout(f) && isMine(career, f))
  if (type === 'cup' || type === 'euro') {
    if (played.some((f) => winnerOf(f) !== career.clubId)) return false
    return type === 'cup' ? stage >= firstCupStage(career.seeds[leagueId].length) : career.fixtures.some((f) => f.comp === 'euro' && isMine(career, f)) && !missedKnockout(career)
  }
  if (type !== 'playoff') return false
  const slots = [0, 1].flatMap((round) => Array.from({ length: seriesLength(leagueId, round) }, (_, game) => ({ round, slot: playoffSlot(leagueId, round, game) })))
  const rounds = slots.filter((s) => s.slot === stage).map((s) => s.round)
  if (!rounds.length) return false
  if (!career.fixtures.some((f) => f.comp === 'playoff')) return true
  const series = clubSeries(career, career.clubId)
  if (!series || series.loser === career.clubId) return false
  return rounds.some((round) => (round === series.round ? !series.winner : round > series.round))
}
// הזיווגים של המועד כבר נקבעו, ואני לא ביניהם
const drawn = (career, { type, stage }) => {
  const { leagueId } = career.clubs[career.clubId]
  return type !== 'playoff' && career.fixtures.some((f) => f.comp === type && f.round === stage && f.leagueId === (type === 'euro' ? null : leagueId))
}
// שלב הבתים נגמר ולא עליתי ממנו
const missedKnockout = (career) => {
  const games = career.fixtures.filter((f) => f.comp === 'euro' && f.round === EURO_KNOCKOUT)
  return games.length > 0 && !games.some((f) => isMine(career, f))
}

// kind: league | cup | euro | playoff = יש לי בו משחק, או שאולי יהיה (maybe). אחרת preseason | winter | free.
export function weekView(career, week) {
  const events = weekEvents(career, week)
  const has = (type) => events.some((e) => e.type === type)
  const games = career.fixtures.filter((f) => isMine(career, f) && events.some((e) => e.date === f.date)).sort((a, b) => a.date.localeCompare(b.date))
  // רק מועד שעוד לא נקבעו בו זיווגים, ורק אם הוא לפניי
  const maybe = events.filter((e) => e.date >= career.date && !games.some((f) => f.date === e.date) && !drawn(career, e) && mayPlay(career, e))
  const kind = games[0]?.comp ?? maybe[0]?.type ?? (has('preseason') ? 'preseason' : has('winter') ? 'winter' : 'free')
  const at = { ...career, date: events.at(-1).date }
  return {
    week,
    date: games[0]?.date ?? events.at(-1).date,
    kind,
    games,
    maybe,
    others: events.filter((e) => ['league', 'cup', 'euro', 'playoff'].includes(e.type) && !games.some((f) => f.date === e.date) && !maybe.includes(e)),
    window: isWindowOpen(at),
    bosman: isBosmanOpen(at),
    prep: career.prep.find((e) => e.week === week),
    now: events.some((e) => e.date === career.date),
    past: events.at(-1).date < career.date,
  }
}

// שבוע שבו אין לקבוצה משחק רשמי, וגם לא ייתכן שיהיה לה
export function isIdle(career, clubId, week) {
  const { games, maybe } = weekView({ ...career, clubId }, week)
  return games.length === 0 && maybe.length === 0
}

export const seasonWeeks = (career) => Array.from({ length: SEASON_WEEKS }, (_, week) => weekView(career, week))

export const eventName = ({ type, stage }) => (type === 'playoff' ? COMP_NAMES.playoff : type === 'league' ? COMP_NAMES.league : `${COMP_NAMES[type]}, ${roundName(type, stage)}`)
