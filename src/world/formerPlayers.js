import { MAX_CONTRACT, STAFF_SALARY } from '../data/staff.js'
import { clamp, createRng, hashSeed } from './rng.js'

// שחקן בוגר שפרש יכול להצטרף לשוק הצוות של העונה הבאה.
// person.former = { clubId, position, number, face, mirrored }: המועדון האחרון והפורטרט שלו, ונשאר איתו גם אחרי הגיוס.

const MAX_PER_SEASON = 6
const MINE = 3 // מי שפרש אצלי מצטרף לשוק פי 3 יותר
const MINE_MAX = 0.6

// הדירוג, המנהיגות והניסיון ביום הפרישה, בסולם 1-99
export const legacy = (p) => p.overall * 0.5 + p.leadership * 0.3 + p.experience * 0.2
export const staffChance = (p, mine) => {
  const chance = clamp((legacy(p) - 58) * 0.01, 0.01, 0.3)
  return mine ? Math.min(MINE_MAX, chance * MINE) : chance
}
export const staffLevel = (p) => {
  const score = legacy(p)
  return score >= 84 ? 5 : score >= 76 ? 4 : score >= 68 ? 3 : score >= 58 ? 2 : 1
}

const mean = (...list) => list.reduce((s, v) => s + v, 0) / list.length
// כמה כל תפקיד מתאים לפרופיל. המספר בסוף מאזן בין התפקידים אצל פורש ממוצע.
const FIT = {
  assistant: (p) => mean(p.leadership, p.experience) - p.overall - 1.5,
  youth: (p) => mean(p.attrs.technique, p.leadership) - p.overall + 5,
  fitness: (p) => mean(p.attrs.speed, p.attrs.endurance, p.attrs.strength) - p.overall + 2,
  analyst: (p) => mean(p.attrs.passing, p.attrs.composure) - p.overall,
}
export const staffRole = (p) =>
  p.position === 'GK' ? 'keepers' : Object.keys(FIT).reduce((best, role) => (FIT[role](p) > FIT[best](p) ? role : best))

// retired = השחקנים שפרשו עכשיו מהסגלים. הפורשים שלי ראשונים, ואחריהם לפי ההגרלה.
export function formerPlayers(career, retired) {
  const picked = retired.flatMap((p) => {
    const rng = createRng(hashSeed(career.seed, career.year, 'formerPlayer', p.id))
    const mine = p.clubId === career.clubId
    if (!rng.chance(staffChance(p, mine))) return []
    const level = staffLevel(p)
    const person = {
      id: `p-${p.id}`,
      role: staffRole(p),
      name: p.name,
      age: p.age + 1,
      nationality: p.nationality,
      level,
      salary: Math.round((STAFF_SALARY[level] * rng.range(0.9, 1.15)) / 10) * 10,
      years: rng.int(1, MAX_CONTRACT),
      former: { clubId: p.clubId, position: p.position, number: p.number, face: p.face, ...(p.mirrored && { mirrored: true }) },
    }
    return [{ person, mine, order: rng.next() }]
  })
  return picked.sort((a, b) => b.mine - a.mine || a.order - b.order).slice(0, MAX_PER_SEASON).map((x) => x.person)
}
