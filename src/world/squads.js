import { LEAGUE_BY_ID } from '../data/leagues.js'
import { weekOf } from './calendar.js'

export const SQUAD_SIZE = 17 // סגל בייצור העולם, וקבוצות המחשב נשארות בו
export const SQUAD_MAX = 20
export const MATCH_SQUAD = 15 // רשומים למשחק: 7 במים ו-8 בספסל
export const MIN_KEEPERS = 2
export const MIN_FIELD = MATCH_SQUAD - MIN_KEEPERS
export const MIN_FIT = 13 // כשירים בכל רגע, ולפחות שוער אחד מביניהם

export const DOUBT_DAYS = 3 // בימים האחרונים לפני החזרה השחקן "בספק": המאמן יכול לשבץ אותו
export const DOUBT_FORM = 0.9 // הביצועים של מי שמשחק בספק

export const isFit = (p) => !p.injury
export const isDoubtful = (p) => Boolean(p.injury) && p.injury.days <= DOUBT_DAYS
export const canPlay = (p) => isFit(p) || isDoubtful(p)
export const hasEnoughFit = (fit) => fit.length >= MIN_FIT && fit.some((p) => p.position === 'GK')

export const squadOf = (career, clubId) => Object.values(career.players).filter((p) => p.clubId === clubId)

// השאלות: clubId = איפה הוא משחק, ו-player.loan = { from, share, role, since, start } קיים רק אצל מושאל (loans.js).
// from = מועדון האם, share = כמה אחוזים מהשכר משלמת הקולטת.
export const ownerOf = (p) => p.loan?.from ?? p.clubId
export const loanedOut = (career, clubId = career.clubId) => Object.values(career.players).filter((p) => p.loan?.from === clubId)
export const loanedIn = (career, clubId = career.clubId) => Object.values(career.players).filter((p) => p.loan && p.clubId === clubId)
// חלוקת השכר השבועי. שני החלקים יחד הם תמיד השכר המלא.
export const hostWage = (p, share = p.loan.share) => Math.round((p.salary * share) / 100)
export const parentWage = (p) => p.salary - hostWage(p)

// אירוע ההכנה של השבוע הנוכחי, אם נקבע (prep.js)
export const prepNow = (career) => career.prep.find((e) => e.week === weekOf(career))
// האורחים מ-עד 18, רק מרגע שהאירוע התחיל ועד שהוא נגמר. הם נשארים ברשימת הנוער.
export function guestsOf(career) {
  const event = prepNow(career)
  return event?.started && !event.done ? career.youth.u18.filter((p) => event.guests.includes(p.id)) : []
}
// מי שאפשר לשבץ עכשיו: הסגל, ובזמן אירוע הכנה גם האורחים
export const rosterOf = (career) => [...squadOf(career, career.clubId), ...guestsOf(career)]

// העברות ממתינות לחלון הבא. קדם-חוזה (free) מתבצע רק בפתיחת העונה הבאה, ולכן לא נספר בסגל של העונה.
const movesOf = (career) => new Map((career.market?.pending ?? []).filter((d) => !d.free).map((d) => [d.playerId, d.to]))

// כל הסגלים אחרי שההעברות הממתינות יתבצעו, במעבר אחד על השחקנים
export function futureSquads(career) {
  const moves = movesOf(career)
  const squads = Object.fromEntries(Object.keys(career.clubs).map((id) => [id, []]))
  for (const p of Object.values(career.players)) squads[moves.get(p.id) ?? p.clubId].push(p)
  return squads
}

export function futureSquadOf(career, clubId) {
  const moves = movesOf(career)
  return Object.values(career.players).filter((p) => (moves.get(p.id) ?? p.clubId) === clubId)
}

// הסגל שלי בעונה הבאה לפי מה שחתום היום: בלי מי שהחוזה שלו נגמר, ועם קדם-חוזים בשכר שסוכם.
// כל המושאלים חוזרים: שלי שבחוץ נספרים, ומי שאצלי בהשאלה לא, אלא אם כבר סוכם לרכוש אותו.
export function nextSquad(career) {
  const deals = new Map(career.market.pending.map((d) => [d.playerId, d]))
  return Object.values(career.players).flatMap((p) => {
    const deal = deals.get(p.id)
    if (deal) return deal.to === career.clubId ? [{ ...p, salary: deal.salary ?? p.salary }] : []
    return ownerOf(p) === career.clubId && p.contract !== 1 ? [p] : []
  })
}

// למה אין מקום לשחקן נוסף. null = יש. player חסר: בודקים רק את הגודל. נבדק הסגל אחרי ההעברות הממתינות, ושל העונה הבאה.
// immediate: הוא מצטרף עכשיו גם כשהחלון סגור, ולכן נבדק גם הסגל של היום. nextOnly: רק העונה הבאה, לקדם-חוזה ולרכישת מי שכבר אצלי בהשאלה.
// seasonOnly: רק עד סוף העונה, להשאלה.
export function roomBlock(career, player, { immediate = false, nextOnly = false, seasonOnly = false } = {}) {
  const club = career.clubs[career.clubId]
  const cap = foreignCap(club)
  const check = (squad, note) => {
    if (squad.length >= SQUAD_MAX) return `הסגל מלא (${SQUAD_MAX} שחקנים, ${note})`
    const count = foreignCount(squad, club)
    return player && isForeign(player, club) && count >= cap ? `מכסת הזרים מלאה (${count}/${cap}, ${note})` : null
  }
  return (
    (nextOnly ? null : check(futureSquadOf(career, club.id), 'כולל העברות ממתינות')) ??
    (immediate ? check(squadOf(career, club.id), 'כולל מי שעוד לא עזב') : null) ??
    (seasonOnly ? null : check(nextSquad(career), 'בעונה הבאה, כולל קדם-חוזים וחוזרים מהשאלה'))
  )
}

export const isForeign = (player, club) => player.nationality !== club.leagueId
export const foreignCap = (club) => LEAGUE_BY_ID[club.leagueId].foreignCap
export const foreignCount = (players, club) => players.filter((p) => isForeign(p, club)).length

// האם לקבוצת מחשב יש מקום לזר נוסף, היום וגם אחרי כל מה שכבר סוכם: העברות ממתינות, קדם-חוזים, פניות פתוחות והזרים שלה שיחזרו מהשאלה
export function hasForeignRoom(career, club, player) {
  if (!isForeign(player, club)) return true
  const { pending, approaches } = career.market
  const promised = [...pending.filter((d) => d.free && d.to === club.id), ...approaches.filter((a) => a.clubId === club.id)]
    .filter((d) => d.playerId !== player.id && isForeign(career.players[d.playerId], club)).length
  const now = Math.max(foreignCount(squadOf(career, club.id), club), foreignCount(futureSquadOf(career, club.id), club))
  return now + promised + foreignCount(loanedOut(career, club.id), club) < foreignCap(club)
}

export const leagueClubIds = (career, leagueId) =>
  Object.values(career.clubs).filter((c) => c.leagueId === leagueId).map((c) => c.id)

// המשחק של המשתמש במועד הנוכחי, או undefined אם אין לו משחק
export const userFixture = (career) =>
  career.fixtures.find((f) => f.date === career.date && (f.home === career.clubId || f.away === career.clubId))

// למה השחקן לא יכול לעזוב את הסגל הזה (מכירה, או חזרה לנוער). null = יכול.
export function leaveBlock(squad, player) {
  const keepers = squad.filter((p) => p.position === 'GK').length
  if (player.position === 'GK' && keepers <= MIN_KEEPERS) return `חייבים להישאר ${MIN_KEEPERS} שוערים בסגל`
  if (player.position !== 'GK' && squad.length - keepers <= MIN_FIELD) return `חייבים להישאר ${MIN_FIELD} שחקני שדה בסגל`
  if (isFit(player) && !hasEnoughFit(squad.filter((p) => p.id !== player.id && isFit(p)))) return `יש יותר מדי פצועים: חייבים להישאר ${MIN_FIT} כשירים, כולל שוער`
  return null
}

export function isLegalSquad(squad) {
  const keepers = squad.filter((p) => p.position === 'GK').length
  return keepers >= MIN_KEEPERS && squad.length - keepers >= MIN_FIELD && squad.length <= SQUAD_MAX
}
