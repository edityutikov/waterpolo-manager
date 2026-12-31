import { addDays, breakOf, isWindowOpen, weekOf, weeksLeft } from './calendar.js'
import { isCaptain, settleCaptains } from './captain.js'
import { lockFaces } from './faces.js'
import { committedWages, pay, spendable } from './finance.js'
import { notify } from './inbox.js'
import { autoLineup, repairLineup } from './lineup.js'
import { freeNumber, levelOf } from './players.js'
import { createRng, hashSeed } from './rng.js'
import { futureSquadOf, hasForeignRoom, hostWage, leaveBlock, loanedIn, loanedOut, ownerOf, roomBlock, squadOf } from './squads.js'
import { COOLDOWN, COUNTER_FROM, MAX_ATTEMPTS, forgetPlayer, marketValue, pendingDeal } from './transfers.js'

export const LOAN_MAX = 3 // לכל כיוון
export const LOAN_SHARES = [50, 75, 100] // אחוזי שכר שאפשר להציע בהשאלה נכנסת
export const LOAN_ROLES = ['starter', 'rotation']

const HOST_SQUAD = 18 // קולטת מחשב לוקחת מושאל רק כשיש בסגל שלה פחות מזה
const HOST_GAP = [-7, 8] // הדירוג שלו מול רמת הקולטת. סינון זול לפני בדיקת ההרכב.
const OFFER_CHANCE = 0.75 // בשבוע, לכל שחקן שסומן
const OFFERS_EACH = 3
const SHARE_STEPS = { starter: [14, 20], rotation: [10, 16] } // בכפולות של 5%: 70-100 ו-50-80
const INTEREST_GAP = 7 // בהשאלה מתפשרים פחות מאשר ברכישה, כדי שלא תהיה קיצור דרך לכוכבים
const AI_PER_WEEK = [2, 4]
const AI_PER_SEASON = 30
const AI_AGE = 24
const AI_TRIES = 40
const AI_PRESTIGE = 3 // הקולטת חלשה מהאם, או חזקה ממנה בקצת

const round100 = (v) => Math.round(v / 100) * 100

// ---------- משותף ----------

// מעמד והרכב נקבעים לפי היכולת, ולא לפי העייפות והפציעות של השבוע
const ready = (squad) => squad.map((p) => ({ ...p, injury: null, stamina: 100, sharpness: 100 }))

// המעמד שהוא היה מקבל בסגל הזה. null = לא היה משחק. שוער מחליף לא משחק.
function roleIn(squad, player) {
  const { starters, bench } = autoLineup(ready([...squad.filter((p) => p.id !== player.id), player]))
  if (Object.values(starters).includes(player.id)) return 'starter'
  return player.position !== 'GK' && bench.includes(player.id) ? 'rotation' : null
}

// חיפוש בשוק שואל על כאלף שחקנים, ולכן מה שמשותף לכולם נשמר לכל מצב של הקריירה
const worlds = new WeakMap()
function worldOf(career) {
  let world = worlds.get(career)
  if (world) return world
  const squads = {}
  const lenders = new Set()
  for (const p of Object.values(career.players)) {
    ;(squads[p.clubId] ??= []).push(p)
    if (p.loan) lenders.add(p.loan.from)
  }
  world = { open: isWindowOpen(career), window: breakOf(career, weekOf(career)), squads, lenders, starters: new Map() }
  worlds.set(career, world)
  return world
}

function startersOf(career, clubId) {
  const { starters, squads } = worldOf(career)
  if (!starters.has(clubId)) starters.set(clubId, new Set(Object.values(autoLineup(ready(squads[clubId])).starters)))
  return starters.get(clubId)
}

// השחקן עובר לקולטת. החוזה והשכר לא משתנים, והבעלות נשמרת ב-loan.from.
function startLoan(career, player, to, share, role) {
  const loan = { from: player.clubId, share, role, since: career.date, start: [player.season.apps, player.season.goals, player.season.saves, Math.round(player.overall)] }
  const moved = { ...player, clubId: to, number: freeNumber(squadOf(career, to), player.position), loan }
  let next = { ...career, players: { ...career.players, [player.id]: moved }, market: forgetPlayer(career.market, player.id) }
  next = settleCaptains(career, lockFaces(next, [player.id])) // קפטן שיוצא להשאלה מטופל כמו קפטן שנמכר
  if (loan.from !== career.clubId && to !== career.clubId) return next
  return { ...next, lineup: repairLineup(next.lineup, squadOf(next, career.clubId)) }
}

// איזה חלק ממשחקי הקולטת הוא שיחק מאז שהושאל, 0-1. 0 כשעוד לא היו משחקים.
export function loanShare(career, player) {
  const { since, start } = player.loan
  let games = 0
  for (const f of career.fixtures) if (f.result && f.date >= since && (f.home === player.clubId || f.away === player.clubId)) games++
  return games ? Math.max(0, Math.min(1, (player.season.apps - start[0]) / games)) : 0
}

// המעקב: { apps, goals, saves, change } מאז תחילת ההשאלה. change = השינוי בדירוג.
export const loanStats = (career, { season, overall, loan }) => ({
  apps: season.apps - loan.start[0],
  goals: season.goals - loan.start[1],
  saves: season.saves - loan.start[2],
  change: Math.round(overall) - loan.start[3],
})

// תאריך החזרה
export const loanEnd = (career) => career.calendar.at(-1).date

// ---------- יוצאת ----------

// למה אי אפשר להשאיל אותו. null = אפשר. חלון סגור לא חוסם: אפשר לסמן אותו מתי שרוצים.
export function loanOutBlock(career, player) {
  if (ownerOf(player) !== career.clubId) return 'השחקן לא שלך'
  if (player.loan) return 'הוא כבר מושאל'
  if (player.clubId !== career.clubId) return 'השחקן לא בסגל שלך'
  if (loanedOut(career).length >= LOAN_MAX) return `כבר השאלת ${LOAN_MAX} שחקנים העונה`
  if (pendingDeal(career, player.id)) return 'כבר סוכמה העברה של השחקן'
  if (player.contract === 1) return 'חדש לו חוזה לפני ההשאלה: הוא בעונתו האחרונה'
  return leaveBlock(squadOf(career, career.clubId), player) ?? leaveBlock(futureSquadOf(career, career.clubId), player)
}

export function toggleLoanListed(career, playerId) {
  const { loanListed } = career.market
  const set = (list) => ({ ...career, market: { ...career.market, loanListed: list } })
  if (loanListed.includes(playerId)) return set(loanListed.filter((id) => id !== playerId))
  const p = career.players[playerId]
  if (p?.clubId !== career.clubId || p.loan || p.contract === 1 || pendingDeal(career, playerId)) return career
  return set([...loanListed, playerId])
}

// למה קבוצת מחשב לא יכולה לקלוט אותו. null = יכולה.
function hostBlock(career, club, player) {
  if (squadOf(career, club.id).length >= HOST_SQUAD || futureSquadOf(career, club.id).length >= HOST_SQUAD) return `הסגל של ${club.name} מלא`
  if (loanedIn(career, club.id).length) return `ל${club.name} כבר יש שחקן מושאל`
  return hasForeignRoom(career, club, player) ? null : `מכסת הזרים של ${club.name} מלאה`
}

const fitsLevel = (club, player) => {
  const gap = player.overall - levelOf(club.prestige)
  return gap >= HOST_GAP[0] && gap <= HOST_GAP[1]
}

// בוחרים באקראי עד שנמצאת קולטת שבאמת תשתף אותו, כדי לא לבנות הרכב לכל קבוצה בעולם
function pickHost(career, clubs, player, rng) {
  const left = [...clubs]
  while (left.length) {
    const [club] = left.splice(rng.int(0, left.length - 1), 1)
    if (hostBlock(career, club, player)) continue
    const role = roleIn(worldOf(career).squads[club.id], player)
    if (role) return { club, role }
  }
  return null
}

export function loanOfferBlock(career, offer) {
  const player = career.players[offer.playerId]
  if (!player) return 'השחקן כבר לא זמין'
  if (!isWindowOpen(career)) return 'חלון ההעברות סגור'
  const club = career.clubs[offer.clubId]
  return loanOutBlock(career, player) ?? hostBlock(career, club, player) ?? (roleIn(squadOf(career, club.id), player) ? null : `ל${club.name} כבר אין בשבילו מקום בהרכב`)
}

const shortDate = (date) => date.split('-').reverse().join('.')

export function answerLoan(career, offerId, accept) {
  const offer = career.market.loanOffers.find((o) => o.id === offerId)
  if (!offer) return career
  if (!accept) return { ...career, market: { ...career.market, loanOffers: career.market.loanOffers.filter((o) => o !== offer) } }
  if (loanOfferBlock(career, offer)) return career
  const player = career.players[offer.playerId]
  const next = startLoan(career, player, offer.clubId, offer.share, offer.role)
  const wages = player.salary ? ` הם משלמים ${offer.share}% מהשכר ואתה ${100 - offer.share}%.` : ''
  return notify(next, 'loan', `${player.name} הושאל ל${career.clubs[offer.clubId].name} עד ${shortDate(loanEnd(career))}.${wages}`)
}

// ---------- נכנסת ----------

const availableChance = (age) => (age <= 21 ? 0.7 : age <= 24 ? 0.45 : 0.25)

// האם המועדון שלו מוכן להשאיל אותו בחלון הזה. הבדיקות הזולות קודם.
export function loanAvailable(career, player) {
  const { clubId, id } = player
  if (!clubId || clubId === career.clubId || player.loan || !(player.contract >= 2)) return false
  const world = worldOf(career)
  if (!world.open || world.lenders.has(clubId)) return false
  if (pendingDeal(career, id) || isCaptain(career, player) || career.market.rivalBids.some((b) => b.playerId === id)) return false
  // קבוע לכל חלון (קיץ או חורף), כדי שחיפוש חוזר לא ישנה את התשובה
  if (!createRng(hashSeed(career.seed, career.year, world.window, 'loanAvailable', id)).chance(availableChance(player.age))) return false
  return !leaveBlock(world.squads[clubId], player) && !startersOf(career, clubId).has(id)
}

export const wantsLoan = (career, player) => player.overall <= levelOf(career.clubs[career.clubId].prestige) + INTEREST_GAP

export function loanInBlock(career, player) {
  if (player.clubId === career.clubId) return player.loan ? 'הוא כבר מושאל אצלך' : 'השחקן כבר בסגל שלך'
  if (ownerOf(player) === career.clubId) return 'השחקן שלך'
  if (loanedIn(career).length >= LOAN_MAX) return `כבר יש אצלך ${LOAN_MAX} מושאלים`
  if (!isWindowOpen(career)) return 'אפשר לשאול שחקנים רק כשחלון ההעברות פתוח'
  if (player.loan) return 'הוא כבר מושאל'
  if (!loanAvailable(career, player)) return 'המועדון שלו לא מוכן להשאיל אותו כרגע'
  if (!wantsLoan(career, player)) return 'השחקן לא מעוניין: הקבוצה שלך חלשה מדי בשבילו כרגע'
  const full = roomBlock(career, player, { immediate: true, seasonOnly: true })
  if (full) return full
  return career.market.loanTalks[player.id]?.closedUntil > career.date ? 'המשא ומתן על ההשאלה נכשל. אפשר לנסות שוב בעוד כמה שבועות' : null
}

// דמי ההשאלה לפי הגיל והשווי, ועוד החלק מהשכר שלא לקחתי עליי עד סוף העונה
function baseFee(career, player, share) {
  const part = player.age <= 21 ? 0 : player.age <= 24 ? 0.05 : 0.08
  const mood = createRng(hashSeed(career.seed, career.year, 'loanFee', player.id)).range(0.9, 1.15)
  return round100(marketValue(career, player) * part * mood + (player.salary - hostWage(player, share)) * weeksLeft(career))
}

// שיחה שנסגרה ומועדה עבר מתחילה מחדש
const openTalk = (career, id) => {
  const talk = career.market.loanTalks[id]
  return talk?.closedUntil ? undefined : talk
}

export const loanAsk = (career, player, share) => round100(baseFee(career, player, share) * (openTalk(career, player.id)?.factor ?? 1))

export function loanTermsBlock(career, player, share, fee) {
  if (!LOAN_SHARES.includes(share)) return 'חלוקת השכר לא אפשרית'
  if (!Number.isInteger(fee) || fee < 0) return 'הסכום לא אפשרי'
  if (committedWages(career) + hostWage(player, share) > career.finance.wageCap) return 'השכר לא נכנס בתקרת השכר'
  return fee > spendable(career) ? 'אין מספיק כסף בתקציב ההעברות' : null
}

export function requestLoan(career, playerId, share, fee) {
  const player = career.players[playerId]
  if (!player || loanInBlock(career, player) || loanTermsBlock(career, player, share, fee)) return career
  const ask = loanAsk(career, player, share)

  if (fee >= ask) {
    const paid = pay(pay(career, career.clubId, 'loan', -fee, player.name), player.clubId, 'loan', fee, player.name)
    const next = startLoan(paid, player, career.clubId, share, roleIn(squadOf(career, career.clubId), player) ?? 'rotation')
    return notify(next, 'loan', `${player.name} הגיע בהשאלה מ${career.clubs[player.clubId].name} עד ${shortDate(loanEnd(career))}.`)
  }

  const old = openTalk(career, playerId)
  const attempts = (old?.attempts ?? 0) + 1
  const counter = fee >= ask * COUNTER_FROM ? (ask - (ask - fee) * 0.35) / baseFee(career, player, share) : null
  const talk = { attempts, share, fee, factor: Math.min(1, counter ?? old?.factor ?? 1) }
  if (attempts >= MAX_ATTEMPTS) talk.closedUntil = addDays(career.date, COOLDOWN)
  return { ...career, market: { ...career.market, loanTalks: { ...career.market.loanTalks, [playerId]: talk } } }
}

// ---------- לאורך העונה ----------

// הצעות על מי שסימנתי: קודם נמחקות אלה שכבר לא אפשריות, ואז אולי נוספת אחת לכל שחקן
function offersToMe(career) {
  const rng = createRng(hashSeed(career.seed, career.year, career.date, 'loanOffers'))
  const { market, clubs, players } = career
  const offers = market.loanOffers.filter((o) => !loanOfferBlock(career, o))
  const news = []
  for (const id of market.loanListed) {
    const player = players[id]
    if (!player || loanOutBlock(career, player)) continue
    const taken = offers.filter((o) => o.playerId === id).map((o) => o.clubId)
    if (taken.length >= OFFERS_EACH || !rng.chance(OFFER_CHANCE)) continue
    const host = pickHost(career, Object.values(clubs).filter((c) => c.id !== career.clubId && !taken.includes(c.id) && fitsLevel(c, player)), player, rng)
    if (!host) continue
    const share = rng.int(...SHARE_STEPS[host.role]) * 5
    offers.push({ id: `loan-${career.date}-${id}-${host.club.id}`, playerId: id, clubId: host.club.id, share, role: host.role })
    news.push(`${host.club.name} על ${player.name}`)
  }
  const next = { ...career, market: { ...market, loanOffers: offers } }
  return news.length ? notify(next, 'loan', `הצעות השאלה חדשות: ${news.join(', ')}.`.slice(0, 199)) : next
}

// השאלות בין קבוצות המחשב: כמה בכל שבוע של חלון, ולכל מועדון לכל היותר אחת יוצאת ואחת נכנסת
function aiLoans(career) {
  const rng = createRng(hashSeed(career.seed, career.year, career.date, 'aiLoans'))
  const { clubs, clubId, market } = career
  const made = Object.values(career.players).filter((p) => p.loan && p.loan.from !== clubId && p.clubId !== clubId).length
  let wanted = Math.min(rng.int(...AI_PER_WEEK), AI_PER_SEASON - made)
  // מי שאני במשא ומתן עליו, או שיש עליו הצעה של אחרים, לא נלקח לי מתחת לידיים
  const busy = new Set([...market.rivalBids.map((b) => b.playerId), ...Object.keys(market.talks), ...Object.keys(market.loanTalks)])
  const pool = Object.values(career.players).filter((p) => p.clubId !== clubId && !p.loan && p.contract >= 2 && p.age <= AI_AGE && !busy.has(p.id))
  let next = career
  for (let i = 0; i < AI_TRIES && wanted > 0 && pool.length; i++) {
    const player = rng.weighted(pool, (p) => (p.age <= 22 ? 4 : 1))
    pool.splice(pool.indexOf(player), 1)
    const world = worldOf(next)
    const parent = clubs[player.clubId]
    if (world.lenders.has(parent.id) || isCaptain(next, player) || pendingDeal(next, player.id)) continue
    if (leaveBlock(world.squads[parent.id], player) || startersOf(next, parent.id).has(player.id)) continue
    const hosts = Object.values(clubs).filter((c) => c.id !== clubId && c.id !== parent.id && c.prestige <= parent.prestige + AI_PRESTIGE && fitsLevel(c, player))
    const host = pickHost(next, hosts, player, rng)
    if (!host) continue
    next = startLoan(next, player, host.club.id, rng.int(...SHARE_STEPS[host.role]) * 5, host.role)
    wanted--
  }
  return next
}

// פעם בשבוע ובפתיחת עונה, אחרי המעבר לתאריך החדש
export function loanWeek(career) {
  if (isWindowOpen(career)) return aiLoans(offersToMe(career))
  const { loanOffers, loanTalks } = career.market
  if (!loanOffers.length && !Object.keys(loanTalks).length) return career
  return { ...career, market: { ...career.market, loanOffers: [], loanTalks: {} } }
}

// סוף העונה: כל מושאל חוזר לאם. home = חזרו אליי, away = חזרו ממני.
export function returnLoans(career) {
  const loaned = Object.values(career.players).filter((p) => p.loan)
  const result = { next: career, ids: [], home: [], away: [] }
  if (!loaned.length) return result
  const players = { ...career.players }
  for (const { loan, ...player } of loaned) {
    const back = { ...player, clubId: loan.from, number: freeNumber(squadOf({ players }, loan.from), player.position) }
    players[back.id] = back
    result.ids.push(back.id)
    if (loan.from === career.clubId) result.home.push(back)
    else if (player.clubId === career.clubId) result.away.push(back)
  }
  return { ...result, next: { ...career, players } }
}
