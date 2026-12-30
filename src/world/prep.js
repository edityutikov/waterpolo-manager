import { ZONES } from '../data/tactics.js'
import { CAMP_FOCUSES, FRIENDLY_COST, GAME_KINDS, MAX_GUESTS, PLACE_MORALE, PREP_NAMES, YOUTH_SIDE, campLevel, formatOf } from '../data/prep.js'
import { captainOf } from './captain.js'
import { campCost, campPlace, campRivals, runCamp, validCamp } from './camp.js'
import { SEASON_WEEKS, breakOf, isSeasonOver, weekOf } from './calendar.js'
import { gameShare, playSharpness } from './condition.js'
import { winnerOf } from './cups.js'
import { pay, weeklySponsor } from './finance.js'
import { notify } from './inbox.js'
import { aggravate, contactInjuries, rollInjuries } from './injuries.js'
import { emptySlots, healthyLineup, lineupIds, swapPlayers } from './lineup.js'
import { quickSim } from './quickSim.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { guestsOf, prepNow, rosterOf, squadOf } from './squads.js'
import { actualIncome, appearanceFee, candidates, finals, forecast, ranking, schedule } from './tournament.js'
import { raiseDrills } from './training.js'
import { isIdle } from './weekView.js'

// אירועי ההכנה: career.prep, לכל היותר אחד בשבוע, ורק בשבוע שבו אין לי משחק רשמי ולא ייתכן שיהיה.
// { id, week, type, cost, started, done, note, games: [{ id, round, home, away, knockout, name?, result }], guests, official, camp?, tournament? }
// המשחקים לא נכנסים ל-career.fixtures ולא לסטטיסטיקה של השחקנים, ולכן שום דבר רשמי לא רואה אותם.
// official = ההרכב הרשמי ברגע שהאירוע התחיל. הוא חוזר כמו שהיה ברגע שהאירוע נגמר, והאורחים מהנוער יוצאים מהטופס.

const round100 = (v) => Math.round(v / 100) * 100
const isMine = (career, g) => g.home === career.clubId || g.away === career.clubId
const eventAt = (career, week) => career.prep.find((e) => e.week === week)
const setEvent = (career, event) => ({ ...career, prep: career.prep.map((e) => (e.id === event.id ? event : e)) })

// ---------- מה אפשר לקבוע ----------

// למה אי אפשר לקבוע כלום בשבוע הזה. null = אפשר.
export function weekBlock(career, week) {
  if (isSeasonOver(career) || week < weekOf(career)) return 'השבוע הזה כבר עבר'
  if (eventAt(career, week)) return 'כבר נקבע אירוע לשבוע הזה'
  return isIdle(career, career.clubId, week) ? null : 'יש השבוע משחק רשמי, או שעוד ייתכן שיהיה'
}

// מחנה וטורניר: פעם אחת בכל פגרה
export function breakBlock(career, week, type) {
  const period = breakOf(career, week)
  if (!period) return 'אפשר רק בטרום-עונה ובפגרת החורף'
  return career.prep.some((e) => e.type === type && breakOf(career, e.week) === period) ? `כבר נקבע ${PREP_NAMES[type]} בפגרה הזו` : null
}

const weeksAhead = (career) => Array.from({ length: SEASON_WEEKS - weekOf(career) }, (_, i) => weekOf(career) + i)
// השבוע הקרוב שאפשר לקבוע בו אירוע. undefined = אין כזה עד סוף העונה.
export const nextFreeWeek = (career) => weeksAhead(career).find((week) => !weekBlock(career, week))

// הפגרה הנוכחית, או הקרובה: מה כבר נקבע בה ומה עוד אפשר. null = אין עוד פגרה העונה.
export function breakStatus(career) {
  const weeks = isSeasonOver(career) ? [] : weeksAhead(career)
  const period = weeks.map((week) => breakOf(career, week)).find(Boolean)
  if (!period) return null
  const free = weeks.some((week) => breakOf(career, week) === period && !weekBlock(career, week))
  const items = ['camp', 'tournament'].map((type) => ({ type, free, event: career.prep.find((e) => e.type === type && breakOf(career, e.week) === period) }))
  return { period, items }
}

const costBlock = (career, cost) => (cost > 0 && cost > career.clubs[career.clubId].budget ? 'אין מספיק כסף בקופה' : null)

// היריבות לשבוע הזה: שתיים מהמדינה, אחת מאירופה וקבוצת הנוער. אותו שבוע נותן תמיד אותן יריבות.
export function friendlyRivals(career, week) {
  const me = career.clubs[career.clubId]
  const unit = weeklySponsor(me)
  const rng = createRng(hashSeed(career.seed, career.year, 'friendly', week))
  const free = Object.values(career.clubs).filter((c) => c.id !== me.id && isIdle(career, c.id, week))
  const near = (list) => list.sort((a, b) => Math.abs(a.prestige - me.prestige) - Math.abs(b.prestige - me.prestige) || a.id.localeCompare(b.id)).slice(0, 4)
  const local = free.filter((c) => c.leagueId === me.leagueId)
  const strong = local.filter((c) => c.prestige > me.prestige)
  const even = near(local.filter((c) => c.prestige <= me.prestige))
  const abroad = free.filter((c) => c.leagueId !== me.leagueId)
  // מבחן איכותי: חזקה ממני במעט, ולצמרת עצמה: מהקרובות אליה
  const better = abroad.filter((c) => c.prestige >= me.prestige && c.prestige <= me.prestige + 18)
  const list = []
  const add = (pool, kind) => {
    const left = pool.filter((c) => !list.some((x) => x.id === c.id))
    if (left.length) list.push({ id: rng.pick(left).id, kind, cost: round100(unit * FRIENDLY_COST[kind]) })
  }
  if (even.length) add(even, 'local')
  if (strong.length) add(near(strong), 'strong')
  else add(even, 'local')
  add(better.length >= 3 ? better : near(abroad), 'euro')
  return [...list, { id: YOUTH_SIDE, kind: 'youth', cost: 0 }]
}

// ---------- קביעה וביטול ----------

function book(career, week, type, cost, extra, note) {
  if (weekBlock(career, week) || costBlock(career, cost)) return career
  const event = { id: `prep-${week}`, week, type, cost, started: false, done: false, note: '', guests: [], official: null, games: [], ...extra }
  const paid = pay(career, career.clubId, type, -cost, note)
  return { ...paid, prep: [...career.prep, event].sort((a, b) => a.week - b.week) }
}

const single = (week, home, away, i = 0) => ({ id: `prep-${week}-${i}-0`, round: i, home, away, knockout: false, result: null })

export function bookFriendly(career, week, rivalId) {
  if (weekBlock(career, week)) return career
  const rival = friendlyRivals(career, week).find((r) => r.id === rivalId)
  if (!rival) return career
  return book(career, week, 'friendly', rival.cost, { games: [single(week, career.clubId, rivalId)] }, `מול ${sideClub(career, rivalId).short}`)
}

export function bookCamp(career, week, level, focus, drills = []) {
  if (!validCamp(level, focus, drills) || weekBlock(career, week) || breakBlock(career, week, 'camp')) return career
  const rivals = campRivals(career, week, level)
  const camp = { level, focus, drills, place: campPlace(career, level, rivals), drain: 0 }
  return book(career, week, 'camp', campCost(career, level), { camp, games: rivals.map((id, i) => single(week, career.clubId, id, i)) }, campLevel(level).name)
}

export function tournamentBlock(career, week, format, clubs) {
  const f = formatOf(format)
  if (!f) return 'פורמט לא מוכר'
  const known = candidates(career, week).map((c) => c.id)
  if (clubs.length !== f.teams - 1 || new Set(clubs).size !== clubs.length || !clubs.every((id) => known.includes(id))) return `צריך להזמין ${f.teams - 1} קבוצות`
  if (clubs.some((id) => appearanceFee(career, id) === null)) return 'אחת הקבוצות לא מוכנה לבוא'
  return costBlock(career, forecast(career, format, clubs).cost)
}

export function bookTournament(career, week, format, clubs) {
  if (weekBlock(career, week) || breakBlock(career, week, 'tournament') || tournamentBlock(career, week, format, clubs)) return career
  const { cost, income } = forecast(career, format, clubs)
  // בפיינל-פור החזקה נגד החלשה: אני משחק נגד האחרונה אם אני הבכירה, וכן הלאה
  const seeded = [career.clubId, ...clubs].sort((a, b) => career.clubs[b].prestige - career.clubs[a].prestige || a.localeCompare(b))
  const rival = seeded[3 - seeded.indexOf(career.clubId)]
  const order = format === 'final4' ? [rival, ...clubs.filter((id) => id !== rival)] : clubs
  const id = `prep-${week}`
  return book(career, week, 'tournament', cost, { tournament: { format, clubs, income }, games: schedule(id, format, career.clubId, order) }, formatOf(format).name)
}

export const canCancel = (event) => !event.done && !event.games.some((g) => g.result) && !(event.type === 'camp' && event.started)

// כל עוד לא שוחק משחק ולא יצאו למחנה: הכסף חוזר, וההרכב הרשמי חוזר
export function cancelPrep(career, week) {
  const event = eventAt(career, week)
  if (!event || !canCancel(event)) return career
  const back = pay(career, career.clubId, event.type, event.cost, 'ביטול והחזר')
  return { ...back, prep: career.prep.filter((e) => e !== event), lineup: officialLineup(career, event) }
}

// ---------- מהלך האירוע ----------

const officialLineup = (career, event) => (event.official ? healthyLineup(event.official, squadOf(career, career.clubId)) : career.lineup)

// מתחילים: יוצאים למחנה, נפתחת האפשרות לאורחים, ומשחקים של אחרות בסיבוב שבו אני נח כבר משוחקים
export function startPrep(career) {
  const event = prepNow(career)
  if (!event || event.started) return career
  let next = career
  let started = { ...event, started: true, official: career.lineup }
  if (event.type === 'camp') {
    const { next: after, note, drain } = runCamp(career, event.camp)
    next = after
    started = { ...started, note, camp: { ...event.camp, drain } }
  }
  next = playOthers(setEvent(next, started))
  // מי שנפצע במחנה יוצא מהטופס
  return prepNow(next).done ? next : { ...next, lineup: healthyLineup(next.lineup, rosterOf(next)) }
}

// מצרף אורח מהנוער, או מוציא אותו. אורח חדש נכנס לספסל במקום המחליף החלש ביותר בתפקידו.
export function toggleGuest(career, playerId) {
  const event = prepNow(career)
  if (!event?.started || event.done || event.games.some((g) => g.away === YOUTH_SIDE)) return career
  if (event.guests.includes(playerId)) {
    const next = setEvent(career, { ...event, guests: event.guests.filter((id) => id !== playerId) })
    return { ...next, lineup: healthyLineup(career.lineup, rosterOf(next)) }
  }
  const guest = career.youth.u18.find((p) => p.id === playerId)
  if (!guest || event.guests.length >= MAX_GUESTS) return career
  const next = setEvent(career, { ...event, guests: [...event.guests, playerId] })
  const keeper = guest.position === 'GK'
  const weakest = career.lineup.bench.map((id) => career.players[id]).filter((p) => p && (p.position === 'GK') === keeper).sort((a, b) => a.overall - b.overall || a.id.localeCompare(b.id))[0]
  return { ...next, lineup: (weakest && swapPlayers(career.lineup, weakest.id, playerId, rosterOf(next))) ?? career.lineup }
}

// קבוצה באירוע: מועדון, או הנוער שלי
export function sideClub(career, id) {
  if (id !== YOUTH_SIDE) return career.clubs[id]
  const me = career.clubs[career.clubId]
  return { ...me, name: `${me.name} עד 18`, short: 'נוער עד 18' }
}
export const sideSquad = (career, id) => (id === YOUTH_SIDE ? career.youth.u18 : id === career.clubId ? rosterOf(career) : squadOf(career, id))

const kindOf = (event) => GAME_KINDS[event.type === 'tournament' ? 'tournament' : event.games.some((g) => g.away === YOUTH_SIDE) ? 'youth' : 'friendly']
export const hurtShare = (career) => kindOf(prepNow(career)).hurt

// המשחק הבא שלי באירוע. undefined = אין.
export const nextGame = (career, event = prepNow(career)) => event?.games.find((g) => isMine(career, g) && !g.result)
export const gameSeed = (career, game) => hashSeed(career.seed, career.year, 'match', game.id)

export function simGame(career, game) {
  const mine = [game.home, game.away].map((id) => id === career.clubId)
  return quickSim(sideSquad(career, game.home), sideSquad(career, game.away), gameSeed(career, game), {
    knockout: game.knockout,
    neutral: !mine[0],
    rotate: true,
    lineups: mine.map((x) => (x ? career.lineup : undefined)),
    tactics: mine.map((x) => (x ? career.tactics : undefined)),
    captains: [game.home, game.away].map((id) => captainOf(career, id)),
  })
}

const LOSS = [30, 55] // ירידת הרעננות במשחק רשמי מדומה

function afterGame(p, stat, won, kind, rng) {
  if (!stat?.played) return p
  const lost = stat.stamina === undefined ? rng.range(...LOSS) * gameShare(stat.seconds) : Math.max(0, p.stamina - stat.stamina)
  return {
    ...p,
    stamina: Math.round(clamp(p.stamina - lost * kind.loss, 5, 100)),
    sharpness: playSharpness(p.sharpness, stat.seconds, kind.gain),
    morale: clamp(p.morale + (won ? 1 : 0) + (stat.mood ?? 0), 20, 100),
  }
}

// מעדכן שחקנים בכל מקום שבו הם נמצאים: סגלי המועדונים, והנוער שלי
function updatePlayers(career, change) {
  const players = { ...career.players }
  for (const p of Object.values(players)) players[p.id] = change(p)
  return { ...career, players, youth: { ...career.youth, u18: career.youth.u18.map(change) } }
}

// התרגול של מה ששוחק: התקפה, הגנה וגיבוש תמיד, וסנטר ואזורית לפי הטקטיקה
function drillsOf({ attack, defense }, amount) {
  const gains = { attack: amount, defense: amount, cohesion: amount }
  if (attack.includes('center') || defense.includes('double')) gains.center = amount * 1.5
  if (defense.some((id) => ZONES.has(id))) gains.zonal = amount * 1.5
  return gains
}

function settleGame(career, game, result, tactics) {
  const event = prepNow(career)
  const kind = kindOf(event)
  const rng = createRng(gameSeed(career, game) ^ 0x5bd1e995)
  const winner = result.home === result.away && !result.shootout ? null : winnerOf({ ...game, result })
  const sideOf = new Map([game.home, game.away].flatMap((id) => sideSquad(career, id).map((p) => [p.id, id])))
  const live = Boolean(result.hurt)
  const played = new Set(Object.keys(result.players).filter((id) => result.players[id].played))
  let next = updatePlayers(career, (p) => (sideOf.has(p.id) ? afterGame(p, result.players[p.id], sideOf.get(p.id) === winner, kind, rng) : p))
  next = aggravate(next, played, `aggravate-${game.id}`)
  next = contactInjuries(next, result.hurt ?? [], `contact-${game.id}`)
  next = rollInjuries(next, game.id, (p) => (played.has(p.id) && !live ? kind.risk : 0))
  if (isMine(career, game)) next = { ...next, training: raiseDrills(next.training, drillsOf(tactics, kind.drill)) }
  const saved = { home: result.home, away: result.away, quarters: result.quarters, shootout: result.shootout ?? null }
  return setEvent(next, { ...event, games: event.games.map((g) => (g.id === game.id ? { ...g, result: saved } : g)) })
}

// בין סיבובים בטורניר חוזרת מעט רעננות, לכל מי שמשתתף
function shortRest(career, points) {
  const event = prepNow(career)
  const ids = new Set([career.clubId, ...event.games.flatMap((g) => [g.home, g.away])])
  const guests = new Set(guestsOf(career).map((p) => p.id))
  const resting = (p) => (Object.hasOwn(career.players, p.id) ? ids.has(p.clubId) : guests.has(p.id))
  return updatePlayers(career, (p) => (resting(p) ? { ...p, stamina: Math.min(100, p.stamina + points) } : p))
}

// בין משחקי מחנה, כמו לילה בטורניר
const restBefore = (event, round) => (event.type === 'tournament' ? formatOf(event.tournament.format).rest[round] : 10)

// סוגר כל סיבוב שאין בו יותר משחק שלי, עד המשחק הבא שלי או סוף האירוע
function playOthers(career) {
  let next = career
  for (;;) {
    const event = prepNow(next)
    const open = event.games.filter((g) => !g.result)
    if (!open.length) {
      if (event.tournament?.format !== 'final4' || event.games.length > 2) return finishPrep(next)
      next = shortRest(setEvent(next, { ...event, games: [...event.games, ...finals(event, career.clubId)] }), restBefore(event, 1))
      continue
    }
    const { round } = open[0]
    const now = open.filter((g) => g.round === round)
    if (now.some((g) => isMine(career, g))) return next
    for (const g of now) next = settleGame(next, g, simGame(next, g))
    if (prepNow(next).games.some((g) => g.round > round)) next = shortRest(next, restBefore(event, round + 1))
  }
}

// המשחק הבא שלי. result = מהמשחק החי, ובלעדיו סימולציה מהירה עם ההרכב והטקטיקה שלי.
export function playPrepGame(career, gameId, result) {
  const event = prepNow(career)
  const game = nextGame(career, event)
  if (!event?.started || event.done || game?.id !== gameId || emptySlots(career.lineup).length) return career
  let next = settleGame(career, game, result ?? simGame(career, game), result?.tactics?.[game.home === career.clubId ? 0 : 1] ?? career.tactics)
  const { games } = prepNow(next)
  const roundOpen = games.filter((g) => !g.result && g.round === game.round)
  for (const g of roundOpen) next = settleGame(next, g, simGame(next, g))
  if (games.some((g) => g.round > game.round)) next = shortRest(next, restBefore(event, game.round + 1))
  next = playOthers(next)
  return prepNow(next).done ? next : { ...next, lineup: healthyLineup(next.lineup, rosterOf(next)) }
}

const scoreText = (career, g) => {
  const home = g.home === career.clubId
  const { result: r } = g
  const [a, b] = home ? [r.home, r.away] : [r.away, r.home]
  const verb = winnerText(career, g)
  return `${verb} \u2066${a}:${b}\u2069${r.shootout ? ' בפנדלים' : ''} מול ${sideClub(career, home ? g.away : g.home).short}`
}
const winnerText = (career, g) => (g.result.home === g.result.away && !g.result.shootout ? 'תיקו' : winnerOf(g) === career.clubId ? 'ניצחון' : 'הפסד')

const PLACES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי']

function finishTournament(career, event) {
  const order = ranking(event, career.clubId)
  const place = order.indexOf(career.clubId)
  const income = actualIncome(career, event)
  const morale = new Map(PLACE_MORALE.map((points, i) => [order[i], points]))
  let next = pay(career, career.clubId, 'tournament', income, 'הכנסות מכרטיסים')
  next = updatePlayers(next, (p) => (Object.hasOwn(career.players, p.id) && morale.has(p.clubId) ? { ...p, morale: clamp(p.morale + morale.get(p.clubId), 20, 100) } : p))
  const note = place === 0 ? `זכיתם בטורניר הידידות שלכם! המורל עלה ב-${PLACE_MORALE[0]}.` : `סיימתם במקום ה${PLACES[place]} בטורניר. הזוכה: ${career.clubs[order[0]].short}.`
  return { next, note: `${note} הכנסות מכרטיסים: \u2066€${income.toLocaleString('en-US')}\u2069.` }
}

// האירוע נגמר: האורחים יוצאים, וההרכב הרשמי חוזר בלי מי שנפצע בינתיים
function finishPrep(career) {
  const event = prepNow(career)
  let next = career
  let { note } = event
  if (event.type === 'tournament') ({ next, note } = finishTournament(career, event))
  else if (event.games.length) note = `${note} ${event.games.map((g) => scoreText(career, g)).join(', ')}.`.trim()
  note = note.slice(0, 160)
  next = setEvent(next, { ...event, note, done: true, guests: [], official: null })
  next = { ...next, lineup: officialLineup(next, event) }
  return notify(next, 'prep', `${PREP_NAMES[event.type]}: ${note}`)
}

// האורחים שרשומים למשחק הבא
export function registeredGuests(career) {
  const ids = new Set(lineupIds(career.lineup))
  return guestsOf(career).filter((p) => ids.has(p.id))
}

export function prepTitle(career, { type, games, camp, tournament }) {
  if (type === 'friendly') return `מול ${sideClub(career, games[0].away).short}`
  if (type === 'tournament') return formatOf(tournament.format).name
  return `${campLevel(camp.level).name}, ${CAMP_FOCUSES.find((f) => f.id === camp.focus).name}`
}
