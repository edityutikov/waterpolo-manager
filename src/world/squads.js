export const SQUAD_MAX = 18
export const MIN_KEEPERS = 2
export const MIN_FIELD = 11

export const squadOf = (career, clubId) => Object.values(career.players).filter((p) => p.clubId === clubId)

export const leagueClubIds = (career, leagueId) =>
  Object.values(career.clubs).filter((c) => c.leagueId === leagueId).map((c) => c.id)

// המשחק של המשתמש במועד הנוכחי, או undefined אם אין לו משחק
export const userFixture = (career) =>
  career.fixtures.find((f) => f.day === career.day && (f.home === career.clubId || f.away === career.clubId))

export function isLegalSquad(squad) {
  const keepers = squad.filter((p) => p.position === 'GK').length
  return keepers >= MIN_KEEPERS && squad.length - keepers >= MIN_FIELD && squad.length <= SQUAD_MAX
}
