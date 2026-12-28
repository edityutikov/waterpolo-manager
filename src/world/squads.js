import { LEAGUE_BY_ID } from '../data/leagues.js'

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

// כל הסגלים אחרי שההעברות הממתינות יתבצעו, במעבר אחד על השחקנים
export function futureSquads(career) {
  const moves = new Map((career.market?.pending ?? []).map((d) => [d.playerId, d.to]))
  const squads = Object.fromEntries(Object.keys(career.clubs).map((id) => [id, []]))
  for (const p of Object.values(career.players)) squads[moves.get(p.id) ?? p.clubId].push(p)
  return squads
}

export function futureSquadOf(career, clubId) {
  const moves = new Map((career.market?.pending ?? []).map((d) => [d.playerId, d.to]))
  return Object.values(career.players).filter((p) => (moves.get(p.id) ?? p.clubId) === clubId)
}

export const isForeign = (player, club) => player.nationality !== club.leagueId
export const foreignCap = (club) => LEAGUE_BY_ID[club.leagueId].foreignCap
export const foreignCount = (players, club) => players.filter((p) => isForeign(p, club)).length

export const leagueClubIds = (career, leagueId) =>
  Object.values(career.clubs).filter((c) => c.leagueId === leagueId).map((c) => c.id)

// המשחק של המשתמש במועד הנוכחי, או undefined אם אין לו משחק
export const userFixture = (career) =>
  career.fixtures.find((f) => f.day === career.day && (f.home === career.clubId || f.away === career.clubId))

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
