import { SLOTS } from '../data/positions.js'
import { notify } from './inbox.js'
import { createPlayer, freeNumber, levelOf } from './players.js'
import { createRng, hashSeed } from './rng.js'
import { SQUAD_MAX, foreignCap, foreignCount, futureSquadOf, isForeign, squadOf } from './squads.js'

export const YOUTH_CANDIDATES = 4
export const YOUTH_PROMOTIONS = 2

// דור חדש בתחילת כל עונה. המועמדים נשמרים בנפרד מהסגל עד שמעלים אותם.
export function createYouth(career) {
  const club = career.clubs[career.clubId]
  const rng = createRng(hashSeed(career.seed, career.year, 'youth'))
  const used = new Set(squadOf(career, club.id).map((p) => p.name))
  const positions = [...SLOTS]
  const candidates = Array.from({ length: YOUTH_CANDIDATES }, (_, i) => {
    const position = positions.splice(rng.int(0, positions.length - 1), 1)[0]
    return createPlayer(rng, {
      id: `y${career.year}-${i}`,
      club,
      position,
      number: 1,
      age: rng.int(16, 18),
      base: levelOf(club.prestige) - 11 + rng.gauss() * 3,
      growth: rng.range(8, 24),
      used,
      local: true,
    })
  })
  return { candidates, promoted: 0 }
}

// null = אפשר להעלות. עם player נבדקת גם מכסת הזרים: בקריירה שהומרה מגרסה 2 יכול להיות זר בנוער.
export function promoteBlock(career, player) {
  if (career.youth.promoted >= YOUTH_PROMOTIONS) return `כבר העלית ${YOUTH_PROMOTIONS} שחקנים העונה`
  const size = Math.max(squadOf(career, career.clubId).length, futureSquadOf(career, career.clubId).length)
  if (size >= SQUAD_MAX) return `הסגל מלא (${SQUAD_MAX} שחקנים, כולל העברות ממתינות)`
  const club = career.clubs[career.clubId]
  if (player && isForeign(player, club) && foreignCount(futureSquadOf(career, club.id), club) >= foreignCap(club)) return `מכסת הזרים מלאה (${foreignCap(club)})`
  return null
}

export function promoteYouth(career, playerId) {
  const player = career.youth.candidates.find((p) => p.id === playerId)
  if (!player || promoteBlock(career, player)) return career
  const number = freeNumber(squadOf(career, career.clubId), player.position)
  return notify(
    {
      ...career,
      players: { ...career.players, [player.id]: { ...player, number } },
      youth: {
        candidates: career.youth.candidates.filter((p) => p !== player),
        promoted: career.youth.promoted + 1,
      },
    },
    'youth',
    `${player.name} עלה מהנוער לסגל הבוגרים.`,
  )
}
