import { LEAGUES } from '../data/leagues.js'
import { dateOfStage } from './calendar.js'
import { cupPrize, euroPrize, pay, prizeUnit } from './finance.js'
import { notify } from './inbox.js'
import { createRng, hashSeed } from './rng.js'
import { computeStandings } from './standings.js'

export const CUP_FINAL = 3
export const EURO_FINAL = 5
export const EURO_KNOCKOUT = 3 // משלב זה ואילך אין תיקו
export const GROUP_NAMES = ['א', 'ב', 'ג', 'ד']

export const isKnockout = (f) => f.comp === 'cup' || f.comp === 'playoff' || (f.comp === 'euro' && f.round >= EURO_KNOCKOUT)

export function winnerOf({ home, away, result }) {
  const [h, a] = result.home === result.away ? result.shootout : [result.home, result.away]
  return h > a ? home : away
}
const loserOf = (f) => (winnerOf(f) === f.home ? f.away : f.home)

function shuffle(rng, list) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const makeFixture = (calendar, comp, leagueId, round, i, home, away, extra) => ({
  id: `${comp}-${leagueId ?? 'eu'}-${round}-${i}`,
  comp,
  leagueId,
  round,
  date: dateOfStage(calendar, comp, round),
  home,
  away,
  result: null,
  ...extra,
})

// ---------- גביע מדינה ----------

// באיזה שלב קבוצה נכנסת לגביע לפי הדירוג שלה בליגה (0 = סיבוב מקדים)
function entryStage(count, seedIndex) {
  if (count === 10) return seedIndex >= 6 ? 0 : 1
  if (count === 6) return seedIndex >= 2 ? 1 : 2
  return 1
}
export const firstCupStage = (count) => (count === 10 ? 0 : 1)
export const cupStageSize = (count, stage) => (stage === 0 ? (count === 10 ? 2 : 0) : stage === 1 && count === 6 ? 2 : 2 ** (CUP_FINAL - stage))

const stageOf = (fixtures, comp, round, leagueId = null) =>
  fixtures.filter((f) => f.comp === comp && f.round === round && f.leagueId === leagueId)

function drawCup(career, leagueId, stage) {
  const seeds = career.seeds[leagueId]
  const rng = createRng(hashSeed(career.seed, career.year, 'cup', leagueId, stage))
  const entrants = [
    ...stageOf(career.fixtures, 'cup', stage - 1, leagueId).map(winnerOf),
    ...seeds.filter((_, i) => entryStage(seeds.length, i) === stage),
  ]
  const order = shuffle(rng, entrants)
  const extra = stage === CUP_FINAL ? { neutral: true } : {}
  return Array.from({ length: order.length / 2 }, (_, i) =>
    makeFixture(career.calendar, 'cup', leagueId, stage, i, order[i * 2], order[i * 2 + 1], extra),
  )
}

// ---------- ליגת האלופות ----------

// 4 דרגים לפי יוקרה, אחת מכל דרג בכל בית, ובלי שתי קבוצות מאותה מדינה
export function drawGroups(career) {
  const teams = LEAGUES.flatMap((l) => career.seeds[l.id].slice(0, 2)).sort(
    (a, b) => career.clubs[b].prestige - career.clubs[a].prestige || a.localeCompare(b),
  )
  const rng = createRng(hashSeed(career.seed, career.year, 'euro'))
  const league = (id) => career.clubs[id].leagueId
  for (;;) {
    const pots = [0, 4, 8, 12].map((i) => shuffle(rng, teams.slice(i, i + 4)))
    const groups = [0, 1, 2, 3].map((g) => pots.map((pot) => pot[g]))
    if (groups.every((g) => new Set(g.map(league)).size === 4)) return groups
  }
}

const GROUP_ROUNDS = [
  [[0, 3], [1, 2]],
  [[2, 0], [3, 1]],
  [[0, 1], [2, 3]],
]

const groupFixtures = (calendar, groups) =>
  groups.flatMap((ids, group) =>
    GROUP_ROUNDS.flatMap((pairs, round) =>
      pairs.map(([h, a], i) => makeFixture(calendar, 'euro', null, round, group * 2 + i, ids[h], ids[a], { group })),
    ),
  )

export function groupTables(fixtures) {
  return GROUP_NAMES.map((_, group) => {
    const list = fixtures.filter((f) => f.comp === 'euro' && f.group === group)
    return computeStandings([...new Set(list.flatMap((f) => [f.home, f.away]))], list)
  })
}

function drawEuro(career, stage) {
  let pairs
  if (stage === EURO_KNOCKOUT) {
    const [a, b, c, d] = groupTables(career.fixtures).map((t) => t.map((r) => r.clubId))
    pairs = [[a[0], b[1]], [c[0], d[1]], [b[0], a[1]], [d[0], c[1]]]
  } else {
    const w = stageOf(career.fixtures, 'euro', stage - 1).map(winnerOf)
    pairs = Array.from({ length: w.length / 2 }, (_, i) => [w[i * 2], w[i * 2 + 1]])
  }
  // פיינל-פור במגרש ניטרלי
  const extra = stage > EURO_KNOCKOUT ? { neutral: true } : {}
  return pairs.map(([h, a], i) => makeFixture(career.calendar, 'euro', null, stage, i, h, a, extra))
}

// ---------- מהלך העונה ----------

// משחקי הפתיחה של כל הגביעים בתחילת עונה
export const openingCupFixtures = (career) => [
  ...LEAGUES.flatMap((l) => drawCup(career, l.id, firstCupStage(career.seeds[l.id].length))),
  ...groupFixtures(career.calendar, drawGroups(career)),
]

export const PLAYOFF_ROUNDS = ['חצי גמר', 'גמר']
const STAGE_NAMES = {
  cup: ['סיבוב מקדים', 'רבע גמר', 'חצי גמר', 'גמר'],
  euro: ['בתים, מחזור 1', 'בתים, מחזור 2', 'בתים, מחזור 3', 'רבע גמר', 'חצי גמר', 'גמר'],
  playoff: PLAYOFF_ROUNDS,
}
export const COMP_NAMES = { league: 'ליגה', cup: 'גביע המדינה', euro: 'ליגת האלופות', playoff: 'פלייאוף' }
export const roundName = (comp, round) => (comp === 'league' ? `מחזור ${round + 1}` : STAGE_NAMES[comp][round])

export function cupWinner(fixtures, comp, leagueId = null) {
  const [final] = stageOf(fixtures, comp, comp === 'cup' ? CUP_FINAL : EURO_FINAL, leagueId)
  return final?.result ? winnerOf(final) : null
}

// עד לאן הגיעה קבוצה: 'זוכה', שם השלב האחרון ששיחקה בו, או null אם לא השתתפה
export function cupRun(fixtures, comp, clubId) {
  const last = fixtures.filter((f) => f.comp === comp && f.result && (f.home === clubId || f.away === clubId)).at(-1)
  if (!last) return null
  if (last.round === (comp === 'cup' ? CUP_FINAL : EURO_FINAL)) return winnerOf(last) === clubId ? 'זוכה' : 'גמר'
  return comp === 'euro' && last.round < EURO_KNOCKOUT ? 'שלב הבתים' : roundName(comp, last.round)
}

function payStage(career, played) {
  let next = career
  for (const f of played) {
    const draw = !isKnockout(f) && f.result.home === f.result.away
    const outcomes = draw ? [[f.home, 'draw'], [f.away, 'draw']] : [[winnerOf(f), 'win'], [loserOf(f), 'loss']]
    for (const [clubId, outcome] of outcomes) {
      const amount =
        f.comp === 'euro' ? euroPrize(f.round, outcome) : cupPrize(prizeUnit(career.clubs, f.leagueId), f.round, outcome === 'win')
      next = pay(next, clubId, 'prize', amount, `${COMP_NAMES[f.comp]}, ${roundName(f.comp, f.round)}`)
    }
  }
  return next
}

function reportStage(career, played, drawn, comp, round) {
  const mine = (f) => f.home === career.clubId || f.away === career.clubId
  const name = COMP_NAMES[comp]
  const final = comp === 'cup' ? CUP_FINAL : EURO_FINAL
  const game = played.find(mine)
  const next = drawn.find(mine)
  if (next) {
    const rival = career.clubs[next.home === career.clubId ? next.away : next.home]
    return notify(career, 'cup', `${name}: היריבה ב${roundName(comp, round + 1)} היא ${rival.name}.`)
  }
  if (game && round === final) {
    return notify(career, 'cup', winnerOf(game) === career.clubId ? `זכיתם ב${name}!` : `הפסדתם בגמר ${name}.`)
  }
  if (game && (comp === 'cup' || round >= EURO_KNOCKOUT - 1)) return notify(career, 'cup', `${name}: הודחתם ב${cupRun(career.fixtures, comp, career.clubId)}.`)
  return career
}

// אחרי מועד גביע: מענקים, הגרלת השלב הבא והודעה למאמן
export function settleCups(career, { type: comp, stage }) {
  const played = career.fixtures.filter((f) => f.comp === comp && f.round === stage)
  let next = payStage(career, played)
  let drawn = []
  if (comp === 'cup' && stage < CUP_FINAL) {
    drawn = LEAGUES.filter((l) => firstCupStage(career.seeds[l.id].length) <= stage).flatMap((l) => drawCup(career, l.id, stage + 1))
  } else if (comp === 'euro' && stage >= EURO_KNOCKOUT - 1 && stage < EURO_FINAL) drawn = drawEuro(career, stage + 1)
  if (drawn.length) next = { ...next, fixtures: [...next.fixtures, ...drawn] }
  return reportStage(next, played, drawn, comp, stage)
}
