import { NAME_POOLS } from '../data/namePools.js'
import { EFFECTS, MAX_CONTRACT, POTENTIAL_ERROR, ROLE_IDS, STAFF_SALARY, prestigeFor, roleName, startingStaff, topLevel } from '../data/staff.js'
import { isSeasonOver, weekOf, weeksLeft } from './calendar.js'
import { pay } from './finance.js'
import { notify } from './inbox.js'
import { clamp, createRng, hashSeed } from './rng.js'

// הצוות נשמר ב-career.staff[clubId][role], ותפקיד ריק פשוט חסר. המועמדים ב-career.staffMarket.
// איש צוות: { id, role, name, age, nationality, level, salary, years, former? }. years כולל את העונה הנוכחית, ו-former רק לשחקן עבר (formerPlayers.js).

const moneyText = (v) => `\u2066€${v.toLocaleString('en-US')}\u2069`

export const MARKET_REFRESH = 8 // שבועות
const MIN_SEVERANCE = 8 // שבועות
const NOTICE_WEEK = 30 // תזכורת על חוזים שנגמרים, לקראת הפלייאוף
const NATIONS = Object.keys(NAME_POOLS)

export const staffOf = (career, clubId = career.clubId) => career.staff?.[clubId] ?? {}
export const levelIn = (career, role, clubId = career.clubId) => staffOf(career, clubId)[role]?.level ?? 0
export const effect = (career, role, key, clubId) => EFFECTS[role][key][levelIn(career, role, clubId)]

export const staffBill = (career) => Object.values(staffOf(career)).reduce((s, x) => s + x.salary, 0)

export const potentialError = (career) => POTENTIAL_ERROR[Math.max(levelIn(career, 'youth'), levelIn(career, 'analyst'))]

function createPerson(rng, { id, role, level, homeland, used }) {
  const nationality = rng.chance(0.7) ? homeland : rng.pick(NATIONS)
  const pool = NAME_POOLS[nationality]
  let name
  do name = `${rng.pick(pool.first)} ${rng.pick(pool.last)}`
  while (used.has(name))
  used.add(name)
  return {
    id,
    role,
    name,
    age: Math.round(clamp(38 + level * 2 + rng.gauss() * 7, 27, 66)),
    nationality,
    level,
    salary: Math.round((STAFF_SALARY[level] * rng.range(0.9, 1.15)) / 10) * 10,
    years: rng.int(1, MAX_CONTRACT),
  }
}

const pickLevel = (rng, prestige) => Math.min(rng.int(...startingStaff(prestige).levels), topLevel(prestige))

// ייצור העולם: מועדון קטן מתחיל עם משבצות ריקות
export function createStaff(seed, club) {
  const rng = createRng(hashSeed(seed, 'staff', club.id))
  const roles = [...ROLE_IDS]
  const used = new Set()
  const staff = {}
  for (let n = rng.int(...startingStaff(club.prestige).count); n > 0; n--) {
    const [role] = roles.splice(rng.int(0, roles.length - 1), 1)
    staff[role] = createPerson(rng, { id: `s-${club.id}-${role}`, role, level: pickLevel(rng, club.prestige), homeland: club.leagueId, used })
  }
  return staff
}

export const createAllStaff = (seed, clubs) => Object.fromEntries(Object.values(clubs).map((club) => [club.id, createStaff(seed, club)]))

// מועמדים חדשים: לכל תפקיד 2-3, ואחד מהם לפחות מוכן לחתום אצלנו. שחקני עבר נשארים בשוק עד סוף העונה.
export function refreshStaffMarket(career) {
  const club = career.clubs[career.clubId]
  const rng = createRng(hashSeed(career.seed, career.year, career.date, 'staffMarket'))
  const former = career.staffMarket.filter((x) => x.former)
  const used = new Set([...Object.values(staffOf(career)), ...former].map((x) => x.name))
  const staffMarket = ROLE_IDS.flatMap((role) =>
    Array.from({ length: rng.int(2, 3) }, (_, i) => {
      const level = i === 0 ? rng.int(1, topLevel(club.prestige)) : rng.weighted([1, 2, 3, 4, 5], (l) => [22, 28, 26, 15, 9][l - 1])
      return createPerson(rng, { id: `m${career.date}-${role}-${i}`, role, level, homeland: club.leagueId, used })
    }),
  )
  return { ...career, staffMarket: [...former, ...staffMarket] }
}

const setMine = (career, staff) => ({ ...career, staff: { ...career.staff, [career.clubId]: staff } })
const without = (staff, role) => Object.fromEntries(Object.entries(staff).filter(([id]) => id !== role))
const willSign = (career, level) => career.clubs[career.clubId].prestige >= prestigeFor(level)

// למה אי אפשר לגייס. null = אפשר.
export function hireBlock(career, person) {
  if (!willSign(career, person.level)) return `לא מוכן לחתום: דרושה יוקרה ${prestigeFor(person.level)}, ולמועדון יש ${career.clubs[career.clubId].prestige}`
  if (staffOf(career)[person.role]) return `התפקיד תפוס. כדי לגייס צריך קודם לפטר את ${staffOf(career)[person.role].name}`
  if (career.clubs[career.clubId].budget <= 0) return 'אין כסף בקופה'
  const cap = career.board?.staffCap
  if (cap !== undefined && staffBill(career) + person.salary > cap) return `חורג מתקציב הצוות שההנהלה אישרה: ${moneyText(cap)} לשבוע, ומנוצלים ${moneyText(staffBill(career))}`
  return null
}

export function hireStaff(career, personId) {
  const person = career.staffMarket.find((x) => x.id === personId)
  if (!person || hireBlock(career, person)) return career
  const next = setMine(career, { ...staffOf(career), [person.role]: person })
  return notify({ ...next, staffMarket: career.staffMarket.filter((x) => x !== person) }, 'staff', `${person.name} הצטרף לצוות: ${roleName(person.role)}, רמה ${person.level}.`)
}

// פיצוי פיטורים: השכר עד סוף העונה, ולפחות 8 שבועות. חוזה שהסתיים משתחרר בחינם.
export const severance = (career, person) =>
  isSeasonOver(career) && person.years === 1 ? 0 : person.salary * Math.max(MIN_SEVERANCE, weeksLeft(career))

// ההנהלה לא מאשרת פיצויים שהקופה לא מכסה. לבעלים מותר. null = אפשר.
export const fireBlock = (career, person) => {
  const cost = severance(career, person)
  return career.mode === 'manager' && cost > 0 && cost > career.clubs[career.clubId].budget ? 'ההנהלה לא מאשרת: אין בקופה כסף לפיצויים' : null
}

export function fireStaff(career, role) {
  const person = staffOf(career)[role]
  if (!person || fireBlock(career, person)) return career
  const cost = severance(career, person)
  const next = pay(setMine(career, without(staffOf(career), role)), career.clubId, 'severance', -cost, person.name)
  return notify(next, 'staff', cost ? `${person.name} פוטר מתפקיד ${roleName(role)} וקיבל פיצויים.` : `החוזה של ${person.name} הסתיים והוא שוחרר.`)
}

// אפשר להאריך רק בעונה האחרונה של החוזה
export function extendBlock(career, person) {
  if (person.years > 1) return `החוזה תקף לעוד ${person.years} עונות, כולל הנוכחית`
  return willSign(career, person.level) ? null : `לא מוכן להאריך: דרושה יוקרה ${prestigeFor(person.level)}`
}

export function extendStaff(career, role) {
  const person = staffOf(career)[role]
  if (!person || extendBlock(career, person)) return career
  const next = setMine(career, { ...staffOf(career), [role]: { ...person, years: MAX_CONTRACT } })
  return notify(next, 'staff', `${person.name} האריך את החוזה בעוד ${MAX_CONTRACT - 1} עונות.`)
}

export const staffReminder = (career) => (weekOf(career) === NOTICE_WEEK ? staffNotice(career) : career)

export function staffNotice(career) {
  const ending = Object.values(staffOf(career)).filter((x) => x.years === 1)
  if (!ending.length) return career
  return notify(career, 'contract', `חוזים בצוות שמסתיימים בסוף העונה: ${ending.map((x) => `${x.name} (${roleName(x.role)})`).join(', ')}`.slice(0, 199))
}

// מעבר עונה: חוזים מתקצרים. אצל המשתמש מי שלא הוארך עוזב, ואצל המחשב מגיע מחליף.
export function renewStaff(career) {
  const staff = {}
  const left = []
  for (const club of Object.values(career.clubs)) {
    const mine = club.id === career.clubId
    const rng = createRng(hashSeed(career.seed, career.year, 'staffRenew', club.id))
    const used = new Set(Object.values(staffOf(career, club.id)).map((x) => x.name))
    staff[club.id] = {}
    for (const [role, person] of Object.entries(staffOf(career, club.id))) {
      if (person.years > 1) staff[club.id][role] = { ...person, age: person.age + 1, years: person.years - 1 }
      else if (mine) left.push(person)
      else staff[club.id][role] = createPerson(rng, { id: `s-${club.id}-${role}-${career.year}`, role, level: pickLevel(rng, club.prestige), homeland: club.leagueId, used })
    }
  }
  return { next: { ...career, staff }, left }
}
