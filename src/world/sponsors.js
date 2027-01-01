// ספונסרים: הצעות בפתיחת עונה, מו"מ, תשלום שבועי ובונוסים בסיום. המספרים ב-src/data/sponsors.js.
import {
  BONUS_NAMES, BROKEN, CAMP_DISCOUNT, COMPANIES, COUNTER, CUT, FAVOURITE, GOALS, KIT_BASE, LIMIT, MAIN_OFFERS, MAX_ROUNDS, MAX_YEARS,
  PATIENCE_LOSS, PERK_GAME, PROFILES, SLOTS, SLOT_NAMES, YEAR_COST,
} from '../data/sponsors.js'
import { SEASON_WEEKS, weekOf } from './calendar.js'
import { CUP_FINAL, EURO_KNOCKOUT, cupWinner, winnerOf } from './cups.js'
import { pay, weeklySponsor } from './finance.js'
import { notify } from './inbox.js'
import { PLAYOFF_TEAMS, champion, clubSeries, leagueTable } from './playoffs.js'
import { clamp, createRng, hashSeed } from './rng.js'
import { leagueClubIds } from './squads.js'

const round10 = (v) => Math.round(v / 10) * 10
const round100 = (v) => Math.round(v / 100) * 100
const moneyText = (v) => `\u2066€${v.toLocaleString('en-US')}\u2069`
const ledgerType = (slot) => (slot === 'main' ? 'sponsor' : 'kit')

export const noSponsors = () => ({ main: null, kit: null, offers: [], broken: false })
export const sponsorsOf = (career) => career.sponsors ?? noSponsors()
export const vacantSlots = (career) => SLOTS.filter((slot) => !sponsorsOf(career)[slot])
export const SPONSOR_WEEK = (career) => Math.max(...career.calendar.filter((e) => e.type === 'preseason').map((e) => e.week))

const withSponsors = (career, patch) => ({ ...career, sponsors: { ...sponsorsOf(career), ...patch } })
const rngOf = (career, ...parts) => createRng(hashSeed(career.seed, career.year, 'sponsors', ...parts))
const myClub = (career) => career.clubs[career.clubId]
const playsIn = (f, id) => f.home === id || f.away === id
const inEurope = (career) => career.fixtures.some((f) => f.comp === 'euro' && playsIn(f, career.clubId))

// המיקום שמצפים מהמועדון לפי היוקרה שלו ביחס לליגה
function outlook(career) {
  const club = myClub(career)
  const ids = leagueClubIds(career, club.leagueId)
  const higher = ids.filter((id) => {
    const { prestige } = career.clubs[id]
    return prestige > club.prestige || (prestige === club.prestige && id.localeCompare(club.id, 'en', { numeric: true }) < 0)
  })
  return { expected: 1 + higher.length, teams: ids.length }
}

// ---------- ההצעות ----------

// עונה טובה מעלה את ההצעות, חוזה שנשבר מוריד אותן
function reputationOf(career, expected) {
  // רק עונה במועדון הזה, ורק האחרונה
  const entry = career.history.at(-1)
  const last = entry?.clubId === career.clubId && !entry.partial && entry.year >= career.year - 1 ? entry : null
  const form = last ? Math.min(1.08, 1 + clamp((expected - last.position) * 0.015, -0.06, 0.06) + 0.02 * last.titles.length) : 1
  return sponsorsOf(career).broken ? form * BROKEN : form
}

const takenNames = (career) => {
  const { main, kit, offers } = sponsorsOf(career)
  return new Set([main, kit, ...offers].filter(Boolean).map((c) => c.company))
}

function pickName(rng, list, used) {
  const free = list.filter((name) => !used.has(name))
  const name = rng.pick(free.length ? free : list)
  used.add(name)
  return name
}

// חברות מקומיות למועדון ישראלי וזרות לאחרים, עם קצת ערבוב
function mainName(career, rng, used) {
  const israeli = myClub(career).leagueId === 'isr'
  const local = rng.chance(0.25) ? !israeli : israeli
  return pickName(rng, COMPANIES[local ? 'local' : 'global'], used)
}

const newOffer = (fields) => ({ goal: 1, place: null, floor: null, bonuses: {}, perk: null, rounds: 0, patience: 100, closed: false, ...fields, first: fields.base })

function mainOffers(career, used) {
  const W = weeklySponsor(myClub(career))
  const { expected, teams } = outlook(career)
  const reputation = reputationOf(career, expected)
  // בונוס אירופי מוצע רק למי שמשחק שם העונה
  const keys = Object.keys(PROFILES.solid.bonuses).filter((k) => k !== 'euro' || inEurope(career))
  const share = (k) => (FAVOURITE.keys.includes(k) ? (FAVOURITE.share[expected] ?? 1) : 1)
  const fourth = rngOf(career, 'main', 'fourth').pick(['solid', 'ambitious'])
  return [...MAIN_OFFERS, fourth].map((key, i) => {
    const profile = PROFILES[key]
    const rng = rngOf(career, 'main', i)
    const place = clamp(expected + profile.place, 1, teams - 1)
    return newOffer({
      id: `${career.year}-main-${i}`,
      slot: 'main',
      company: mainName(career, rng, used),
      profile: key,
      base: round10(W * profile.base * reputation * rng.range(0.98, 1.02)),
      years: rng.int(...profile.years),
      place,
      floor: profile.floor === null ? null : clamp(expected + profile.floor, Math.min(place + 1, teams - 1), teams - 1),
      bonuses: Object.fromEntries(keys.map((k) => [k, round100(profile.bonuses[k] * share(k) * W * SEASON_WEEKS * reputation)])),
      expected,
      teams,
    })
  })
}

// ההטבה חייבת להיות שימושית: בונוס אירופה רק למי שמשחק שם העונה, ורק לעונה אחת
function kitOffers(career, used) {
  const W = weeklySponsor(myClub(career))
  const { expected, teams } = outlook(career)
  const reputation = reputationOf(career, expected)
  return ['plain', inEurope(career) ? 'euro' : 'cup', 'camp'].map((type, i) => {
    const rng = rngOf(career, 'kit', i)
    const years = type === 'euro' ? 1 : rng.int(1, 2)
    const perk =
      type === 'plain' ? null
        : type === 'camp' ? { type, value: rng.pick(CAMP_DISCOUNT) }
          : { type, value: round10(W * PERK_GAME[type]) }
    return newOffer({
      id: `${career.year}-kit-${i}`,
      slot: 'kit',
      company: pickName(rng, COMPANIES.kit, used),
      profile: years === 2 ? 'solid' : 'bridge',
      base: round10(W * KIT_BASE[perk ? 'perk' : 'plain'] * reputation * rng.range(0.98, 1.02)),
      years,
      perk,
      expected,
      teams,
    })
  })
}

export function openSponsors(career) {
  const next = withSponsors(career, { offers: [] })
  const vacant = vacantSlots(next)
  if (!vacant.length) return next
  const used = takenNames(next)
  const offers = vacant.flatMap((slot) => (slot === 'main' ? mainOffers : kitOffers)(next, used))
  // במצב "מאמן בלבד" ההנהלה בוחרת וחותמת מיד
  if (next.mode === 'manager') return autoSignSponsors(withSponsors(next, { offers }))
  const text = 'הצעות חסות חדשות מחכות במסך הכספים. חוזה שלא ייבחר לפני מחזור 1 ייחתם כברירת מחדל.'
  return notify(withSponsors(next, { offers }), 'finance', text)
}

// ההצעה הצנועה שתמיד זמינה. מחושבת בכל פעם ולא נשמרת.
export function defaultOffer(career, slot) {
  const share = slot === 'main' ? PROFILES.basic.base : KIT_BASE.basic
  const rng = rngOf(career, slot, 'basic')
  const used = takenNames(career)
  return newOffer({
    id: `${career.year}-${slot}-basic`,
    slot,
    company: slot === 'main' ? mainName(career, rng, used) : pickName(rng, COMPANIES.kit, used),
    profile: 'basic',
    base: round10(weeklySponsor(myClub(career)) * share),
    years: 1,
    ...outlook(career),
  })
}

export function openOffers(career, slot) {
  if (sponsorsOf(career)[slot]) return []
  const list = sponsorsOf(career).offers.filter((o) => o.slot === slot && !o.closed)
  return list.length ? list : [defaultOffer(career, slot)]
}

export const findOffer = (career, id) =>
  sponsorsOf(career).offers.find((o) => o.id === id) ?? vacantSlots(career).map((slot) => defaultOffer(career, slot)).find((o) => o.id === id)

// ---------- המשא ומתן ----------

export function yearsRange(offer) {
  if (offer.profile === 'basic' || offer.perk?.type === 'euro') return [1, 1]
  return [1, offer.slot === 'kit' ? 2 : MAX_YEARS]
}

// בספונסר המשני ובברירת המחדל אין יעד לבחור
const goalOf = (offer, goal) => (offer.slot === 'kit' || offer.profile === 'basic' ? 1 : goal)
const lengthFactor = (offer, years) => 1 - YEAR_COST * Math.abs(years - offer.years)

export function offerTerms(offer, years, goal) {
  const g = GOALS[goalOf(offer, goal)]
  const last = offer.teams - 1
  const place = offer.place === null ? null : clamp(offer.place + g.places, 1, last)
  // התחייבות שאפתנית חייבת לשאת סיכון, גם כשלהצעה המקורית אין רף
  const floor = offer.floor !== null ? offer.floor + g.places : g.id === 2 ? offer.expected + 2 : null
  return {
    base: round10(offer.base * lengthFactor(offer, years) * g.base),
    years,
    goal: g.id,
    place,
    floor: floor === null ? null : clamp(floor, Math.min((place ?? 0) + 1, last), last),
    bonuses: Object.fromEntries(Object.entries(offer.bonuses).map(([k, v]) => [k, round100(v * g.bonus)])),
  }
}

// התקרה הנסתרת של החברה לאורך ולרמת היעד האלה
const limitOf = (career, offer) => rngOf(career, offer.slot, offer.id, 'limit').range(...LIMIT)
const ceilingOf = (career, offer, years, goal) => offer.first * limitOf(career, offer) * lengthFactor(offer, years) * GOALS[goalOf(offer, goal)].base

export function talkBlock(career, offerId, terms) {
  const offer = findOffer(career, offerId)
  if (!offer) return 'ההצעה כבר לא זמינה'
  if (sponsorsOf(career)[offer.slot]) return `כבר יש חוזה עם ${SLOT_NAMES[offer.slot]}`
  if (offer.closed) return 'החברה פרשה מהמשא ומתן'
  if (!terms) return null
  const { base, years, goal } = terms
  const [min, max] = yearsRange(offer)
  if (!Number.isInteger(years) || years < min || years > max) return 'אורך החוזה לא אפשרי'
  if (!GOALS[goal]) return 'רמת היעד לא אפשרית'
  const current = offerTerms(offer, years, goal).base
  if (!Number.isInteger(base) || base <= 0 || base % 10 !== 0 || base > current * 1.5) return 'הבסיס לא אפשרי'
  if (offer.profile === 'basic' && base !== current) return 'חוזה ברירת המחדל לא פתוח למשא ומתן'
  if (offer.rounds >= MAX_ROUNDS && base > current) return 'זו ההצעה הסופית: אפשר לקבל אותה או לוותר'
  return null
}

// שבועות העונה שכבר עברו משולמים בבת אחת, כדי שכל חוזה יהיה שווה עונה שלמה
function sign(career, offer, terms, message) {
  const { base, years, goal, place, floor, bonuses } = terms
  const { slot, company, profile, perk } = offer
  const contract = { slot, company, profile, base, years, goal, place, floor, bonuses, perk, strikes: 0 }
  const paid = pay(career, career.clubId, ledgerType(slot), weekOf(career) * base, `${company}, השלמה מתחילת העונה`)
  const offers = sponsorsOf(paid).offers.filter((o) => o.slot !== slot)
  const text = message?.(contract) ?? `נחתם חוזה עם ${company}: ${moneyText(base)} לשבוע.`
  return notify(withSponsors(paid, { [slot]: contract, offers }), 'finance', text)
}

export function negotiate(career, offerId, { base, years, goal }) {
  if (talkBlock(career, offerId, { base, years, goal })) return career
  const offer = findOffer(career, offerId)
  const terms = offerTerms(offer, years, goal)
  const ceiling = ceilingOf(career, offer, years, goal)
  if (base <= Math.max(ceiling, terms.base)) return sign(career, offer, { ...terms, base })

  const excess = base / ceiling - 1
  const patience = Math.max(0, offer.patience - PATIENCE_LOSS.find(([upTo]) => excess <= upTo)[1])
  const talk = { ...offer, rounds: offer.rounds + 1, patience, closed: patience === 0 }
  // דרישה מוגזמת לא מזכה בהצעה נגדית
  if (!talk.closed && excess <= 0.15) talk.base = round10(offer.base + (offer.first * limitOf(career, offer) - offer.base) * COUNTER)
  const next = withSponsors(career, { offers: sponsorsOf(career).offers.map((o) => (o.id === offer.id ? talk : o)) })
  return talk.closed ? notify(next, 'finance', `${offer.company} פרשה מהמשא ומתן.`) : next
}

export function signSponsor(career, offerId) {
  if (talkBlock(career, offerId)) return career
  const offer = findOffer(career, offerId)
  return sign(career, offer, offerTerms(offer, offer.years, 1))
}

// סיכוי גס לכל בונוס לפי המיקום הצפוי, רק כדי להשוות בין הצעות
function chances(career, expected) {
  const byRank = (first, second, top4, rest) => (expected === 1 ? first : expected === 2 ? second : expected <= PLAYOFF_TEAMS ? top4 : rest)
  return {
    place: 0.5,
    playoff: byRank(0.95, 0.9, 0.7, 0.15),
    cup: byRank(0.5, 0.25, 0.1, 0.03),
    title: byRank(0.55, 0.25, 0.1, 0.02),
    euro: inEurope(career) ? 0.4 : 0.02,
  }
}

const PERK_GAMES = { euro: 3, cup: 1.5 }

function offerValue(career, offer) {
  const p = chances(career, offer.expected)
  const { base, bonuses } = offerTerms(offer, offer.years, 1)
  const extra = Object.entries(bonuses).reduce((s, [k, v]) => s + v * p[k], 0)
  const { perk } = offer
  const perkValue = !perk ? 0 : perk.type === 'camp' ? perk.value * 3 * weeklySponsor(myClub(career)) : perk.value * PERK_GAMES[perk.type]
  return base * SEASON_WEEKS + extra + perkValue
}

export const autoSignSponsors = (career) =>
  vacantSlots(career).reduce((next, slot) => {
    const best = openOffers(next, slot).reduce((a, b) => (offerValue(next, b) > offerValue(next, a) ? b : a))
    return signSponsor(next, best.id)
  }, career)

export function sponsorDeadline(career) {
  if (weekOf(career) < SPONSOR_WEEK(career)) return career
  const next = vacantSlots(career).reduce((c, slot) => {
    const offer = defaultOffer(c, slot)
    const text = ({ company, base }) => `לא נבחר ${SLOT_NAMES[slot]} לפני מחזור 1, ולכן נחתם חוזה ברירת מחדל עם ${company}: ${moneyText(base)} לשבוע.`
    return sign(c, offer, offerTerms(offer, 1, 1), text)
  }, career)
  return sponsorsOf(next).offers.length ? withSponsors(next, { offers: [] }) : next
}

// ---------- לאורך העונה ----------

export const payWeek = (career) =>
  SLOTS.reduce((next, slot) => {
    const contract = sponsorsOf(next)[slot]
    return contract ? pay(next, next.clubId, ledgerType(slot), contract.base, contract.company) : next
  }, career)

const achieved = {
  place: (c, e) => c.place !== null && e.position <= c.place,
  playoff: (c, e) => e.playoff !== null,
  cup: (c, e) => e.titles.includes('cup'),
  title: (c, e) => e.titles.includes('league'),
  euro: (c, e) => Boolean(e.euro) && e.euro !== 'שלב הבתים',
}

const PERK_NOTES = { euro: 'משחקי אירופה', cup: 'משחקי הגביע' }

export function settleSponsors(career, entry) {
  let next = career
  let total = 0
  let broken = false
  const cuts = []
  const contracts = {}
  const bonus = (amount, note) => {
    total += amount
    next = pay(next, next.clubId, 'sponsorBonus', amount, note)
  }
  for (const slot of SLOTS) {
    const contract = sponsorsOf(career)[slot]
    if (!contract) continue
    for (const [key, amount] of Object.entries(contract.bonuses)) {
      if (achieved[key](contract, entry)) bonus(amount, `${contract.company}: ${BONUS_NAMES[key]}`)
    }
    const { perk } = contract
    if (perk && PERK_NOTES[perk.type]) {
      const games = career.fixtures.filter((f) => f.comp === perk.type && f.result && playsIn(f, career.clubId)).length
      bonus(perk.value * games, `${contract.company}: ${PERK_NOTES[perk.type]}`)
    }
    if (contract.floor === null || entry.position <= contract.floor) continue
    const strikes = Math.min(2, contract.strikes + 1)
    const cut = { ...contract, strikes, base: round10(contract.base * CUT), years: strikes === 2 ? 1 : contract.years }
    contracts[slot] = cut
    broken = true
    cuts.push(
      strikes === 2 ? `${cut.company} מסיימת את החוזה אחרי פספוס שני של הרף.`
        : cut.years > 1 ? `${cut.company} קיצצה את הבסיס ל-${moneyText(cut.base)} לשבוע כי סיימתם מתחת לרף.`
          : `סיימתם מתחת לרף של ${cut.company}.`,
    )
  }
  if (!sponsorsOf(career).main && !sponsorsOf(career).kit) return career
  next = withSponsors(next, { ...contracts, broken })
  const lines = [...(total ? [`בונוסים מהספונסרים: ${moneyText(total)}.`] : []), ...cuts]
  return lines.length ? notify(next, 'finance', lines.join(' ').slice(0, 200)) : next
}

export function renewSponsors(career) {
  const age = (contract) => (contract && contract.years > 1 ? { ...contract, years: contract.years - 1 } : null)
  const { main, kit } = sponsorsOf(career)
  return withSponsors(career, { main: age(main), kit: age(kit), offers: [] })
}

// ---------- מצב חי ----------

const stateOf = (done, missed) => (done ? 'done' : missed ? 'missed' : 'open')

export function sponsorStatus(career, contract) {
  const { clubId, fixtures } = career
  const { leagueId } = myClub(career)
  const table = leagueTable(career, leagueId)
  const index = table.findIndex((r) => r.clubId === clubId)
  const now = table[index].played ? index + 1 : null
  const league = fixtures.filter((f) => f.comp === 'league' && f.leagueId === leagueId)
  const over = league.length > 0 && league.every((f) => f.result)
  const outOfPlayoff = over && index >= PLAYOFF_TEAMS
  const mine = (comp) => fixtures.filter((f) => f.comp === comp && playsIn(f, clubId))
  const winner = champion(fixtures, leagueId)
  const series = clubSeries(career, clubId)
  const cup = cupWinner(fixtures, 'cup', leagueId)
  const lostCup = mine('cup').some((f) => f.result && f.round <= CUP_FINAL && winnerOf(f) !== clubId)
  const quarters = fixtures.filter((f) => f.comp === 'euro' && f.round === EURO_KNOCKOUT)
  const inQuarters = quarters.some((f) => playsIn(f, clubId))
  const states = {
    place: () => stateOf(over && index < contract.place, over && index >= contract.place),
    playoff: () => stateOf(over && !outOfPlayoff, outOfPlayoff),
    cup: () => stateOf(cup === clubId, lostCup || (cup && cup !== clubId)),
    title: () => stateOf(winner === clubId, outOfPlayoff || (winner && winner !== clubId) || (series?.winner && series.winner !== clubId)),
    euro: () => stateOf(inQuarters, !mine('euro').length || quarters.length > 0),
  }
  return {
    bonuses: Object.entries(contract.bonuses).map(([key, amount]) => ({ key, name: BONUS_NAMES[key], amount, state: states[key]() })),
    floor: contract.floor === null ? null : { position: contract.floor, now, ok: now === null || now <= contract.floor },
    now,
  }
}

export function campDiscount(career) {
  const perk = sponsorsOf(career).kit?.perk
  return perk?.type === 'camp' ? perk.value : 0
}

export function perkText(perk) {
  if (!perk) return ''
  if (perk.type === 'camp') return `הנחה של ${Math.round(perk.value * 100)}% על מחנה אימונים`
  return `${moneyText(perk.value)} לכל משחק ${perk.type === 'euro' ? 'באירופה' : 'בגביע המדינה'}`
}

// לשמירה ישנה, ולמאמן שהגיע באמצע העונה: אותה הכנסה שבועית כמו קודם, מחולקת לשני חוזים לעונה הנוכחית
export function legacySponsors(career) {
  const W = weeklySponsor(myClub(career))
  const main = round10(0.8 * W)
  const used = new Set()
  const contract = (slot, base) => {
    const rng = rngOf(career, slot, 'legacy')
    const company = slot === 'main' ? mainName(career, rng, used) : pickName(rng, COMPANIES.kit, used)
    return { slot, company, profile: 'legacy', base, years: 1, goal: 1, place: null, floor: null, bonuses: {}, perk: null, strikes: 0 }
  }
  return { main: contract('main', main), kit: contract('kit', W - main), offers: [], broken: false }
}
