import { askingTerms } from './contracts.js'
import { isBosmanOpen } from './calendar.js'
import { notify } from './inbox.js'
import { autoLineup } from './lineup.js'
import { loanAvailable } from './loans.js'
import { levelOf } from './players.js'
import { createRng, hashSeed } from './rng.js'
import { ownerOf, squadOf } from './squads.js'
import { effect } from './staff.js'
import { askingEstimate, isInterested, moveTerms } from './transfers.js'

// סקאוטינג: career.scouting = { jobs: [{ playerId, weeksLeft }], reports: [{ playerId, year }] }, הדוחות מהישן לחדש.
// האנליסט קובע כמה בדיקות במקביל, כמה זמן הן לוקחות וכמה ההערכות מדויקות.

export const REPORT_MAX = 60
const EXACT_AGE = 29 // מהגיל הזה הפוטנציאל כבר ידוע
const ROLE_TEXT = { starter: 'פותח', rotation: 'רוטציה', depth: 'עומק' }

const analyst = (career, key) => effect(career, 'analyst', key, career.clubId)
const findPlayer = (career, id) => career.players[id] ?? career.freeAgents[id]

// דוח תקף בעונה שבה הוכן ובזו שאחריה
const isValid = (career, report) => report.year >= career.year - 1
export const reportOf = (career, playerId) => career.scouting?.reports.find((r) => r.playerId === playerId && isValid(career, r))
export const jobOf = (career, playerId) => career.scouting?.jobs.find((j) => j.playerId === playerId)
export const scoutSlots = (career) => analyst(career, 'slots')
export const scoutWeeks = (career) => analyst(career, 'weeks')

export function scoutBlock(career, player) {
  if (ownerOf(player) === career.clubId) return 'השחקן שלך, והפוטנציאל שלו כבר ידוע'
  const slots = scoutSlots(career)
  if (!slots) return 'אין אנליסט בצוות. אפשר להחתים אחד ב"קבוצה", ב"צוות"'
  const job = jobOf(career, player.id)
  if (job) return `הסקאוט כבר בדרך: הדוח בעוד ${job.weeksLeft === 1 ? 'שבוע' : `${job.weeksLeft} שבועות`}`
  if (reportOf(career, player.id)) return 'כבר יש דוח בתוקף על השחקן'
  const busy = career.scouting.jobs.length
  return busy >= slots ? `כל הסקאוטים תפוסים (${busy}/${slots})` : null
}

export function sendScout(career, playerId) {
  const player = findPlayer(career, playerId)
  if (!player || scoutBlock(career, player)) return career
  const jobs = [...career.scouting.jobs, { playerId, weeksLeft: scoutWeeks(career) }]
  return { ...career, scouting: { ...career.scouting, jobs } }
}

// הדוח החדש בסוף הרשימה. קודם יוצאים דוח קודם על אותו שחקן ודוחות שפג תוקפם, ואם עדיין אין מקום, הישנים ביותר.
function addReport(career, reports, playerId) {
  const kept = reports.filter((r) => r.playerId !== playerId && isValid(career, r))
  return [...kept.slice(Math.max(0, kept.length - REPORT_MAX + 1)), { playerId, year: career.year }]
}

export function scoutWeek(career, weeks = 1) {
  const { jobs, reports } = career.scouting
  const known = reports.filter((r) => findPlayer(career, r.playerId))
  // מי שנעלם או כבר שלי יוצא בשקט
  const live = jobs.filter((j) => {
    const p = findPlayer(career, j.playerId)
    return p && ownerOf(p) !== career.clubId
  })
  if (!jobs.length && known.length === reports.length) return career

  if (live.length && !scoutSlots(career)) {
    const cancelled = { ...career, scouting: { jobs: [], reports: known } }
    return notify(cancelled, 'scout', 'אין אנליסט בצוות, ולכן בדיקות הסקאוטינג בוטלו.')
  }
  // ירידת רמה לא מבטלת בדיקות שכבר רצות
  const counted = live.map((j) => ({ ...j, weeksLeft: j.weeksLeft - weeks }))
  const ready = counted.filter((j) => j.weeksLeft <= 0)
  const next = {
    ...career,
    scouting: {
      jobs: counted.filter((j) => j.weeksLeft > 0),
      reports: ready.reduce((list, j) => addReport(career, list, j.playerId), known),
    },
  }
  if (!ready.length) return next
  const players = ready.map((j) => findPlayer(next, j.playerId))
  if (players.length > 1) return notify(next, 'scout', `דוחות סקאוט מוכנים: ${players.map((p) => p.name).join(', ')}.`)
  const { potential, role } = scoutSummary(next, players[0])
  return notify(next, 'scout', `דוח סקאוט על ${players[0].name}: פוטנציאל ${potential}, אצלך ${ROLE_TEXT[role]}.`)
}

// ---------- הערכות ----------

// הסטייה קבועה לכל שחקן, ולכן הטווח לא קופץ משבוע לשבוע. הוא תמיד כולל את האמת, והאמת לא בהכרח באמצע.
export function potentialRange(career, player) {
  const { potential } = player
  if (ownerOf(player) === career.clubId || player.age >= EXACT_AGE || reportOf(career, player.id)) return [potential, potential]
  const error = analyst(career, 'potential')
  const center = potential + createRng(hashSeed(career.seed, 'potential', player.id)).range(-1, 1) * error
  return [Math.max(Math.round(player.overall), Math.floor(center - error)), Math.min(99, Math.ceil(center + error))]
}

export function potentialGuess(career, player) {
  const [lo, hi] = potentialRange(career, player)
  return Math.round((lo + hi) / 2)
}

// השכר השבועי שהוא יבקש: מי שחותם בלי דמי העברה פותח מו"מ, והשאר עוברים עם השכר של ההעברה
function wageAsk(career, player) {
  if (player.clubId !== null && !(player.contract === 1 && isBosmanOpen(career))) return moveTerms(player).salary
  const terms = askingTerms(career, player)
  return terms.salaryFor(terms.years)
}

// טווח לפי האנליסט, מדויק עם דוח. null = אין אנליסט ואין דוח.
export function wageEstimate(career, player) {
  const report = reportOf(career, player.id)
  const error = analyst(career, 'wage')
  if (!report && error === null) return null
  const ask = wageAsk(career, player)
  if (report) return [ask, ask]
  const center = 1 + createRng(hashSeed(career.seed, career.year, 'wageEstimate', player.id)).range(-1, 1) * error
  return [Math.floor((ask * (center - error)) / 10) * 10, Math.ceil((ask * (center + error)) / 10) * 10]
}

// ---------- הדוח המלא ----------

// הספים של youth.starsOf, על הפוטנציאל המדויק
const starsFor = (gap) => (gap >= 8 ? 5 : gap >= 3 ? 4 : gap >= -3 ? 3 : gap >= -9 ? 2 : 1)

// איפה הוא עומד אצלי כשכולם כשירים ורעננים
function roleOf(career, player) {
  const pool = [...squadOf(career, career.clubId).filter((p) => p.id !== player.id), player].map((p) => ({ ...p, injury: null, stamina: 100, sharpness: 100 }))
  const { starters, bench } = autoLineup(pool)
  return Object.values(starters).includes(player.id) ? 'starter' : bench.includes(player.id) ? 'rotation' : 'depth'
}

// אילו תכונות חשובות לכל טקטיקה. לשוער רשימה נפרדת לפי ההגנה.
const FIELD_FIT = {
  normal: ['technique', 'passing', 'marking', 'composure'],
  center: ['strength', 'passing', 'technique'],
  outside: ['power', 'technique'],
  counter: ['speed', 'endurance'],
  drive: ['speed', 'endurance', 'technique'],
  wide: ['speed', 'technique', 'power'],
  patient: ['passing', 'composure', 'technique'],
  press: ['marking', 'speed', 'endurance'],
  zone: ['blocking', 'strength', 'marking'],
  double: ['marking', 'strength', 'blocking'],
  retreat: ['speed', 'endurance'],
  wings: ['blocking', 'speed', 'marking'],
  side: ['marking', 'blocking', 'composure'],
  spot: ['marking', 'composure', 'speed'],
}
const KEEPER_FIT = {
  press: ['oneOnOne', 'outlet', 'reflexes'],
  zone: ['reach', 'angles'],
  double: ['reflexes', 'angles'],
  retreat: ['oneOnOne', 'outlet'],
  wings: ['angles', 'reach'],
  side: ['angles', 'reflexes'],
  spot: ['reflexes', 'reach'],
}
// כמה נקודות מעל או מתחת לרגיל בעולם
const FIT_MARGIN = 1

function fitOf(career, player) {
  const { attack, defense } = career.tactics
  const keys = player.position === 'GK' ? defense.flatMap((id) => KEEPER_FIT[id]) : [...attack, ...defense].flatMap((id) => FIELD_FIT[id])
  // התכונות החשובות מול הדירוג שלו. משווים לפער הרגיל בעולם, כי יש תכונות שגבוהות אצל כולם.
  const gapOf = (p) => keys.reduce((s, key) => s + p.attrs[key], 0) / keys.length - p.overall
  const peers = Object.values(career.players).filter((p) => (p.position === 'GK') === (player.position === 'GK'))
  const gap = gapOf(player) - peers.reduce((s, p) => s + gapOf(p), 0) / peers.length
  return gap >= FIT_MARGIN ? 'high' : gap <= -FIT_MARGIN ? 'low' : 'medium'
}

export function scoutSummary(career, player) {
  if (!reportOf(career, player.id)) return null
  const free = player.clubId === null
  return {
    potential: player.potential,
    stars: starsFor(player.potential - levelOf(career.clubs[career.clubId].prestige)),
    role: roleOf(career, player),
    fit: fitOf(career, player),
    price: free ? null : askingEstimate(career, player),
    wage: wageEstimate(career, player),
    interested: isInterested(career, player),
    loan: !free && loanAvailable(career, player),
  }
}
