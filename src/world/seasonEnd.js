import { hasOutgrown } from '../art/portraits.js'
import { boostOf } from '../data/awards.js'
import { startingBudget } from '../data/clubs.js'
import { LEAGUES } from '../data/leagues.js'
import { SUMMER_WEEKS } from '../data/facilities.js'
import { attrsOf } from '../data/positions.js'
import { roleName } from '../data/staff.js'
import { isSeasonOver, seasonLabel } from './calendar.js'
import { giveAwards } from './awards.js'
import { closeBoard, judgeSeason, renewBoard } from './board.js'
import { closeCoachContract } from './boardDeals.js'
import { settleCaptains } from './captain.js'
import { summerSharpness } from './condition.js'
import { contractNotice, isKeyPlayer } from './contracts.js'
import { cupRun, cupWinner } from './cups.js'
import { growLeadership } from './experience.js'
import { lockFaces } from './faces.js'
import { buildWeeks } from './facilities.js'
import { leaguePrize, pay, prizeUnit } from './finance.js'
import { formerPlayers } from './formerPlayers.js'
import { IDLE_MAX, hireFromPool, poolOf, toFree, worth } from './freeAgents.js'
import { openSeason } from './generateWorld.js'
import { notify } from './inbox.js'
import { repairLineup } from './lineup.js'
import { jobsWeek } from './jobs.js'
import { closeManagerSeason } from './manager.js'
import { loanWeek, returnLoans } from './loans.js'
import { champion, finalRanking, leagueTable, playoffRun } from './playoffs.js'
import { AUTO_YEARS, CONTRACT_AGE, FIELD_TEMPLATE, createProspect, isUnsigned, priceOf, resetSeason, roundTo, withAttrs } from './players.js'
import { closeRecords } from './records.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { returns } from '../data/training.js'
import { DRILLS } from './training.js'
import { MIN_FIELD, MIN_KEEPERS, SQUAD_SIZE, squadOf } from './squads.js'
import { scoutWeek } from './scoutReports.js'
import { shortlistWeek, syncShortlist } from './shortlist.js'
import { renewSponsors, settleSponsors } from './sponsors.js'
import { topScorers } from './standings.js'
import { joinedLate, ownTitles } from './switchClub.js'
import { renewStaff } from './staff.js'
import { collectSales, emptyMarket, movePlayers } from './transfers.js'
import { intakeBonus, noYouth, rollYouth, toSenior } from './youth.js'

export { isSeasonOver }

// ---------- סיום: תארים, פרסים, מענקים והיסטוריה ----------

export function closeSeason(career) {
  let next = career
  for (const l of LEAGUES) {
    const table = leagueTable(career, l.id)
    const unit = prizeUnit(career.clubs, l.id)
    table.forEach((r, i) => (next = pay(next, r.clubId, 'prize', leaguePrize(unit, i, table.length), `מקום ${i + 1} בעונה הסדירה`)))
  }
  const { clubId, fixtures } = career
  // בלי מועדון: העולם נסגר כרגיל, ואין רשומה, ספונסרים או הנהלה
  if (clubId === null) return notify(giveAwards(next).next, 'season', `עונת ${seasonLabel(career.year)} הסתיימה.`)
  const { leagueId } = career.clubs[clubId]
  const table = leagueTable(career, leagueId)
  const position = table.findIndex((r) => r.clubId === clubId)
  const champions = { league: champion(fixtures, leagueId) ?? table[0].clubId, cup: cupWinner(fixtures, 'cup', leagueId), euro: cupWinner(fixtures, 'euro') }
  const scorer = topScorers(career.players, table.map((r) => r.clubId), 1)[0]
  const { won, drawn, lost, points } = table[position]
  const { next: awarded, awards } = giveAwards(next)
  next = awarded
  const entry = {
    year: career.year,
    clubId,
    ...(joinedLate(career) && { joined: true }),
    position: position + 1,
    won,
    drawn,
    lost,
    points,
    playoff: playoffRun(career, clubId),
    cup: cupRun(fixtures, 'cup', clubId),
    euro: cupRun(fixtures, 'euro', clubId),
    champions,
    titles: ownTitles(career, champions),
    scorer: scorer ? { name: scorer.name, clubId: scorer.clubId, goals: scorer.season.goals } : null,
    prizes: next.finance.ledger.filter((e) => e.type === 'prize').reduce((s, e) => s + e.amount, 0),
    awards,
  }
  next = settleSponsors({ ...next, history: [...next.history, entry] }, entry)
  next = closeManagerSeason(closeBoard(next, entry), entry)
  next = notify(next, 'season', `עונת ${seasonLabel(career.year)} הסתיימה: ${champions.league === clubId ? 'אלופים' : `מקום ${position + 1} בעונה הסדירה`}.`)
  return closeCoachContract(judgeSeason(next))
}

// ---------- מעבר לעונה הבאה ----------

export const retireChance = (age, overall) => (age < 33 ? 0 : age >= 40 ? 1 : clamp((age - 32) * 0.16 + (60 - overall) * 0.004, 0.05, 0.95))

// תכונות שנשחקות מהר יותר עם הגיל
const DECLINE = { speed: 1.5, endurance: 1.3, reflexes: 1.3 }

// החוזה מתקצר בעונה והשכר בו לא משתנה. מי שגדל בנוער חותם לבד על חוזה ראשון בגיל 19.
// 0 עם שכר = החוזה נגמר עכשיו, ו-expireContracts מחליט מה קורה איתו.
const nextContract = (p, age, salary) =>
  isUnsigned(p) ? (age < CONTRACT_AGE ? { contract: 0, salary: 0 } : { contract: AUTO_YEARS, salary }) : { contract: p.contract - 1, salary: p.salary }

// שינוי טבעי בין עונות: צעירים מתקרבים לפוטנציאל, ותיקים יורדים (קודם בשחייה)
// year = העונה שהסתיימה. מי שזכה בה בפרס פותח את העונה הבאה עם יותר מורל ושווי.
export function agePlayer(p, rng, year) {
  const age = p.age + 1
  const change =
    age <= 24 ? (p.potential - p.overall) * rng.range(0.04, 0.2) :
    age <= 28 ? (p.potential - p.overall) * rng.range(0, 0.1) :
    age <= 30 ? rng.range(-1.6, 0) :
    -(age - 28.5) * rng.range(0.26, 0.72)
  const attrs = {}
  for (const key of attrsOf(p.position)) attrs[key] = p.attrs[key] + change * (change < 0 ? (DECLINE[key] ?? 1) : returns(p.attrs[key]))
  const next = withAttrs({ ...resetSeason(p), age, potential: age >= 29 ? 1 : p.potential }, attrs)
  if (next.face && hasOutgrown(next)) {
    delete next.face // lockFaces יבחר לו פנים של בוגר
    delete next.mirrored
  }
  const { value, salary } = priceOf(next)
  const boost = boostOf(p, year)
  return {
    ...next,
    value: roundTo(value * boost.value, 500),
    ...nextContract(p, age, salary),
    startOverall: next.overall,
    leadership: growLeadership(p.leadership, age),
    injury: null, // הפגרה מספיקה להחלמה
    stamina: 100,
    sharpness: summerSharpness(p.sharpness), // הפגרה מחלידה
    morale: Math.min(100, Math.round((p.morale + 70) / 2) + boost.morale),
  }
}

const TEMPLATE = ['GK', 'GK', ...FIELD_TEMPLATE]

// מה חסר לסגל כדי להיות חוקי ומאוזן. אצל המשתמש משלימים רק עד המינימום.
function missingPositions(squad, isUser) {
  const count = (pos) => squad.filter((p) => p.position === pos).length
  const need = {}
  for (const pos of TEMPLATE) need[pos] = (need[pos] ?? 0) + 1
  const missing = Object.entries(need).flatMap(([pos, n]) => Array(Math.max(0, n - count(pos))).fill(pos))
  if (!isUser) return missing
  const keepers = Array(Math.max(0, MIN_KEEPERS - count('GK'))).fill('GK')
  const short = MIN_FIELD - (squad.length - count('GK'))
  const field = [...missing.filter((pos) => pos !== 'GK'), 'LD', ...Array(MIN_FIELD).fill('RD')]
  return [...keepers, ...field.slice(0, Math.max(0, short))]
}

// סגל מחשב חוזר ל-17: מי שהגיע בעסקה ממתינה או חזר מהשאלה נשאר, ובשאר המקומות הטובים בכל עמדה
function trim(squad, arrived) {
  const keep = squad.filter((p) => arrived.has(p.id))
  const covered = keep.map((p) => p.position)
  const pool = squad.filter((p) => !arrived.has(p.id)).sort((a, b) => worth(b) - worth(a))
  for (const pos of TEMPLATE) {
    const taken = covered.indexOf(pos)
    if (taken >= 0) covered.splice(taken, 1)
    else keep.push(...pool.splice(pool.findIndex((p) => p.position === pos), 1))
  }
  return new Set(keep.map((p) => p.id))
}

function ageSquads(career, rng) {
  const players = {}
  const retired = []
  for (const p of Object.values(career.players)) {
    if (rng.chance(retireChance(p.age + 1, p.overall))) retired.push(p)
    else players[p.id] = agePlayer(p, rng, career.year)
  }
  return { players, retired }
}

// מי שהחוזה שלו נגמר ולא חתם: קבוצת מחשב מחדשת ברגע האחרון לחלק, בעיקר לשחקני מפתח, וכל השאר עוזבים
function expireContracts(career, aged, done, rng) {
  const signed = new Set(done.map((d) => d.playerId))
  const players = {}
  const left = []
  for (const club of Object.values(career.clubs)) {
    const squad = squadOf({ players: aged }, club.id)
    for (const p of squad) {
      if (p.contract > 0 || isUnsigned(career.players[p.id]) || signed.has(p.id)) players[p.id] = p
      else if (club.id !== career.clubId && rng.chance(isKeyPlayer(squad, p) ? 0.5 : 0.3)) players[p.id] = { ...p, contract: p.age >= 31 ? rng.int(1, 2) : rng.int(2, 4), salary: priceOf(p).salary }
      else left.push(p)
    }
  }
  return { players, left }
}

// מי שנשאר במאגר החופשיים לעונה הבאה, אחרי הזדקנות. מי שהיה בלי קבוצה עונה שלמה פורש.
const agePool = (career, rng) =>
  Object.values(career.freeAgents)
    .filter((p) => p.idle < IDLE_MAX && !rng.chance(retireChance(p.age + 1, p.overall)))
    .map((p) => toFree(agePlayer(p, rng, career.year)))

// אחרי פרישות והעברות: כל סגל חוזר להיות מלא וחוקי. קבוצת מחשב מחפשת קודם במאגר החופשיים, והצעירים שמצטרפים תמיד מקומיים.
// אצל המשתמש מחלקת הנוער ממלאת את החסר, ורק אם אין בה מישהו בעמדה מגיע שחקן מבחוץ.
function fillSquads(career, aged, arrived, rng, recruit, pool) {
  const players = { ...aged }
  let { nextId } = career
  const joined = []
  const former = new Set(career.manager.stints.filter((s) => s.end).map((s) => s.clubId))
  for (const club of Object.values(career.clubs)) {
    const isUser = club.id === career.clubId
    const squad = squadOf({ players }, club.id)
    // קבוצות מחשב מרעננות את הסגל: השחקן החלש ביותר מפנה מקום לצעיר מבטיח
    if (!isUser && squad.length >= SQUAD_SIZE) {
      const weakest = squad.filter((p) => p.position !== 'GK' && p.age >= 24 && !arrived.has(p.id)).sort((a, b) => worth(a) - worth(b))[0]
      if (weakest) {
        delete players[weakest.id]
        squad.splice(squad.indexOf(weakest), 1)
      }
    }
    for (const position of missingPositions(squad, isUser)) {
      const young = isUser && recruit(position)
      const hired = !isUser && hireFromPool(pool, club, squad, position, rng)
      const p = hired ? hired : young ? resetSeason(toSenior(young, squad, career.year + 1)) : createProspect(rng, { id: `n${nextId++}`, club, position, squad, bonus: isUser ? 0 : intakeBonus(career, club.id) })
      players[p.id] = p
      squad.push(p)
      if (isUser) joined.push(p)
    }
    if (!isUser && squad.length > SQUAD_SIZE) {
      const keep = trim(squad, arrived)
      for (const p of squad) {
        if (keep.has(p.id)) continue
        // סגל רחב שהשארתי במועדון קודם לא נמחק: העודפים עוברים לשוק החופשיים
        if (former.has(club.id)) pool.push(toFree(p))
        delete players[p.id]
      }
    }
  }
  return { players, nextId, joined }
}

// יוקרה זזה עד 2 נקודות לפי המיקום מול הציפיות, ותואר אירופי מוסיף
function renewClubs(career, rankings) {
  const euro = cupWinner(career.fixtures, 'euro')
  const clubs = {}
  for (const ranking of Object.values(rankings)) {
    const expected = [...ranking].sort((a, b) => career.clubs[b].prestige - career.clubs[a].prestige)
    ranking.forEach((id, i) => {
      const club = career.clubs[id]
      const gap = Math.trunc((expected.indexOf(id) - i) / 2)
      const prestige = clamp(club.prestige + clamp(gap + (id === euro ? 1 : 0), -2, 2), 30, 99)
      // תקציב קבוצות המחשב מתיישר לרמה הטבעית שלהן
      const budget = club.id === career.clubId ? club.budget : Math.round((Math.max(0, club.budget) + startingBudget(prestige)) / 2)
      clubs[club.id] = { ...club, prestige, budget }
    })
  }
  return clubs
}

// בלי מועדון אין נוער להזדקן
const noAcademy = { recruit: () => null, finish: (nextId) => ({ youth: noYouth(), fresh: [], nextId }) }

export function startNextSeason(season) {
  if (!isSeasonOver(season)) return season
  const jobless = season.clubId === null
  // קודם כל המושאלים חוזרים לאם. מכאן והלאה הזדקנות, פרישה, חוזים, עסקאות ממתינות והודעות רואים כל שחקן אצל הבעלים שלו.
  const { next: career, ids: returned, home, away } = returnLoans(season)
  const rng = createRng(hashSeed(career.seed, career.year, 'rollover'))
  const seeds = Object.fromEntries(LEAGUES.map((l) => [l.id, finalRanking(career, l.id)]))
  const { players: aged, retired } = ageSquads(career, rng)
  // העברות ממתינות: מתבטלות ומוחזר הכסף אם השחקן פרש, ואחרת מתבצעות לפני השלמת הסגלים
  const done = career.market.pending.filter((d) => aged[d.playerId])
  const cancelled = career.market.pending.filter((d) => !aged[d.playerId])
  let base = career
  for (const d of cancelled) base = d.free ? pay(base, d.to, 'bonus', d.bonus, career.players[d.playerId].name) : pay(base, d.to, 'buy', d.fee, career.players[d.playerId].name)
  const academy = jobless ? noAcademy : rollYouth(base, createRng(hashSeed(career.seed, career.year, 'youthRollover')))
  const { players: staying, left: expired } = expireContracts(career, aged, done, rng)
  const pool = [...agePool(career, rng), ...expired.map(toFree)]
  const filled = fillSquads(base, movePlayers(staying, done), new Set([...returned, ...done.map((d) => d.playerId)]), rng, academy.recruit, pool)
  const { players, joined } = filled
  const { youth, fresh, nextId } = academy.finish(filled.nextId)
  const { next: staffed, left } = renewStaff(base)
  const mine = (list) => list.filter((p) => p.clubId === career.clubId)
  const former = formerPlayers(career, retired)
  let next = openSeason({
    ...base,
    ...closeRecords(career),
    year: career.year + 1,
    clubs: renewClubs(base, seeds),
    players,
    youth,
    staff: staffed.staff,
    staffMarket: jobless ? [] : former,
    sponsors: renewSponsors(base).sponsors,
    board: renewBoard(base).board,
    nextId,
    seeds,
    training: { ...career.training, ...Object.fromEntries(Object.keys(DRILLS).map((k) => [k, (career.training[k] + 50) / 2])) },
    freeAgents: poolOf(pool),
    market: emptyMarket(null, ...[career.market.listed, career.market.loanListed].map((list) => list.filter((id) => players[id]?.clubId === career.clubId))),
  })
  next = buildWeeks(next, SUMMER_WEEKS)
  next = collectSales(next, done)
  next = lockFaces(next, [...new Set([...returned, ...done.map((d) => d.playerId)])].filter((id) => players[id]))
  next = settleCaptains(career, next, new Set(retired.map((p) => p.id)))
  for (const d of cancelled) next = notify(next, 'transfer', `העסקה על ${career.players[d.playerId].name} בוטלה כי הוא פרש. ${d.free ? 'מענק החתימה, אם שולם, הוחזר.' : 'דמי ההעברה הוחזרו.'}`)
  next.lineup = repairLineup(career.lineup, squadOf(next, career.clubId))
  if (home.length) next = notify(next, 'loan', `חזרו אליך מהשאלה: ${home.map((p) => `${p.name} (${p.overall})`).join(', ')}.`.slice(0, 199))
  if (away.length) next = notify(next, 'loan', `ההשאלה הסתיימה, והם חזרו למועדון שלהם: ${away.map((p) => p.name).join(', ')}.`.slice(0, 199))
  for (const p of mine(retired)) {
    const coach = former.find((x) => x.id === `p-${p.id}`)
    next = notify(next, 'retire', `${p.name} פרש ממשחק${coach ? ` פעיל בגיל ${p.age + 1} והצטרף לשוק הצוות. תפקיד: ${roleName(coach.role)}, רמה ${coach.level}` : ` בגיל ${p.age + 1}`}.`)
  }
  for (const p of mine(Object.values(career.players))) {
    const now = isUnsigned(p) && players[p.id]
    if (now?.clubId === career.clubId && !isUnsigned(now)) next = notify(next, 'youth', `${p.name}, בן ${now.age}, חתם על חוזה בוגרים ראשון: ${now.salary} אירו בשבוע.`)
  }
  const gone = mine(expired)
  if (gone.length) next = notify(next, 'contract', `החוזה הסתיים ולא חודש, והם עזבו: ${gone.map((p) => p.name).join(', ')}.`.slice(0, 199))
  for (const p of joined) next = notify(next, 'youth', `${p.name}, בן ${p.age}, צורף להשלמת הסגל.`)
  for (const p of left) next = notify(next, 'staff', `החוזה של ${p.name} (${roleName(p.role)}) הסתיים והוא עזב.`)
  // הקיץ ארוך מכל בדיקה של סקאוט, והחלון נפתח עם העונה
  next = scoutWeek(loanWeek(next), SUMMER_WEEKS)
  const opened = `עונת ${seasonLabel(next.year)} נפתחת.`
  if (jobless) return jobsWeek(notify(syncShortlist(next), 'season', opened))
  return jobsWeek(notify(contractNotice(shortlistWeek(next)), 'season', `${opened} ${fresh.length} שחקנים חדשים הצטרפו לקבוצת עד 16.`))
}
