import { SEASON_WEEKS, WEEK_SHARE, addDays, bosmanWeek, isBosmanOpen, isSeasonOver as isOver, weekOf } from './calendar.js'
import { settleCaptains } from './captain.js'
import { lockFaces } from './faces.js'
import { committedWages, nextWages, pay } from './finance.js'
import { addFree, idleDiscount, joinClub, leagueLevel, releaseCost, worth } from './freeAgents.js'
import { notify } from './inbox.js'
import { repairLineup } from './lineup.js'
import { MAX_YEARS, isLastSeason, levelOf, priceOf } from './players.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { futureSquadOf, hasForeignRoom, leaveBlock, ownerOf, roomBlock, squadOf } from './squads.js'
import { forgetPlayer, isInterested, pendingDeal } from './transfers.js'
import { PROMOTE_AGE, graduates, promoteBlock, promoteYouth, youthPlayers } from './youth.js'

// ארבעה סוגי מו"מ על חוזה:
// renew = חידוש לשחקן שלי, first = חוזה בוגרים ראשון למי שגדל בנוער, bosman = קדם-חוזה לעונה הבאה, free = שחקן חופשי

export const RENEW_FROM = 2 // אפשר לחדש כשנשארו עד שתי עונות
export const MAX_ROUNDS = 3
const COOLDOWN = 28 // ימים עד שהשחקן חוזר לשולחן
const OPENING = [1.06, 1.24] // הדרישה הראשונה, ביחס למינימום שהוא באמת מוכן לקבל. שונה מכל שחקן לשחקן.
const INSULT = 0.75 // מתחת לזה מהמינימום הוא לא יורד מהדרישה
const YEAR_COST = 0.05 // כל עונה רחוק מהאורך שהוא רוצה מייקרת את השכר
const FIRST_GAMES = 4 // לפני זה אין מספיק משחקים כדי לדעת מי מיובש

const round10 = (v) => Math.max(10, Math.round(v / 10) * 10)

const youthOf = (career, id) => youthPlayers(career).find((p) => p.id === id)
export const findPlayer = (career, id) => career.players[id] ?? career.freeAgents[id] ?? youthOf(career, id)

export function kindOf(career, p) {
  if (p.clubId === null) return 'free'
  if (p.clubId !== career.clubId) return 'bosman'
  return p.contract ? 'renew' : 'first'
}

// באיזה חלק ממשחקי הקבוצה הוא שיחק העונה. null = בנוער, או שעוד מוקדם לדעת.
export function playShare(career, p) {
  if (!career.players[p.id]) return null
  const games = career.fixtures.filter((f) => f.result && (f.home === p.clubId || f.away === p.clubId)).length
  return games < FIRST_GAMES ? null : p.season.apps / games
}

// ---------- מה השחקן רוצה ----------

const wantedYears = (rng, age) => (age <= 23 ? rng.pick([3, 4]) : age <= 30 ? rng.pick([2, 3, 4]) : age <= 33 ? 2 : 1)

// כמה עונות אפשר להציע, כולל הנוכחית (ובקדם-חוזה: מהעונה הבאה). חידוש חייב להאריך בפועל.
export function yearsRange(career, p) {
  const kind = kindOf(career, p)
  if (kind === 'renew') return [p.contract + 1, MAX_YEARS]
  return [kind !== 'bosman' && isOver(career) ? 2 : 1, MAX_YEARS]
}

// השכר המינימלי שהוא יקבל והאורך שהוא מעדיף, לפי דירוג, גיל, דקות משחק, מורל ויוקרת המועדון
function demandOf(career, p) {
  const kind = kindOf(career, p)
  const rng = createRng(hashSeed(career.seed, career.year, 'terms', p.id))
  const growth = p.potential - p.overall
  let factor = rng.range(0.97, 1.06)
  if (kind === 'first') factor *= 1 + Math.min(0.3, growth * 0.015)
  else {
    // כוכב במועדון קטן דורש יותר, צעיר מבטיח יודע מה הוא שווה, וותיק מתפשר
    factor *= 1 + clamp((p.overall - levelOf(career.clubs[career.clubId].prestige) - 4) * 0.02, 0, 0.2)
    if (p.age <= 23) factor *= 1 + Math.min(0.1, growth * 0.006)
    if (p.age >= 31) factor *= 0.95
  }
  if (kind === 'renew') {
    const share = playShare(career, p)
    if (share !== null) factor *= share < 0.35 ? 1.12 : share > 0.7 ? 0.97 : 1
    factor *= 1 + clamp((60 - p.morale) * 0.004, -0.04, 0.12)
    if (career.market.approaches.some((a) => a.playerId === p.id)) factor *= 1.1
  }
  if (isWanted(career, p, kind)) factor *= 1.1
  if (kind === 'free') factor *= idleDiscount(p)
  const fair = priceOf(p).salary * factor
  const [min, max] = yearsRange(career, p)
  const floor = kind === 'renew' ? Math.max(fair, p.salary * 0.8) : fair
  return { floor, opening: floor * rng.range(...OPENING), years: clamp(wantedYears(rng, p.age), Math.min(min, max), max) }
}

const isWanted = (career, p, kind) => (kind === 'bosman' || kind === 'free') && p.overall >= leagueLevel(career)

// שחקן ברמת הליגה ומעלה שמגיע בלי דמי העברה מבקש מענק חד-פעמי: 13 עד 21 שבועות שכר
export function signingBonus(career, p, salary) {
  if (!isWanted(career, p, kindOf(career, p))) return 0
  return Math.round((salary * (6 + clamp((p.overall - leagueLevel(career)) / 2, 0, 4))) / WEEK_SHARE / 100) * 100
}

const atLength = (salary, wanted, years) => round10(salary * (1 + YEAR_COST * Math.abs(years - wanted)))

const openTalk = (career, id) => {
  const talk = career.market.contracts[id]
  return talk?.closedUntil ? undefined : talk
}

// הדרישה הנוכחית שלו: כמה עונות הוא מעדיף, וכמה שכר הוא מבקש לכל אורך
export function askingTerms(career, p) {
  const { opening, years } = demandOf(career, p)
  const base = openTalk(career, p.id)?.ask ?? opening
  const salaryFor = (n) => atLength(base, years, n)
  return { years, salaryFor }
}

// ---------- למה אי אפשר ----------

// סירוב של השחקן עצמו. null = מוכן לדבר.
function refusal(career, p, kind) {
  if (kind === 'bosman' || kind === 'free') return isInterested(career, p) ? null : 'השחקן לא מעוניין: הקבוצה שלך חלשה מדי בשבילו כרגע'
  if (kind === 'first') return null
  const share = playShare(career, p)
  if (share !== null && share < 0.2 && p.morale < 45) return 'הוא כמעט לא משחק, מאוכזב, ולא מוכן לחדש. דקות משחק ומורל גבוה יותר ישנו את דעתו'
  if (p.overall - levelOf(career.clubs[career.clubId].prestige) >= 13 && p.morale < 80) return 'הוא מרגיש שהמועדון קטן עליו ומסרב לחדש. מורל גבוה מאוד עוד יכול לשכנע אותו'
  return null
}

// למה אי אפשר לפתוח מו"מ. null = אפשר.
export function talkBlock(career, p) {
  const kind = kindOf(career, p)
  if (p.loan) return ownerOf(p) === career.clubId ? 'הוא מושאל. אפשר לדבר איתו על חוזה כשיחזור בסוף העונה' : `הוא מושאל, והחוזה שלו עם ${career.clubs[p.loan.from].name}`
  const deal = pendingDeal(career, p.id)
  if (deal) return deal.to === career.clubId ? 'כבר סוכם איתו: הוא יצטרף אליך' : 'השחקן כבר סיכם עם קבוצה אחרת'
  if (kind === 'renew' && p.contract > RENEW_FROM) return `החוזה תקף לעוד ${p.contract} עונות. אפשר לחדש כשנשארו עד ${RENEW_FROM}`
  if (kind === 'first' && p.age < PROMOTE_AGE) return `אפשר להציע חוזה בוגרים רק מגיל ${PROMOTE_AGE}`
  if (kind === 'bosman' && !isLastSeason(p)) return 'אפשר להחתים בחינם רק שחקן שנמצא בעונתו האחרונה בחוזה'
  if (kind === 'bosman' && !isBosmanOpen(career)) return 'קדם-חוזה אפשרי רק מפתיחת פגרת החורף'
  if (kind === 'free' || kind === 'bosman') {
    const full = roomBlock(career, p, kind === 'free' ? { immediate: true } : { nextOnly: true })
    if (full) return full
  }
  if (kind === 'renew' && isLastSeason(p) && career.players[p.id]) {
    const full = roomBlock(career, p, { nextOnly: true })
    if (full) return full
  }
  if (graduates(career).includes(p)) {
    const full = promoteBlock(career, p)
    if (full) return full
  }
  if (career.market.contracts[p.id]?.closedUntil > career.date) return 'המשא ומתן נכשל. אפשר לנסות שוב בעוד כמה שבועות'
  return refusal(career, p, kind)
}

// למה התנאים האלה לא אפשריים מבחינת המועדון. null = אפשר להציע אותם.
export function termsBlock(career, p, salary, years) {
  const kind = kindOf(career, p)
  const [min, max] = yearsRange(career, p)
  if (!Number.isInteger(years) || years < min || years > max) return 'אורך החוזה לא אפשרי'
  if (!Number.isInteger(salary) || salary < 10 || salary > 1e6) return 'השכר לא אפשרי'
  const { wageCap } = career.finance
  const current = kind === 'renew' ? p.salary : 0
  // אחרי סוף העונה התקרה נקבעת מחדש, ולכן רק השכר של העונה הבאה חשוב
  if (kind !== 'bosman' && !isOver(career) && committedWages(career) - current + salary > wageCap) return 'השכר לא נכנס בתקרת השכר'
  const counted = kind === 'renew' && (career.players[p.id] ? !isLastSeason(p) : true) ? p.salary : 0
  if (nextWages(career) - counted + salary > wageCap) return 'השכר לא נכנס בתקרת השכר של העונה הבאה, כולל קדם-חוזים'
  const bonus = signingBonus(career, p, salary)
  if (bonus > 0 && bonus > career.clubs[career.clubId].budget) return 'אין בקופה מספיק כסף למענק החתימה'
  return null
}

// ---------- המשא ומתן ----------

export function offerContract(career, id, salary, years) {
  const p = findPlayer(career, id)
  if (!p || talkBlock(career, p) || termsBlock(career, p, salary, years)) return career
  const { floor, opening, years: wanted } = demandOf(career, p)
  if (salary >= Math.min(atLength(floor, wanted, years), askingTerms(career, p).salaryFor(years))) return sign(career, p, salary, years)

  const old = openTalk(career, id)
  const ask = old?.ask ?? opening
  const rounds = (old?.rounds ?? 0) + 1
  const share = salary / (1 + YEAR_COST * Math.abs(years - wanted)) // ההצעה במונחים של האורך שהוא רוצה
  const talk = { rounds, lastOffer: salary, lastYears: years, ask: share < floor * INSULT ? ask : Math.round(ask - (ask - floor) * 0.5) }
  if (rounds >= MAX_ROUNDS) talk.closedUntil = addDays(career.date, COOLDOWN)
  return { ...career, market: { ...career.market, contracts: { ...career.market.contracts, [id]: talk } } }
}

const until = (career, years) => career.year + years // השנה שבה החוזה נגמר, בקיץ
const moneyText = (v) => `\u2066€${v.toLocaleString('en-US')}\u2069`

function sign(career, p, salary, years) {
  const kind = kindOf(career, p)
  const bonus = signingBonus(career, p, salary)
  const base = pay({ ...career, market: forgetPlayer(career.market, p.id) }, career.clubId, 'bonus', -bonus, p.name)
  const terms = `${moneyText(salary)} לשבוע עד קיץ ${until(career, years) + (kind === 'bosman' ? 1 : 0)}`
  if (kind === 'bosman') {
    const deal = { playerId: p.id, from: p.clubId, to: career.clubId, fee: 0, free: true, salary, years, bonus }
    return notify({ ...base, market: { ...base.market, pending: [...base.market.pending, deal] } }, 'contract', `${p.name} חתם על קדם-חוזה ויצטרף בעונה הבאה: ${terms}.`)
  }
  if (kind === 'free') {
    const freeAgents = { ...base.freeAgents }
    delete freeAgents[p.id]
    const squad = squadOf(base, base.clubId)
    const signed = joinClub(p, base.clubId, squad, { salary, contract: years })
    const next = { ...base, freeAgents, players: { ...base.players, [p.id]: signed }, lineup: repairLineup(base.lineup, [...squad, signed]) }
    return notify(lockFaces(next, [p.id]), 'contract', `${p.name} הצטרף כשחקן חופשי: ${terms}.`)
  }
  const signed = { ...p, salary, contract: years, morale: Math.min(100, p.morale + 6) }
  if (base.players[p.id]) return notify({ ...base, players: { ...base.players, [p.id]: signed } }, 'contract', `${p.name} ${kind === 'renew' ? 'חידש חוזה' : 'חתם על חוזה ראשון'}: ${terms}.`)
  const swap = (list) => list.map((x) => (x.id === p.id ? signed : x))
  const youth = { ...base.youth, u18: swap(base.youth.u18), u16: swap(base.youth.u16) }
  const next = notify({ ...base, youth }, 'contract', `${p.name}, בן ${p.age}, ${kind === 'renew' ? 'חידש חוזה' : 'חתם על חוזה בוגרים ראשון'}: ${terms}.`)
  return graduates(next).includes(signed) ? promoteYouth(next, p.id) : next
}

// ---------- התרת חוזה ----------

// למה אי אפשר לשחרר. null = אפשר.
export function releaseBlock(career, p) {
  if (p.loan) return 'הוא מושאל, והחוזה שלו לא איתך'
  if (pendingDeal(career, p.id)) return 'כבר סוכמה העברה של השחקן'
  if (career.mode === 'manager' && releaseCost(career, p) > Math.max(0, career.clubs[career.clubId].budget)) return 'ההנהלה לא מאשרת: אין בקופה כסף לפיצויים'
  return leaveBlock(squadOf(career, career.clubId), p) ?? leaveBlock(futureSquadOf(career, career.clubId), p)
}

export function releasePlayer(career, id) {
  const p = career.players[id]
  if (p?.clubId !== career.clubId || releaseBlock(career, p)) return career
  const cost = releaseCost(career, p)
  const players = { ...career.players }
  delete players[id]
  let next = pay({ ...career, players, market: forgetPlayer(career.market, id) }, career.clubId, 'release', -cost, p.name)
  next = addFree(next, [p])
  next.lineup = repairLineup(next.lineup, squadOf(next, next.clubId))
  next = settleCaptains(career, next)
  return notify(next, 'contract', cost ? `${p.name} שוחרר מהחוזה תמורת ${moneyText(cost)} ועבר לשוק החופשיים.` : `${p.name} שוחרר ועבר לשוק החופשיים.`)
}

// ---------- לאורך העונה ----------

const NOTICE_BEFORE = 4 // שבועות לפני פתיחת בוסמן. קבוצות המחשב מחדשות שבוע לפניה.
const LAST_APPROACH = SEASON_WEEKS - 7 // המחזור האחרון של העונה הסדירה
const MAX_APPROACHES = 3
const APPROACH_CHANCE = 0.16
export const REPLY_WEEKS = 3 // כמה שבועות יש לחדש לפני שהוא חותם במקום אחר

export const expiring = (career) => squadOf(career, career.clubId).filter((p) => isLastSeason(p) && !pendingDeal(career, p.id)).sort((a, b) => b.overall - a.overall)

export function contractNotice(career, extra = '') {
  const list = expiring(career)
  if (!list.length) return career
  const names = list.slice(0, 5).map((p) => `${p.name} (${p.overall})`).join(', ')
  return notify(career, 'contract', `בעונתם האחרונה בחוזה: ${names}${list.length > 5 ? ` ועוד ${list.length - 5}` : ''}.${extra}`.slice(0, 199))
}

// כמה מקבוצת מחשב רוצה להשאיר אצלה את השחקן: שחקן מפתח כמעט תמיד מחדש
export const isKeyPlayer = (squad, p) => {
  const sorted = squad.map((x) => x.overall).sort((a, b) => b - a)
  return p.overall >= sorted[Math.floor(sorted.length * 0.4)]
}
const RENEW_CHANCE = { key: 0.75, other: 0.5 }
// הארכה מוקדמת, עונה לפני הסוף. היא זו ששומרת על כ-20%-25% מהשחקנים בעונתם האחרונה בכל עונה.
const EXTEND_CHANCE = { young: 0.6, veteran: 0.3 }

function renewRivals(career) {
  const rng = createRng(hashSeed(career.seed, career.year, 'renewals'))
  const players = { ...career.players }
  for (const club of Object.values(career.clubs)) {
    if (club.id === career.clubId) continue
    const squad = squadOf(career, club.id)
    for (const p of squad) {
      const veteran = p.age >= 31
      const chance = p.contract === 2 ? EXTEND_CHANCE[veteran ? 'veteran' : 'young'] : isLastSeason(p) ? RENEW_CHANCE[isKeyPlayer(squad, p) ? 'key' : 'other'] : 0
      if (!chance || p.loan || pendingDeal(career, p.id) || !rng.chance(chance)) continue
      players[p.id] = { ...p, contract: veteran ? rng.int(Math.max(2, p.contract), 3) : rng.int(3, MAX_YEARS), salary: priceOf(p).salary }
    }
  }
  return { ...career, players }
}

// קבוצות מחשב פונות לשחקנים שלי שבעונתם האחרונה. מי שלא חידש בזמן חותם שם על קדם-חוזה.
function approach(career) {
  let next = career
  for (const { playerId, clubId, until: deadline } of career.market.approaches) {
    if (career.date < deadline) continue
    const p = next.players[playerId]
    const rng = createRng(hashSeed(career.seed, career.year, 'bosman', playerId))
    const deal = { playerId, from: career.clubId, to: clubId, fee: 0, free: true, salary: round10(priceOf(p).salary * 1.1), years: p.age >= 31 ? rng.int(1, 2) : rng.int(2, 3), bonus: 0 }
    const market = forgetPlayer(next.market, playerId)
    next = notify({ ...next, market: { ...market, pending: [...market.pending, deal] } }, 'contract', `${p.name} חתם על קדם-חוזה ב${next.clubs[clubId].name} ויעזוב בסוף העונה.`)
  }
  const { approaches, approachFrom } = next.market
  const rng = createRng(hashSeed(career.seed, career.year, career.date, 'approach'))
  if (career.date < approachFrom || weekOf(career) > LAST_APPROACH || approaches.length >= MAX_APPROACHES || !rng.chance(APPROACH_CHANCE)) return next
  const free = expiring(next).filter((p) => !approaches.some((a) => a.playerId === p.id))
  if (!free.length) return next
  const player = rng.weighted(free, (p) => Math.max(1, worth(p) - 40))
  const buyers = Object.values(next.clubs).filter((club) => {
    const gap = player.overall - levelOf(club.prestige)
    return club.id !== next.clubId && gap >= -5 && gap <= 10 && hasForeignRoom(next, club, player)
  })
  if (!buyers.length) return next
  const club = rng.pick(buyers)
  const market = { ...next.market, approaches: [...approaches, { playerId: player.id, clubId: club.id, until: addDays(career.date, REPLY_WEEKS * 7) }] }
  return notify({ ...next, market }, 'contract', `${club.name} רוצה להחתים את ${player.name} בחינם לעונה הבאה. יש לך ${REPLY_WEEKS} שבועות לחדש לו את החוזה.`)
}

export function contractWeek(career) {
  const wait = bosmanWeek(career) - weekOf(career)
  let next = career
  if (wait === NOTICE_BEFORE) next = contractNotice(next, ' מפגרת החורף קבוצות אחרות יוכלו להחתים אותם בחינם.')
  if (wait === 1) next = renewRivals(next)
  return wait <= 0 ? approach(next) : next
}
