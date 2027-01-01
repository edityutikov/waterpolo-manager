import { assignPortraits } from '../art/portraits.js'
import { NATURAL, MAX_LEFTIES, createPhysique } from '../data/physique.js'
import { WEIGHTS, attrsOf } from '../data/positions.js'
import { DEFAULT_SESSIONS, FOCUS_IDS, NEW_DRILLS, noUnits, unitsFor } from '../data/training.js'
import { DEFAULT_TACTICS } from '../data/tactics.js'
import { REPUTATION } from '../data/board.js'
import { TRAINING_FOCUSES } from '../data/labels.js'
import { OPENING_SHARPNESS } from '../world/condition.js'
import { committedWages, seasonBudgets, wageBill } from '../world/finance.js'
import { addDays, bosmanDate, isBosmanOpen, isSeasonOver } from '../world/calendar.js'
import { naturalCaptains } from '../world/captain.js'
import { createJobs, jobsWeek } from '../world/jobs.js'
import { isJobless, pastManager } from '../world/manager.js'
import { leaveClub } from '../world/switchClub.js'
import { contractNotice } from '../world/contracts.js'
import { startFacilities } from '../world/facilities.js'
import { legacySponsors } from '../world/sponsors.js'
import { startTraits } from '../world/experience.js'
import { lockFaces } from '../world/faces.js'
import { emptyMarket, executeTransfers } from '../world/transfers.js'
import { openingPool } from '../world/freeAgents.js'
import { notify } from '../world/inbox.js'
import { autoLineup, repairLineup } from '../world/lineup.js'
import { AUTO_YEARS, BIAS, FIELD_TEMPLATE, createPlayer, freeNumber, levelOf, withStartContract } from '../world/players.js'
import { openingRecords } from '../world/records.js'
import { clamp, createRng, hashSeed } from '../world/rng.js'
import { createAllStaff, refreshStaffMarket, staffOf } from '../world/staff.js'
import { ROLE_IDS } from '../data/staff.js'
import { createYouth } from '../world/youth.js'
import { playYouthRound } from '../world/youthLeague.js'
import { MIN_FIELD, MIN_KEEPERS, SQUAD_SIZE, foreignCap, foreignCount, squadOf } from '../world/squads.js'
import { toDates } from './calendarV7.js'

// גרסאות שאפשר להמשיך מהן. v1 הייתה לפני הגביעים, הכספים והעונות.
const MIGRATABLE = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
export const canMigrate = (version) => MIGRATABLE.includes(version)

const isKeeper = (p) => p.position === 'GK'
const rngFor = (career, id) => createRng(hashSeed(career.seed, 'migrate', id))

// ---------- תכונות: 5 ישנות ל-9 חדשות (6 לשוער) ----------

// הדגש של כל עמדה בתכונות הישנות. מנוכה לפני ההמרה, ובמקומו נכנס הדגש החדש.
const OLD_WING = { swim: 6, shoot: 2, def: -3, pass: 0, str: -7 }
const OLD_DRIVER = { swim: 2, shoot: 4, def: -2, pass: 3, str: -6 }
const OLD_BIAS = {
  GK: { swim: -14, shoot: -32, def: 5, pass: -2, str: 2 },
  CF: { swim: -7, shoot: 3, def: -5, pass: -2, str: 8 },
  CB: { swim: -1, shoot: -6, def: 6, pass: -3, str: 5 },
  LW: OLD_WING,
  RW: OLD_WING,
  LD: OLD_DRIVER,
  RD: OLD_DRIVER,
}

// מאילו תכונות ישנות מורכבת כל תכונה חדשה. אצל שוער "הגנה" הייתה יכולת ההצלה.
const FIELD_SOURCE = {
  speed: { swim: 1 },
  endurance: { swim: 0.5, str: 0.5 },
  strength: { str: 1 },
  power: { shoot: 0.7, str: 0.3 },
  technique: { shoot: 0.7, pass: 0.3 },
  passing: { pass: 1 },
  marking: { def: 1 },
  blocking: { def: 0.7, str: 0.3 },
  composure: { pass: 0.5, shoot: 0.25, def: 0.25 },
}
const KEEPER_SOURCE = {
  reflexes: { def: 1 },
  angles: { def: 1 },
  reach: { def: 0.6, str: 0.4 },
  oneOnOne: { def: 0.7, str: 0.3 },
  outlet: { pass: 1 },
  composure: { def: 0.6, pass: 0.4 },
}

function newAttrs({ position, nationality, overall, attrs: old }, rng) {
  const source = position === 'GK' ? KEEPER_SOURCE : FIELD_SOURCE
  const natural = position === 'GK' ? {} : (NATURAL[nationality] ?? {})
  const keys = attrsOf(position)
  if (!Object.keys(OLD_WING).every((k) => Number.isFinite(old[k]) && old[k] >= 1 && old[k] <= 99)) throw new Error('תכונה לא חוקית')
  const attrs = {}
  for (const key of keys) {
    const skill = Object.entries(source[key]).reduce((s, [k, w]) => s + w * (old[k] - OLD_BIAS[position][k]), 0)
    attrs[key] = skill + BIAS[position][key] + (natural[key] ?? 0) + rng.gauss() * 2.5
  }
  // הזזה אחידה עד שהדירוג הכללי זהה למקורי. כמה סיבובים, כי תכונה שהגיעה לגבול נעצרת בו.
  for (let i = 0; i < 8; i++) {
    const gap = overall - keys.reduce((s, k) => s + attrs[k] * WEIGHTS[position][k], 0)
    for (const key of keys) attrs[key] = clamp(attrs[key] + gap, 8, 99)
  }
  for (const key of keys) attrs[key] = Math.round(attrs[key] * 100) / 100
  return attrs
}

function newPlayer(career, p, canBeLefty) {
  const rng = rngFor(career, p.id)
  return { ...p, ...createPhysique(rng, { nationality: p.nationality, position: p.position, canBeLefty }), attrs: newAttrs(p, rng), injury: null }
}

const leftiesIn = (squad) => squad.filter((p) => p.hand === 'left').length

// שחקני צד ימין ראשונים, כדי שהם יקבלו קודם את המקומות של השמאליים
function convertSquad(career, squad) {
  const order = [...squad].sort((a, b) => b.position.startsWith('R') - a.position.startsWith('R') || a.id.localeCompare(b.id))
  const next = []
  for (const p of order) next.push(newPlayer(career, p, leftiesIn(next) < MAX_LEFTIES))
  return next
}

// ---------- v2: סגל של 13 גדל ל-17 ----------

// העמדה שהכי חסרה מול סגל מלא
function missingPosition(squad) {
  const count = (list, position) => list.filter((x) => x === position).length
  const have = squad.map((p) => p.position)
  if (count(have, 'GK') < MIN_KEEPERS) return 'GK'
  const gap = (position) => count(FIELD_TEMPLATE, position) - count(have, position)
  return [...new Set(FIELD_TEMPLATE)].sort((a, b) => gap(b) - gap(a))[0]
}

// שחקנים מקומיים ברמת הספסל של המועדון
function fillSquad(career, club, squad, nextId) {
  const next = [...squad]
  const short = () => next.length < SQUAD_SIZE || next.filter(isKeeper).length < MIN_KEEPERS || next.filter((p) => !isKeeper(p)).length < MIN_FIELD
  while (short()) {
    const id = `n${nextId + next.length - squad.length}`
    const rng = rngFor(career, id)
    const position = missingPosition(next)
    const age = Math.round(clamp(25.5 + rng.gauss() * 4.8, 18, 34))
    next.push(
      createPlayer(rng, {
        id,
        club,
        position,
        number: freeNumber(next, position),
        age,
        base: levelOf(club.prestige) - 3 + rng.gauss() * 2.5,
        growth: age < 28 ? (28 - age) * rng.range(0.4, 1.7) : 0,
        used: new Set(next.map((p) => p.name)),
        local: true,
        canBeLefty: leftiesIn(next) < MAX_LEFTIES,
      }),
    )
  }
  return next
}

// סגל לא חוקי לפי כללי v2 הוא סימן לקובץ פגום, ולא משהו שההמרה צריכה להשלים
function checkOldSquad(squad) {
  const keepers = squad.filter(isKeeper).length
  if (keepers < 2 || squad.length - keepers < 11 || squad.length > 18) throw new Error('סגל לא חוקי')
}

// ---------- ההמרה ----------

function report(career, added) {
  const club = career.clubs[career.clubId]
  const foreigners = foreignCount(squadOf(career, club.id), club)
  const cap = foreignCap(club)
  let next = career
  if (foreigners > cap) next = notify(next, 'season', `יש בסגל ${foreigners} זרים והמכסה היא ${cap}. כולם נשארים, אבל אי אפשר להחתים זר חדש עד שתרד מתחת למכסה.`)
  if (added.length) next = notify(next, 'season', `הסגלים גדלו ל-${SQUAD_SIZE}. הצטרפו אליך: ${added.map((p) => p.name).join(', ')}.`)
  return notify(next, 'season', 'הקריירה הומרה לגרסה החדשה: לכל שחקן יש עכשיו תכונות מפורטות, יד חזקה, גובה ומשקל.')
}

// v2 או v3 לגרסה 4
function toV4(old) {
  const fromV2 = old.version === 2
  const players = {}
  let { nextId } = old
  let added = []
  let converted = 0
  for (const club of Object.values(old.clubs)) {
    const original = squadOf(old, club.id)
    if (fromV2) checkOldSquad(original)
    converted += original.length
    const same = convertSquad(old, original)
    const squad = fromV2 ? fillSquad(old, club, same, nextId) : same
    nextId += squad.length - original.length
    if (club.id === old.clubId) added = squad.slice(original.length)
    for (const p of squad) players[p.id] = p
  }
  if (converted !== Object.keys(old.players).length) throw new Error('שחקן בלי מועדון')
  const squad = squadOf({ players }, old.clubId)
  const { focus } = old.training
  return report(
    {
      ...old,
      version: 4,
      players,
      nextId,
      lineup: repairLineup(old.lineup, squad),
      youth: { ...old.youth, candidates: old.youth.candidates.map((p) => newPlayer(old, p, true)) },
      training: { ...old.training, focus: focus === 'fitness' ? 'swimming' : focus, sessions: DEFAULT_SESSIONS, mandown: 50 },
      ...(fromV2 && {
        finance: { ...old.finance, ...seasonBudgets(old.clubs[old.clubId].budget, wageBill(squad)) },
        market: { ...old.market, pending: [] },
      }),
    },
    added,
  )
}

// ---------- v4 לגרסה 5: ימי פציעה, מחלקת נוער וצוות מקצועי ----------

const NEW_INJURY = { shoulder: 'shoulder', finger: 'sprain', strain: 'groin' }

function injuryInDays(injury) {
  if (injury === null) return null
  const { type, weeks } = injury
  if (!Object.hasOwn(NEW_INJURY, type) || !Number.isInteger(weeks) || weeks < 1 || weeks > 3) throw new Error('פציעה לא תקינה')
  return { type: NEW_INJURY[type], days: weeks * 7 }
}

function toV5(old) {
  const { candidates } = old.youth
  if (candidates.length > 4) throw new Error('נוער לא תקין')
  const players = Object.fromEntries(Object.entries(old.players).map(([id, p]) => [id, { ...p, injury: injuryInDays(p.injury) }]))
  let next = { ...old, version: 5, players, staff: createAllStaff(old.seed, old.clubs), staffMarket: [] }
  // המועמדים הקיימים נכנסים ל-עד 18, והשכבות מושלמות סביבם
  next = refreshStaffMarket(createYouth(next, candidates.map((p) => ({ ...startTraits(p), ...p }))))
  // ליגת הנוער משלימה את המחזורים שכבר שוחקו העונה
  const past = new Set(old.calendar.filter((e) => e.type === 'league' && e.date < old.date).map((e) => e.date))
  for (const date of past) next = playYouthRound(next, date)
  const count = Object.keys(staffOf(next)).length
  next = notify(next, 'staff', `למועדון יש צוות מקצועי: ${count} מתוך ${ROLE_IDS.length} תפקידים מאוישים. אפשר לגייס עוד בלשונית "קבוצה".`)
  return notify(next, 'youth', `נפתחה מחלקת נוער מלאה: ${next.youth.u18.length} שחקנים ב-עד 18 ו-${next.youth.u16.length} ב-עד 16. המועמדים מהגרסה הקודמת נמצאים ב-עד 18.`)
}

// ---------- v5 לגרסה 6: טקטיקות משולבות, כושר משחק נפרד ויחידות אימון ----------

const STARTING = { starter: 82, bench: 70, out: 62, injured: 45 }

// כושר המשחק לא נמדד עד עכשיו, ולכן הוא מוערך מהתפקיד בסגל. בפתיחת עונה כולם באותה נקודה.
function withSharpness(career) {
  const players = Object.fromEntries(Object.entries(career.players).map(([id, p]) => [id, { ...p, sharpness: OPENING_SHARPNESS }]))
  if (career.date === career.calendar[0].date) return players
  for (const club of Object.values(career.clubs)) {
    const squad = squadOf({ players }, club.id)
    const { starters, bench } = club.id === career.clubId ? career.lineup : autoLineup(squad)
    const first = new Set(Object.values(starters))
    for (const p of squad) p.sharpness = p.injury ? STARTING.injured : first.has(p.id) ? STARTING.starter : bench.includes(p.id) ? STARTING.bench : STARTING.out
  }
  return players
}

const V6_FOCUSES = ['center', 'zonal'] // נושאים שלא היו לפני גרסה 6

function toV6(old) {
  const { focus, sessions, ...drills } = old.training
  const { attack, defense, intensity } = old.tactics
  if (!FOCUS_IDS.includes(focus) || V6_FOCUSES.includes(focus)) throw new Error('מיקוד לא מוכר')
  const fresh = (p) => ({ ...p, sharpness: OPENING_SHARPNESS })
  const next = {
    ...old,
    version: 6,
    players: withSharpness(old),
    youth: { ...old.youth, u18: old.youth.u18.map(fresh), u16: old.youth.u16.map(fresh) },
    tactics: { ...DEFAULT_TACTICS, attack: [attack], defense: [defense], intensity },
    training: { ...drills, sessions, units: { ...noUnits(), [focus]: unitsFor(sessions) }, zonal: 50 },
  }
  const { name } = TRAINING_FOCUSES.find((f) => f.id === focus)
  return notify(next, 'season', `כל אימון מתחלק עכשיו ל-2 יחידות. כל ${unitsFor(sessions)} היחידות שלך על "${name}", וחלוקה לכמה נושאים מקדמת את השחקנים מהר יותר.`)
}

// ---------- v6 לגרסה 7: חוזים, שחקנים חופשיים ושלושה מדי תרגול ----------

const GRACE_DAYS = 21 // קריירה שהומרה אחרי פתיחת בוסמן: כמה זמן אף קבוצה לא פונה לשחקנים שלך

// שדה שכבר קיים לא משתנה: שמירות שנוצרו בזמן הפיתוח של 1.4 כבר מכילות את מדי התרגול ואת מונה ההודעות
function toV7(old) {
  // מי שגדל בנוער ומשחק בלי שכר נשאר בלי חוזה, ולכל השאר נקבעת יתרה לפי הגיל
  const senior = (p) => (p.salary === 0 ? { ...p, contract: 0 } : withStartContract(old.seed, p))
  const young = ({ signed, ...p }) => ({ ...p, contract: signed ? AUTO_YEARS : 0 })
  const next = {
    unread: 0,
    ...old,
    version: 7,
    players: Object.fromEntries(Object.entries(old.players).map(([id, p]) => [id, senior(p)])),
    youth: { ...old.youth, u18: old.youth.u18.map(young), u16: old.youth.u16.map(young) },
    freeAgents: openingPool(old.seed, old.clubs),
    training: { ...NEW_DRILLS, ...old.training },
    market: { ...emptyMarket(), ...old.market, approachFrom: isBosmanOpen(old) ? addDays(old.date, GRACE_DAYS) : bosmanDate(old.calendar) },
  }
  return contractNotice(notify(next, 'contract', 'לכל שחקן יש עכשיו חוזה ל-1 עד 4 עונות, והשכר בו קבוע. אפשר לחדש חוזה מכרטיס השחקן, ולהחתים שחקנים חופשיים במסך ההעברות.'))
}

// ---------- v7 לגרסה 8: לוח תאריכים, עונה של 38 שבועות ופלייאוף ----------

// התאריכים והסכומים השבועיים כבר הומרו ב-toDates, לפני כל שאר השלבים: הם כתובים אותו דבר בכל הגרסאות הישנות
function toV8(old) {
  const next = { ...old, version: 8, prep: [], finance: { ...old.finance, wageCap: Math.max(old.finance.wageCap, committedWages(old)) } }
  const text = isSeasonOver(next)
    ? 'מהעונה הבאה: עונה מלאה מספטמבר עד סוף מאי, עם פגרת חורף, ופלייאוף שקובע את האלופה.'
    : 'העונה נמשכת עכשיו עד סוף מאי, עם פגרת חורף, ופלייאוף שקובע את האלופה. מה ששוחק נשמר, והמשחקים הבאים קיבלו תאריכים חדשים.'
  const told = notify(notify(next, 'season', 'עונה היא 38 שבועות במקום 18, ולכן השכר השבועי ירד באותו יחס. הסך לעונה לא השתנה.'), 'season', text)
  // אם המיקום החדש הוא בתוך חלון העברות, העסקאות הממתינות מתבצעות עכשיו
  return executeTransfers(told)
}

// ---------- v8 לגרסה 9: ניסיון, מנהיגות, קפטן ופורטרט נעול ----------

// הפנים שהוצגו עד עכשיו: שיוך לכל מועדון (אצלי יחד עם הנוער), ולשחקן חופשי לבד. אף פרצוף לא מתחלף ביום ההמרה.
function shownFaces(career) {
  const groups = Object.keys(career.clubs).map((id) => squadOf(career, id).concat(id === career.clubId ? [...career.youth.u18, ...career.youth.u16] : []))
  const alone = Object.values(career.freeAgents).map((p) => [p])
  return new Map([...groups, ...alone].flatMap((list) => [...assignPortraits(list, { legacy: true })]))
}

function toV9(old) {
  const faces = shownFaces(old)
  const person = (p) => ({ ...startTraits(p), face: faces.get(p.id), ...p })
  const map = (players) => Object.fromEntries(Object.entries(players).map(([id, p]) => [id, person(p)]))
  const next = { ...old, version: 9, players: map(old.players), freeAgents: map(old.freeAgents), youth: { ...old.youth, u18: old.youth.u18.map(person), u16: old.youth.u16.map(person) } }
  const ready = lockFaces({ ...next, captains: naturalCaptains(next), captainOpen: true })
  const { name } = ready.players[ready.captains[ready.clubId]]
  return notify(ready, 'captain', `לכל שחקן יש ניסיון ומנהיגות, ולכל קבוצה קפטן. הקפטן שלך: ${name}. אפשר להחליף אותו ב"קבוצה" עד המשחק הרשמי הבא.`)
}

// ---------- v9 לגרסה 10: ארון תארים, שיאים, פרסים וסטטיסטיקת קריירה ----------

// הפרסים של העונה הנוכחית צריכים ציון עונתי, שלא נשמר עד עכשיו: הוא מוערך מהציונים האחרונים, והספיגות מתוצאות הקבוצה
function withAwardStats(career) {
  const against = {}
  for (const { home, away, result } of career.fixtures) {
    if (!result) continue
    for (const [id, conceded] of [[home, result.away], [away, result.home]]) {
      against[id] ??= { games: 0, goals: 0 }
      against[id].games++
      against[id].goals += conceded
    }
  }
  return (p) => {
    const { apps } = p.season
    if (!apps || p.season.rated !== undefined) return p
    const rating = p.ratings.length ? p.ratings.reduce((s, r) => s + r, 0) / p.ratings.length : 6
    const club = against[p.clubId]
    const conceded = p.position === 'GK' && club && { conceded: Math.round((club.goals / club.games) * apps) }
    return { ...p, season: { ...p.season, ...conceded, score: Math.round(rating * apps * 100) / 100, rated: apps } }
  }
}

// דירוגים, פנים וסטטיסטיקה לא משתנים. הקריירה של כל שחקן נספרת מהעונה הנוכחית, ופרסים מהעבר לא מומצאים.
function toV10(old) {
  const { manUp, manDown } = DEFAULT_TACTICS // נוספו בתוך גרסה 9
  const estimate = withAwardStats(old)
  const next = {
    ...old,
    version: 10,
    tactics: { manUp, manDown, ...old.tactics },
    players: Object.fromEntries(Object.entries(old.players).map(([id, p]) => [id, estimate(p)])),
    ...openingRecords(old),
  }
  return notify(next, 'season', 'חדש במסך "היסטוריה ותארים": ארון תארים, שיאי מועדון וליגה, ופרסים בסוף כל עונה. סטטיסטיקת הקריירה נספרת מהעונה הזאת.')
}

// ---------- v10 לגרסה 11: השאלות, מעקב וסקאוטינג ----------

// הספונסרים והמתקנים נוספו בתוך גרסה 10. שמירה בלי השדות האלה מקבלת לעונה הנוכחית חוזים בגובה החסות שהייתה לה, ומתקנים לפי היוקרה
const withEconomy = (career) => ({
  ...career,
  sponsors: career.sponsors === undefined ? legacySponsors(career) : career.sponsors,
  facilities: career.facilities === undefined ? startFacilities(career.clubs[career.clubId]) : career.facilities,
})

// אין השאלות מהעבר, המעקב ריק ואף סקאוט לא בדרך. שום שחקן לא משתנה.
function toV11(old) {
  const { loanListed, loanOffers, loanTalks, rivalBids } = emptyMarket()
  const next = {
    ...withEconomy(old),
    version: 11,
    market: { ...old.market, loanListed, loanOffers, loanTalks, rivalBids },
    shortlist: {},
    scouting: { jobs: [], reports: [] },
  }
  return notify(next, 'season', 'חדש במסך "העברות": השאלות לשני הכיוונים, רשימת מעקב ושליחת סקאוט. הפוטנציאל של שחקנים אחרים הוא עכשיו הערכה, לפי רמת האנליסט.')
}

// ---------- v11 לגרסה 12: שוק מאמנים וקריירה בכמה מועדונים ----------

// מצבי המשחק נוספו בתוך גרסה 11: שמירה בלי השדות היא של מאמן ובעלים, והפרופיל נבנה ממה ששוחק.
// מי שכבר פוטר עוזב את המועדון עכשיו, ונפתח ישר בשוק המאמנים.
function toV12({ managerName, ...old }) {
  const { mode, manager, board } = old.mode === undefined ? { mode: 'owner', manager: pastManager({ ...old, managerName }), board: null } : old
  const stints = manager.stints.map((s) => ({ ...s, since: null, end: s.end && { ...s.end, cost: s.end.reason === 'contract' ? 0 : REPUTATION.fired } }))
  const next = {
    ...old,
    version: 12,
    mode,
    manager: { ...manager, stints },
    board,
    history: old.history.map((h) => ({ ...h, clubId: old.clubId })),
    archive: {},
    jobs: mode === 'manager' ? createJobs() : null,
  }
  if (mode === 'owner') return next
  const told = notify(next, 'season', 'חדש: שוק מאמנים. אפשר להתפטר דרך "כספים" ו"הנהלה", מועדונים גדולים עשויים לפנות אליך, ומאמן פנוי מחפש קבוצה חדשה.')
  return isJobless(told) ? jobsWeek(leaveClub(told, { recap: false })) : told
}

// מחזירה קריירה חדשה בגרסה הנוכחית בלי לשנות את המקור. אותה שמירה נותנת תמיד אותה תוצאה.
// הקלט עוד לא נבדק: קובץ פגום עלול לזרוק שגיאה כאן, או להיפסל אחר כך ב-validateCareer.
export function migrateCareer(old) {
  const steps = [toV5, toV6, toV7, toV8, toV9, toV10, toV11, toV12]
  const dated = old.version < 8 ? toDates(old) : { prep: [], ...old } // prep נוסף בתוך גרסה 8
  const first = old.version <= 3 ? toV4(dated) : dated
  return steps.slice(first.version - 4).reduce((career, step) => step(career), first)
}
