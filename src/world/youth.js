import { boostOf } from '../data/awards.js'
import { WEIGHTS, attrsOf } from '../data/positions.js'
import { WEEK_SHARE, eventsOn, isSeasonOver as isOver } from './calendar.js'
import { DEFAULT_SESSIONS, loadOf } from '../data/training.js'
import { playSharpness, restSharpness, summerSharpness, trainingFloor } from './condition.js'
import { captainOf } from './captain.js'
import { growLeadership } from './experience.js'
import { facilityEffect } from './facilities.js'
import { lockFaces } from './faces.js'
import { notify } from './inbox.js'
import { repairLineup } from './lineup.js'
import { pay } from './finance.js'
import { placeGraduate, releaseCost } from './freeAgents.js'
import { AUTO_YEARS, CONTRACT_AGE, FIELD_TEMPLATE, createPlayer, freeNumber, isUnsigned, levelOf, priceOf, resetSeason, roundTo, switchLevel, withAttrs } from './players.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { futureSquadOf, leaveBlock, roomBlock, squadOf } from './squads.js'
import { effect, potentialError, staffOf } from './staff.js'
import { forgetPlayer, pendingDeal } from './transfers.js'
import { playYouthRound, youthPosition } from './youthLeague.js'

// מחלקת הנוער נשמרת רק למועדון של המשתמש:
// career.youth = { u18: [שחקנים], u16: [שחקנים], watch: { id: הדירוג בעדכון האחרון }, tables: { u18, u16 } }
// שחקן נוער הוא שחקן רגיל, עם marks: הדירוג המדויק ב-8 השבועות האחרונים.
// contract גדול מ-0: כבר יש לו חוזה בוגרים, והשכר שלו משולם גם בנוער. לכל השאר אין שכר, גם אחרי הקידום ועד גיל 19.
// elsewhere: { season, ratings } של הרמה השנייה, נוער או בוגרים, כדי ששערי נוער לא ייספרו בבוגרים.

export const LAYERS = ['u18', 'u16']
export const LAYER_NAMES = { u18: 'עד 18', u16: 'עד 16' }
export const LAYER_MIN = 15
export const LAYER_MAX = 22
export const LAYER_KEEPERS = [2, 3]
const TARGET = 19
const MIN_INTAKE = 5
export const PROMOTE_AGE = 16
export const GRADUATE_AGE = 18 // בסוף העונה הוא מגיע ל-19 וחייב לעלות או לעזוב
const REPORT_EVERY = 4 // מחזורים
const WATCH_STEP = 2 // כמה נקודות דירוג שוות עדכון על שחקן במעקב

// כמה נקודות חסרות לפוטנציאל בכל גיל, והחלק מהן שנסגר בשבוע
const GAP = { 14: 27, 15: 23, 16: 19, 17: 15, 18: 11 }
const PACE = 0.0115 * WEEK_SHARE
export const MARKS = 8

const isKeeper = (p) => p.position === 'GK'
const byOverall = (a, b) => b.overall - a.overall || a.id.localeCompare(b.id)
export const youthPlayers = (career) => LAYERS.flatMap((layer) => career.youth[layer])
export const layerOf = (career, id) => LAYERS.find((layer) => career.youth[layer].some((p) => p.id === id))

export const exactOverall = (p) => attrsOf(p.position).reduce((s, key) => s + p.attrs[key] * WEIGHTS[p.position][key], 0)

// ---------- יצירה ----------

// מפעל שחקנים מקומיים לריצה אחת. nextId מתקדם בתוכו.
function factory(career, rng) {
  const club = career.clubs[career.clubId]
  const intake = effect(career, 'youth', 'intake') + facilityEffect(career, 'academy', 'intake')
  const used = new Set([...squadOf(career, club.id), ...(career.youth?.u18 ?? []), ...(career.youth?.u16 ?? [])].map((p) => p.name))
  const maker = {
    nextId: career.nextId,
    make(position, age, squad) {
      const gap = Math.max(4, GAP[age] + rng.gauss() * 2.5)
      const potential = levelOf(club.prestige) - 6 + intake + rng.gauss() * 6
      const p = createPlayer(rng, { id: `y${maker.nextId++}`, club, position, number: freeNumber(squad, position), age, base: potential - gap, growth: gap, used, local: true })
      return { ...p, marks: [] }
    },
  }
  return maker
}

// העמדה שהכי חסרה בשכבה
function neededPosition(squad, rng) {
  const keepers = squad.filter(isKeeper).length
  if (keepers < LAYER_KEEPERS[0] || (keepers < LAYER_KEEPERS[1] && rng.chance(0.06))) return 'GK'
  const gap = (position) => FIELD_TEMPLATE.filter((x) => x === position).length - squad.filter((p) => p.position === position).length
  return [...new Set(FIELD_TEMPLATE)].sort((a, b) => gap(b) - gap(a))[0]
}

const YOUNGEST = { u18: 16, u16: 14 }
const emptyTables = () => ({ u18: {}, u16: {} })
// למאמן בלי מועדון
export const noYouth = () => ({ u18: [], u16: [], watch: {}, tables: emptyTables() })

// שתי שכבות מלאות. keep = שחקנים שכבר יש ב-עד 18 (המועמדים משמירה ישנה). oldest = הגיל המרבי ב-עד 18.
export function createYouth(career, keep = [], oldest = GRADUATE_AGE) {
  const rng = createRng(hashSeed(career.seed, career.year, 'youth'))
  const maker = factory({ ...career, youth: { u18: keep, u16: [] } }, rng)
  const youth = { ...noYouth(), u18: [...keep] }
  for (const layer of LAYERS) {
    const squad = youth[layer]
    squad.forEach((p, i) => (squad[i] = { ...p, number: freeNumber(squad.slice(0, i), p.position), marks: [] }))
    while (squad.length < TARGET) squad.push(maker.make(neededPosition(squad, rng), rng.int(YOUNGEST[layer], layer === 'u18' ? oldest : PROMOTE_AGE), squad))
  }
  return { ...career, youth, nextId: maker.nextId }
}

// ---------- שמירה על 15-22 שחקנים ו-2-3 שוערים בכל שכבה ----------

const joinLayer = (squad, p) => squad.push({ ...p, number: freeNumber(squad, p.position) })
const remove = (squad, p) => squad.splice(squad.indexOf(p), 1)[0]

function trimLayer(squad) {
  const gone = []
  // מי שיש לו חוזה לא מוותרים עליו כל עוד יש אחר
  const weakest = (list) => [...list].sort((a, b) => isUnsigned(a) - isUnsigned(b) || byOverall(a, b)).at(-1)
  while (squad.filter(isKeeper).length > LAYER_KEEPERS[1]) gone.push(remove(squad, weakest(squad.filter(isKeeper))))
  while (squad.length > LAYER_MAX) gone.push(remove(squad, weakest(squad.filter((p) => !isKeeper(p)))))
  return gone
}

// מקום שהתפנה ב-עד 18 מתמלא בטוב ביותר מ-עד 16, ומקום ב-עד 16 בשחקן מקומי חדש
function fillLayers(youth, maker, rng) {
  const short = (squad) => squad.length < LAYER_MIN || squad.filter(isKeeper).length < LAYER_KEEPERS[0]
  const needsKeeper = (squad) => squad.filter(isKeeper).length < LAYER_KEEPERS[0]
  while (short(youth.u18)) {
    const keeper = needsKeeper(youth.u18)
    const best = youth.u16.filter((p) => isKeeper(p) === keeper && p.age >= 15).sort(byOverall)[0]
    joinLayer(youth.u18, best ? remove(youth.u16, best) : maker.make(neededPosition(youth.u18, rng), rng.int(16, 17), youth.u18))
  }
  while (short(youth.u16)) youth.u16.push(maker.make(neededPosition(youth.u16, rng), rng.int(14, 15), youth.u16))
  for (const layer of LAYERS) trimLayer(youth[layer])
}

const cleanWatch = (youth) => {
  const ids = new Set([...youth.u18, ...youth.u16].map((p) => p.id))
  return { ...youth, watch: Object.fromEntries(Object.entries(youth.watch).filter(([id]) => ids.has(id))) }
}

// ---------- פוטנציאל ומגמה ----------

// 1-5 כוכבים ביחס לרמת המועדון. הסטייה קבועה לכל שחקן, וקטנה ככל שהצוות טוב יותר.
export function starsOf(career, p) {
  const lean = createRng(hashSeed('stars', career.seed, p.id)).range(-1, 1)
  const gap = p.potential + lean * potentialError(career) - levelOf(career.clubs[career.clubId].prestige)
  return gap >= 8 ? 5 : gap >= 3 ? 4 : gap >= -3 ? 3 : gap >= -9 ? 2 : 1
}
export const starsAccuracy = (career) => {
  const error = potentialError(career)
  return error >= 7 ? 'נמוך' : error >= 3 ? 'בינוני' : 'גבוה'
}

export const seasonGain = (p) => p.overall - p.startOverall
// up / flat / down לפי 8 השבועות האחרונים
export function trendOf(p) {
  if (!p.marks?.length) return 'flat'
  const change = exactOverall(p) - p.marks[0]
  return change >= 0.5 ? 'up' : change <= -0.1 ? 'down' : 'flat'
}

// ---------- שבוע בנוער ----------

function develop(p, progress, rng) {
  const now = exactOverall(p)
  const change = Math.max(0, p.potential - now) * PACE * progress * rng.range(-0.4, 2.4)
  const attrs = Object.fromEntries(attrsOf(p.position).map((key) => [key, p.attrs[key] + change * rng.range(0.4, 1.6)]))
  return { ...withAttrs(p, attrs), marks: [...p.marks, Math.round(now * 100) / 100].slice(-MARKS) }
}

const gainText = (p) => `${seasonGain(p) > 0 ? '+' : ''}${seasonGain(p)}`

function youthReport(career) {
  const coach = staffOf(career).youth
  if (!coach || !eventsOn(career).some((e) => e.type === 'league' && e.stage % REPORT_EVERY === REPORT_EVERY - 1)) return career
  const all = youthPlayers(career)
  const rank = (a, b) => seasonGain(b) - seasonGain(a) || byOverall(a, b)
  const watched = all.filter((p) => career.youth.watch[p.id] !== undefined).sort(rank).slice(0, 2)
  const top = all.filter((p) => !watched.includes(p)).sort(rank)[0]
  const line = (p) => `${p.name} \u2066${gainText(p)}\u2069 (${p.overall})`
  const places = LAYERS.map((layer) => `${LAYER_NAMES[layer]} במקום ${youthPosition(career, layer)}`).join(', ')
  const text = `דוח נוער: ${places}. ${watched.length ? `במעקב: ${watched.map(line).join(', ')}. ` : ''}בולט בהתקדמות: ${line(top)}.`
  return notify(career, 'youth', text.slice(0, 199))
}

const GAME = { seconds: 16 * 60, tired: [25, 45] } // משחק נוער טיפוסי: דקות, וכמה רעננות הוא עולה

// מי ששיחק במחזור צובר כושר משחק ומתעייף, כמו בבוגרים
function afterRound(before, after, rng) {
  const apps = new Map(before.map((p) => [p.id, p.season.apps]))
  return after.map((p) =>
    p.season.apps === apps.get(p.id) ? p : { ...p, sharpness: playSharpness(p.sharpness, GAME.seconds), stamina: Math.round(Math.max(15, p.stamina - rng.range(...GAME.tired))) },
  )
}

// בין מועדים: עומס רגיל קבוע, בלי קשר לתוכנית האימונים של הבוגרים
export function restYouth(career, days) {
  const floor = trainingFloor(DEFAULT_SESSIONS, 0, 0)
  const recovery = (loadOf(DEFAULT_SESSIONS).recovery * days) / 7
  const rested = (p) => ({ ...p, stamina: Math.round(Math.min(100, p.stamina + recovery)), sharpness: restSharpness(p, days, floor) })
  return { ...career, youth: { ...career.youth, u18: career.youth.u18.map(rested), u16: career.youth.u16.map(rested) } }
}

export function youthWeek(career) {
  let next = playYouthRound(career, career.date)
  const rng = createRng(hashSeed(career.seed, career.year, career.date, 'youthWeek'))
  const progress = effect(career, 'youth', 'progress') * facilityEffect(career, 'academy', 'progress')
  const youth = { ...next.youth, watch: { ...next.youth.watch } }
  for (const layer of LAYERS) youth[layer] = youth[layer].map((p) => develop(p, progress, rng))
  const gameRng = createRng(hashSeed(career.seed, career.year, career.date, 'youthGame'))
  for (const layer of LAYERS) youth[layer] = afterRound(career.youth[layer], youth[layer], gameRng)
  next = { ...next, youth }
  for (const p of youthPlayers(next)) {
    if (youth.watch[p.id] === undefined || p.overall < youth.watch[p.id] + WATCH_STEP) continue
    youth.watch[p.id] = p.overall
    next = notify(next, 'youth', `במעקב: ${p.name} (${LAYER_NAMES[layerOf(next, p.id)]}) התקדם לדירוג ${p.overall}, \u2066${gainText(p)}\u2069 מתחילת העונה.`)
  }
  return youthReport(next)
}

export function toggleWatch(career, id) {
  const p = youthPlayers(career).find((x) => x.id === id)
  if (!p) return career
  const watch = { ...career.youth.watch }
  if (watch[id] === undefined) watch[id] = p.overall
  else delete watch[id]
  return { ...career, youth: { ...career.youth, watch } }
}

// ---------- קידום ושחרור ----------

// null = אפשר לקדם. עם player נבדקים גם הגיל ומכסת הזרים: בקריירה שהומרה מגרסה 2 יכול להיות זר בנוער.
export function promoteBlock(career, player) {
  if (player?.age < PROMOTE_AGE) return `אפשר לקדם רק מגיל ${PROMOTE_AGE}`
  return roomBlock(career, player, { immediate: true })
}

// שחקן נוער הופך לבוגר: בלי נתוני המעקב, עם מספר כובע פנוי ושווי לפי הדירוג הנוכחי.
// מי שחתום ממשיך עם החוזה שלו, מי שכבר בן 19 חותם לפי הדירוג, וכל השאר בלי חוזה ובלי שכר.
// year = העונה הנוכחית: מי שזכה בפרס בעונה שלפניה שומר את תוספת השווי עד סופה, גם אם חזר לנוער ועלה שוב.
export function toSenior(player, squad, year) {
  const { value: base, salary } = priceOf(player)
  const value = roundTo(base * boostOf(player, year - 1).value, 500)
  const auto = isUnsigned(player) && player.age >= CONTRACT_AGE
  const terms = auto ? { salary, contract: AUTO_YEARS } : { salary: isUnsigned(player) ? 0 : player.salary }
  const p = { ...player, number: freeNumber(squad, player.position), value, ...terms, ...switchLevel(player) }
  delete p.marks
  return p
}

// בסוף העונה בוגר הנוער עולה רק עם חוזה שנמשך גם לעונה הבאה
export const needsContract = (career, player) => graduates(career).includes(player) && player.contract < 2

export function promoteYouth(career, id) {
  const player = youthPlayers(career).find((p) => p.id === id)
  if (!player || promoteBlock(career, player) || needsContract(career, player)) return career
  const youth = { ...career.youth, u18: career.youth.u18.filter((p) => p !== player), u16: career.youth.u16.filter((p) => p !== player) }
  const rng = createRng(hashSeed(career.seed, career.year, 'promote', id))
  const maker = factory(career, rng)
  if (!isOver(career)) fillLayers(youth, maker, rng) // אחרי סוף העונה השכבות מתמלאות במעבר
  const squad = squadOf(career, career.clubId)
  const senior = toSenior(player, squad, career.year)
  // בספסל שהתקצר בגלל פצועים הוא נכנס מיד לטופס
  const lineup = repairLineup(career.lineup, [...squad, senior])
  return notify(
    lockFaces({ ...career, players: { ...career.players, [id]: senior }, lineup, youth: cleanWatch(youth), nextId: maker.nextId }),
    'youth',
    `${player.name}, בן ${player.age}, עלה מהנוער לסגל הבוגרים.`,
  )
}

// ---------- חזרה לנוער ----------

export const isYouthAge = (p) => p.age >= PROMOTE_AGE && p.age <= GRADUATE_AGE

// בן 16 חוזר ל-עד 16, ואם היא מלאה ל-עד 18. בני 17-18 רק ל-עד 18. undefined = אין מקום.
export const layerFor = (career, player) =>
  (player.age <= 16 ? ['u16', 'u18'] : ['u18']).find((layer) => {
    const squad = career.youth[layer]
    return squad.length < LAYER_MAX && (!isKeeper(player) || squad.filter(isKeeper).length < LAYER_KEEPERS[1])
  })

// null = אפשר להחזיר. נבדקים גם הסגל של היום וגם הסגל אחרי ההעברות הממתינות.
export function returnBlock(career, player) {
  if (!isYouthAge(player)) return `אפשר להחזיר לנוער רק בגיל ${PROMOTE_AGE}-${GRADUATE_AGE}`
  if (isOver(career)) return 'העונה הסתיימה. אפשר להחזיר לנוער מתחילת העונה הבאה'
  if (captainOf(career) === player.id) return 'הוא הקפטן. אי אפשר להחזיר אותו לנוער'
  if (player.loan) return 'הוא מושאל, ולא שלך'
  if (pendingDeal(career, player.id)) return 'כבר סוכמה העברה של השחקן'
  if (player.injury) return 'השחקן פצוע. אפשר להחזיר אותו לנוער אחרי שיחלים'
  const block = leaveBlock(squadOf(career, career.clubId), player) ?? leaveBlock(futureSquadOf(career, career.clubId), player)
  if (block) return block
  if (!layerFor(career, player)) return `אין מקום בנוער: עד ${LAYER_MAX} שחקנים ו-${LAYER_KEEPERS[1]} שוערים בכל שכבה`
  return null
}

// הרעננות, כושר המשחק, המורל והחוזה עוברים איתו. ההרכב מתמלא במחליף הטוב ביותר, כמו אחרי מכירה.
export function returnToYouth(career, id) {
  const player = career.players[id]
  if (player?.clubId !== career.clubId || returnBlock(career, player)) return career
  const layer = layerFor(career, player)
  const squad = career.youth[layer]
  const young = { ...player, number: freeNumber(squad, player.position), marks: [], ...switchLevel(player) }
  const players = { ...career.players }
  delete players[id]
  const next = { ...career, players, market: forgetPlayer(career.market, id), youth: { ...career.youth, [layer]: [...squad, young] } }
  next.lineup = repairLineup(career.lineup, squadOf(next, career.clubId))
  return notify(next, 'youth', `${player.name}, בן ${player.age}, חזר לנוער וישחק בקבוצת ${LAYER_NAMES[layer]}.`)
}

// מי שמגיע ל-19 ומחכה להחלטת המאמן בסוף העונה
export const graduates = (career) => (isOver(career) ? career.youth.u18.filter((p) => p.age >= GRADUATE_AGE).sort(byOverall) : [])

// מי שלא הוחתם: קבוצה אחרת לוקחת אותו, או שוק החופשיים, או פרישה. חוזה שעוד בתוקף עולה פיצוי התרה.
export function releaseGraduates(career, ids) {
  const gone = graduates(career).filter((p) => ids.includes(p.id))
  if (!gone.length) return career
  let next = { ...career, youth: cleanWatch({ ...career.youth, u18: career.youth.u18.filter((p) => !gone.includes(p)) }) }
  const retired = []
  for (const player of gone) {
    next = pay(next, next.clubId, 'release', -releaseCost(next, player), player.name)
    const { next: placed, fate, club } = placeGraduate(next, player)
    next = placed
    if (fate === 'retired') retired.push(player.name)
    else next = notify(next, 'youth', fate === 'signed' ? `${player.name} לא הוחתם אצלך וחתם ב${club.name}.` : `${player.name} לא הוחתם ועבר לשוק השחקנים החופשיים.`)
  }
  return retired.length ? notify(next, 'youth', `${retired.length === 1 ? 'עזב את הנוער ופרש' : 'עזבו את הנוער ופרשו'}: ${retired.join(', ')}.`.slice(0, 199)) : next
}

// ---------- מעבר עונה ----------

// חוזה שנגמר בנוער פשוט מסתיים: השחקן ממשיך כמו כל השאר, בלי שכר
const ageYouth = (p) => ({
  ...resetSeason(p),
  age: p.age + 1,
  startOverall: p.overall,
  leadership: growLeadership(p.leadership, p.age + 1),
  ...priceOf({ ...p, age: p.age + 1 }),
  ...(p.contract > 1 && { salary: p.salary }),
  contract: Math.max(0, p.contract - 1),
  stamina: 100,
  sharpness: summerSharpness(p.sharpness),
  marks: [],
})

// גיל 17 עולה תמיד, הטובים מבני 16 משלימים את השכבה, ושכבה חדשה של בני 14-15 נכנסת.
// recruit = הטוב ביותר בעמדה, להשלמת סגל בוגרים שהתרוקן. נקרא לפני finish.
export function rollYouth(career, rng) {
  const maker = factory(career, rng)
  const leavers = career.youth.u18.filter((p) => p.age >= GRADUATE_AGE).map(ageYouth)
  const youth = { ...career.youth, tables: emptyTables(), u18: career.youth.u18.filter((p) => p.age < GRADUATE_AGE).map(ageYouth), u16: career.youth.u16.map(ageYouth) }
  const moveUp = (p) => joinLayer(youth.u18, remove(youth.u16, p))
  for (const p of youth.u16.filter((x) => x.age >= 17)) moveUp(p)
  for (const p of youth.u16.filter((x) => x.age === 16).sort(byOverall)) {
    if (youth.u18.length < TARGET && (!isKeeper(p) || youth.u18.filter(isKeeper).length < LAYER_KEEPERS[1])) moveUp(p)
  }
  return {
    recruit(position) {
      const best = [...leavers, ...youth.u18].filter((p) => p.position === position).sort(byOverall)[0]
      if (!best) return null
      const list = leavers.includes(best) ? leavers : youth.u18
      return remove(list, best)
    },
    // firstId: המזהים שניתנו בינתיים לשחקנים אחרים
    finish(firstId) {
      maker.nextId = firstId
      const fresh = []
      trimLayer(youth.u18)
      while (youth.u16.length > LAYER_MAX - MIN_INTAKE) remove(youth.u16, [...youth.u16].filter((p) => !isKeeper(p)).sort(byOverall).at(-1))
      for (let n = Math.max(MIN_INTAKE, TARGET - youth.u16.length); n > 0; n--) {
        const p = maker.make(neededPosition(youth.u16, rng), rng.chance(0.6) ? 14 : 15, youth.u16)
        fresh.push(p)
        youth.u16.push(p)
      }
      fillLayers(youth, maker, rng)
      return { youth: cleanWatch(youth), nextId: maker.nextId, fresh: fresh.sort((a, b) => b.potential - a.potential) }
    },
  }
}

// השפעת מאמן הנוער והאקדמיה של קבוצת מחשב על הצעירים שמצטרפים אליה בכל עונה
export const intakeBonus = (career, clubId) =>
  clamp((effect(career, 'youth', 'intake', clubId) + facilityEffect(career, 'academy', 'intake', clubId)) * 0.5, -2, 2.5)
