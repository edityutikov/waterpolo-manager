// שוק המאמנים, רק במצב 'manager': career.jobs. משרות פתוחות, פניות, הצעות ומו"מ.
// הכל דטרמיניסטי מ-seed, שנה ותאריך. המספרים והטקסטים ב-src/data/jobs.js.

import { COACH } from '../data/board.js'
import {
  CHANCES, COOLDOWN_WEEKS, INTEREST, JOB, JOB_TEXT, ODDS, POACH, RESCUE, SEASON_END, SEASON_SACK,
} from '../data/jobs.js'
import { LEAGUES, LEAGUE_BY_ID } from '../data/leagues.js'
import { leaguePace } from './board.js'
import { answerTerms, limitAt, openingTerms, termsBlock } from './boardDeals.js'
import { addDays, buildCalendar, daysBetween, endDate, isSeasonOver, weekOf } from './calendar.js'
import { notify } from './inbox.js'
import { boardRuns, currentStint, isJobless, squadLevel, startReputation, trophyOf } from './manager.js'
import { finalRanking, leagueTable } from './playoffs.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { leagueClubIds } from './squads.js'
import { switchClub } from './switchClub.js'

export function createJobs() {
  return { vacancies: [], offers: [], talk: null, hired: {}, calls: [], recap: false }
}

const round1 = (v) => Math.round(v * 10) / 10
const active = (career) => boardRuns(career) && Boolean(career.jobs)
const withJobs = (career, patch) => ({ ...career, jobs: { ...career.jobs, ...patch } })
const rngOf = (career, ...key) => createRng(hashSeed(career.seed, career.year, career.date, ...key))
const nameOf = (career, clubId) => career.clubs[clubId].name

export const vacancyOf = (career, clubId) => career.jobs?.vacancies.find((v) => v.clubId === clubId) ?? null
export const offerOf = (career, clubId) => career.jobs?.offers.find((o) => o.clubId === clubId) ?? null

// מועדון שעזבתי לפני פחות משנה
const isRecent = (career, clubId) =>
  career.manager.stints.some((s) => s.clubId === clubId && s.end && daysBetween(s.end.date, career.date) < JOB.recentDays)
const barred = (career, clubId) => clubId === career.clubId || isRecent(career, clubId)
const cooling = (career, clubId) => {
  const date = career.jobs.hired[clubId]
  return Boolean(date) && daysBetween(date, career.date) < COOLDOWN_WEEKS * 7
}

// מקום לפי יוקרה בתוך הליגה: clubId -> 1..n
const prestigeOrder = (career, leagueId) =>
  leagueClubIds(career, leagueId).sort((a, b) => career.clubs[b].prestige - career.clubs[a].prestige || a.localeCompare(b, 'en', { numeric: true }))

// ---------- סיכוי ----------

function marginOf(career, clubId) {
  const { manager, clubs, date } = career
  const club = clubs[clubId]
  const vacancy = vacancyOf(career, clubId)
  const open = vacancy ? Math.floor(daysBetween(vacancy.since, date) / 7) : 0
  const required = startReputation(club.prestige) - Math.min(ODDS.maxDrop, open * ODDS.weekDrop)
  const trophies = manager.stints.slice(-2).reduce((s, t) => s + t.trophies.league + t.trophies.cup + t.trophies.euro, 0)
  const known = manager.stints.some((s) => clubs[s.clubId]?.leagueId === club.leagueId)
  const score = round1(manager.reputation + Math.min(ODDS.maxTrophies, trophies * ODDS.trophy) + (known ? ODDS.league : 0))
  return { required, score, margin: score - required }
}

export function chanceOf(career, clubId) {
  const { required, score, margin } = marginOf(career, clubId)
  const p = offerOf(career, clubId) ? 1 : clamp(ODDS.base + margin / ODDS.span, ODDS.min, ODDS.max)
  const level = p >= CHANCES.high.from ? 'high' : p >= CHANCES.mid.from ? 'mid' : 'low'
  return { p, level, name: CHANCES[level].name, required, score }
}

// ---------- תצוגה ----------

function viewOf(career, clubId, table) {
  const club = career.clubs[clubId]
  const rows = table(club.leagueId)
  const vacancy = vacancyOf(career, clubId)
  const offer = offerOf(career, clubId)
  const until = offer?.until ?? vacancy?.until ?? career.date
  return {
    clubId,
    club,
    league: LEAGUE_BY_ID[club.leagueId],
    position: rows.some((r) => r.played) ? rows.findIndex((r) => r.clubId === clubId) + 1 : null,
    teams: rows.length,
    strength: Math.round(squadLevel(career, clubId)),
    budget: club.budget,
    vacancy,
    offer,
    chance: chanceOf(career, clubId),
    weeksLeft: Math.max(1, Math.ceil(daysBetween(career.date, until) / 7)),
  }
}

// טבלה לכל ליגה פעם אחת בקריאה
function tables(career, build = leagueTable) {
  const cache = {}
  return (leagueId) => (cache[leagueId] ??= build(career, leagueId))
}

export const jobView = (career, clubId) => viewOf(career, clubId, tables(career))

export function vacancyList(career) {
  if (!active(career)) return []
  const table = tables(career)
  const rank = (v) => (v.offer ? 0 : v.vacancy.answer?.ok === false ? 2 : 1)
  return career.jobs.vacancies
    .filter((v) => !barred(career, v.clubId))
    .map((v) => viewOf(career, v.clubId, table))
    .sort((a, b) => rank(a) - rank(b) || b.chance.p - a.chance.p || a.clubId.localeCompare(b.clubId, 'en', { numeric: true }))
}

export function fitJobs(career) {
  if (!active(career)) return []
  return career.jobs.vacancies
    .map((v) => v.clubId)
    .filter((id) => !applyBlock(career, id) && chanceOf(career, id).level !== 'low')
}

// ---------- פנייה ----------

export function applyBlock(career, clubId) {
  if (!active(career) || !isJobless(career)) return JOB_TEXT.notJobless
  if (isRecent(career, clubId)) return JOB_TEXT.recent
  const vacancy = vacancyOf(career, clubId)
  if (!vacancy) return JOB_TEXT.noVacancy
  if (vacancy.answer) return JOB_TEXT.answered
  const { talk } = career.jobs
  return talk && talk.clubId !== clubId ? JOB_TEXT.otherTalk : null
}

const luckOf = (career, clubId) => createRng(hashSeed(career.seed, career.year, 'job', clubId)).range(0, COACH.luck)

function talkFor(career, clubId) {
  const { margin } = marginOf(career, clubId)
  let interest = clamp(Math.round(INTEREST.base + INTEREST.perMargin * margin), INTEREST.min, INTEREST.max)
  if (offerOf(career, clubId)?.kind === 'rescue') interest = Math.max(interest, INTEREST.rescue)
  return { clubId, ...openingTerms(interest, luckOf(career, clubId)), interest }
}

const answerVacancy = (career, clubId, answer) =>
  career.jobs.vacancies.map((v) => (v.clubId === clubId ? { ...v, answer } : v))

export function applyJob(career, clubId) {
  if (applyBlock(career, clubId)) return career
  const vacancy = vacancyOf(career, clubId)
  const { p, score, required } = chanceOf(career, clubId)
  // לפי המשרה ולא לפי התאריך: טעינה מחדש לא משנה את התשובה
  const ok = createRng(hashSeed(career.seed, 'jobAnswer', clubId, vacancy.since)).next() < p
  const name = nameOf(career, clubId)
  const text = ok
    ? JOB_TEXT.accepted(name)
    : score >= required
      ? JOB_TEXT.beaten(name, score, required)
      : JOB_TEXT.tooLow(name, career.manager.reputation, score, required)
  const talk = ok ? talkFor(career, clubId) : career.jobs.talk
  return notify(withJobs(career, { vacancies: answerVacancy(career, clubId, { ok, text }), talk }), 'job', text)
}

// ---------- משא ומתן ----------

export function openTalk(career, clubId) {
  if (!active(career) || career.jobs.talk || !offerOf(career, clubId)) return career
  return withJobs(career, { talk: talkFor(career, clubId) })
}

const limitOf = (career) => {
  const { clubId, interest } = career.jobs.talk
  const luck = luckOf(career, clubId)
  return (years, goal) => limitAt(interest, luck, years, goal)
}

export function jobTalkBlock(career, terms) {
  if (!active(career) || !career.jobs.talk) return JOB_TEXT.noTalk
  return terms ? termsBlock(career.jobs.talk, terms, limitOf(career)) : null
}

export function negotiateJob(career, terms) {
  if (!active(career) || !terms || jobTalkBlock(career, terms)) return career
  const { talk } = career.jobs
  const counter = answerTerms(talk, terms, limitOf(career))
  if (counter) return withJobs(career, { talk: counter })
  const { years, goal, bonus } = terms
  return switchClub(career, talk.clubId, { years, goal, bonus })
}

export function dropJob(career, clubId) {
  if (!active(career)) return career
  const { jobs } = career
  const offer = offerOf(career, clubId)
  const talking = jobs.talk?.clubId === clubId
  if (!offer && !talking) return career
  const accepted = vacancyOf(career, clubId)?.answer?.ok
  let next = withJobs(career, {
    offers: jobs.offers.filter((o) => o.clubId !== clubId),
    talk: talking ? null : jobs.talk,
    vacancies: accepted ? answerVacancy(career, clubId, { ok: false, text: JOB_TEXT.gaveUp }) : jobs.vacancies,
  })
  // נאמנות: מאמן מועסק שדחה הצעה מקבל קצת אמון
  if (offer?.kind === 'poach' && !isJobless(career) && career.board) {
    const { board } = career
    const log = [...board.log, { date: career.date, key: 'loyal', delta: JOB.loyalTrust }].slice(-JOB.maxLog)
    next = { ...next, board: { ...board, trust: Math.min(100, board.trust + JOB.loyalTrust), log } }
  }
  return next
}

// ---------- השבוע ----------

// מסיר מה שפג: משרות, הצעות ומו"מ שאין לו על מה להישען
function expire(career) {
  const { jobs, date } = career
  const hired = Object.fromEntries(Object.entries(jobs.hired).filter(([, d]) => daysBetween(d, date) < COOLDOWN_WEEKS * 7))
  const vacancies = []
  for (const v of jobs.vacancies) {
    if (v.clubId === career.clubId) continue
    if (v.until <= date) hired[v.clubId] = date
    else vacancies.push(v)
  }
  const offers = jobs.offers.filter((o) => o.until > date && o.clubId !== career.clubId)
  const gone = jobs.offers.filter((o) => o.until <= date)
  let { talk } = jobs
  if (talk && !offers.some((o) => o.clubId === talk.clubId) && !vacancies.some((v) => v.clubId === talk.clubId && v.answer?.ok)) talk = null
  let next = withJobs(career, { vacancies, offers, talk, hired, calls: jobs.calls.slice(-JOB.maxCalls) })
  for (const o of gone) next = notify(next, 'job', JOB_TEXT.offerExpired(nameOf(career, o.clubId)))
  if (jobs.talk && !talk && !gone.some((o) => o.clubId === jobs.talk.clubId)) {
    next = notify(next, 'job', JOB_TEXT.talkExpired(nameOf(career, jobs.talk.clubId)))
  }
  return next
}

const vacancy = (career, clubId, reason, until) => ({ clubId, reason, since: career.date, until, answer: null })

// פיטורים במהלך העונה: קבוצה שנמצאת הרבה מתחת למקום שלה לפי יוקרה
function seasonSackings(career, table) {
  const { gap, chance, played, max, weeks } = SEASON_SACK
  const rng = rngOf(career, 'sack')
  const vacancies = [...career.jobs.vacancies]
  for (const { id: leagueId } of LEAGUES) {
    const rows = table(leagueId)
    const order = prestigeOrder(career, leagueId)
    for (let i = 0; i < rows.length; i++) {
      const { clubId } = rows[i]
      const behind = i - order.indexOf(clubId)
      if (rows[i].played < played || behind < gap || vacancies.length >= max) continue
      if (barred(career, clubId) || cooling(career, clubId) || vacancies.some((v) => v.clubId === clubId)) continue
      if (rng.chance(chance * (behind - gap + 1))) vacancies.push(vacancy(career, clubId, 'sacked', addDays(career.date, 7 * rng.int(...weeks))))
    }
  }
  return vacancies.length === career.jobs.vacancies.length ? career : withJobs(career, { vacancies })
}

const nextSeasonDate = (career, week) => buildCalendar(career.year + 1).find((e) => e.week === week).date

// בסוף העונה: פיטורים וחוזים שנגמרים. המשרות פתוחות עד שבוע 2-3 בעונה הבאה.
function seasonEndVacancies(career) {
  // כבר רץ בתאריך הזה: יש משרה מהיום שנמשכת אל העונה הבאה
  if (career.jobs.vacancies.some((v) => v.since === career.date && daysBetween(v.since, v.until) > 60)) return career
  const { gap, perGap, maxSack, contract, min, bottom, max, until } = SEASON_END
  const rng = rngOf(career, 'seasonVacancies')
  const clubs = LEAGUES.flatMap(({ id: leagueId }) => {
    const order = prestigeOrder(career, leagueId)
    const low = order.slice(order.length - Math.floor(order.length / 3))
    return finalRanking(career, leagueId).map((clubId, i) => ({ clubId, behind: i - order.indexOf(clubId), low: low.includes(clubId), roll: rng.next() }))
  })
  const open = career.jobs.vacancies
  const free = clubs.filter((c) => !barred(career, c.clubId) && !cooling(career, c.clubId) && !open.some((v) => v.clubId === c.clubId))
  const picked = []
  const full = () => open.length + picked.length >= max
  const take = (c, reason) => {
    if (full() || picked.some((v) => v.clubId === c.clubId)) return
    picked.push(vacancy(career, c.clubId, reason, nextSeasonDate(career, rng.int(...until))))
  }
  const reasonOf = (c) => (c.behind >= gap ? 'sacked' : 'contract')
  const worst = [...free].sort((a, b) => b.behind - a.behind || a.roll - b.roll)

  // קודם שתי משרות בתחתית, אחר כך לפי ההגרלה, ולבסוף השלמה עד המינימום
  const lowOpen = open.filter((v) => clubs.find((c) => c.clubId === v.clubId)?.low).length
  for (const c of worst.filter((x) => x.low).slice(0, Math.max(0, bottom - lowOpen))) take(c, reasonOf(c))
  for (const c of worst) {
    if (c.behind >= gap ? c.roll < Math.min(maxSack, perGap * c.behind) : c.roll < contract) take(c, reasonOf(c))
  }
  for (const c of worst) if (open.length + picked.length < min) take(c, reasonOf(c))
  return withJobs(career, { vacancies: [...open, ...picked] })
}

// הצעה חדשה. לכל הצעה יש משרה פתוחה שנסגרת לא לפניה.
function sendOffer(career, clubId, kind, until) {
  const { jobs, date } = career
  const found = vacancyOf(career, clubId)
  const opened = found
    ? { ...found, answer: null, until: found.until > until ? found.until : until }
    : vacancy(career, clubId, 'sacked', until)
  const next = withJobs(career, {
    vacancies: found ? jobs.vacancies.map((v) => (v === found ? opened : v)) : [...jobs.vacancies, opened],
    offers: [...jobs.offers, { clubId, kind, since: date, until }],
    calls: [...jobs.calls, { date, kind }].slice(-JOB.maxCalls),
  })
  return notify(next, 'job', JOB_TEXT[kind](nameOf(career, clubId)))
}

// רשת ביטחון: מאמן פנוי לא נשאר בלי אפשרות אמיתית
function rescueWeek(career) {
  const { jobs, date } = career
  if (jobs.offers.length || jobs.talk) return career
  if (daysBetween(currentStint(career).end.date, date) < RESCUE.wait) return career
  if (jobs.vacancies.some((v) => !v.answer && !barred(career, v.clubId) && chanceOf(career, v.clubId).level === 'high')) return career

  const low = LEAGUES.flatMap(({ id }) => prestigeOrder(career, id).filter((c) => !barred(career, c)).slice(-RESCUE.perLeague))
  let pool = low.filter((id) => {
    const { required, score } = marginOf(career, id)
    return required <= score
  })
  if (!pool.length) {
    pool = Object.values(career.clubs)
      .filter((c) => !barred(career, c.id))
      .sort((a, b) => a.prestige - b.prestige || a.id.localeCompare(b.id, 'en', { numeric: true }))
      .slice(0, RESCUE.world)
      .map((c) => c.id)
  }
  const rested = pool.filter((id) => !cooling(career, id))
  return sendOffer(career, rngOf(career, 'rescue').pick(rested.length ? rested : pool), 'rescue', addDays(date, RESCUE.days))
}

const wonTrophy = (career) => {
  const { since } = currentStint(career)
  return career.fixtures.some((f) => (!since || f.date >= since) && trophyOf(career, f))
}

// מועדון גדול יותר פונה למאמן מועסק שמצליח
function poachWeek(career, table) {
  const { jobs, board, date } = career
  if (!board || board.trust < POACH.trust || board.ultimatum || jobs.offers.length || jobs.talk) return career
  const over = isSeasonOver(career)
  const week = weekOf(career)
  if (!over && !(week >= POACH.winter[0] && week <= POACH.winter[1]) && week < POACH.spring) return career
  const sent = jobs.calls.filter((c) => c.kind === 'poach')
  if (sent.filter((c) => c.date >= career.calendar[0].date).length >= POACH.perSeason) return career
  if (sent.length && daysBetween(sent.at(-1).date, date) < POACH.gapDays) return career
  const rng = rngOf(career, 'poach')
  if (!rng.chance(over ? POACH.endChance : POACH.chance)) return career
  if (leaguePace(career) === 'behind' && !wonTrophy(career)) return career

  const mine = career.clubs[career.clubId].prestige
  const suitable = Object.values(career.clubs)
    .filter((c) => {
      const step = c.prestige - mine
      return step >= POACH.step[0] && step <= POACH.step[1] && !barred(career, c.id) && marginOf(career, c.id).margin >= POACH.margin
    })
    .map((c) => c.id)
  let pool = suitable.filter((id) => vacancyOf(career, id))
  if (!pool.length) {
    // אין משרה פתוחה: מועדון שמאכזב מוכן להיפרד מהמאמן שלו בשבילך
    pool = suitable.filter((id) => {
      if (cooling(career, id)) return false
      const { leagueId } = career.clubs[id]
      return table(leagueId).findIndex((r) => r.clubId === id) > prestigeOrder(career, leagueId).indexOf(id)
    })
  }
  if (!pool.length) return career
  const until = over ? nextSeasonDate(career, POACH.nextWeek) : addDays(date, 7 * rng.int(...POACH.weeks))
  return sendOffer(career, rng.pick(pool), 'poach', until)
}

// נקרא בסוף כל שבוע, אחרי המעבר לתאריך החדש, וגם אחרי פתיחת עונה
export function jobsWeek(career) {
  if (!active(career)) return career
  const table = tables(career)
  let next = expire(career)
  if (career.date >= endDate(career.calendar)) next = seasonEndVacancies(next)
  else if (weekOf(career) <= SEASON_SACK.week) next = seasonSackings(next, table)
  return isJobless(next) ? rescueWeek(next) : poachWeek(next, table)
}
