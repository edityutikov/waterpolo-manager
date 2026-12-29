import { hashSeed } from '../world/rng.js'

// 224 פורטרטים ב-public/portraits, שנחתכו ב-scripts/cutPortraits.mjs. השיוך מחושב בכל טעינה ולא נשמר בשמירה.
export const PORTRAIT_COUNTS = { young: 64, prime: 80, vet: 48, gk: 32 }
export const PORTRAIT_CACHE = 'portraits-v1' // מחליפים מספר כשמחליפים תמונות, כי המטמון לא בודק עדכונים
const KEEPER_HALF = 16 // gk_00..15 צעירים ובוגרים, gk_16..31 בוגרים וותיקים
export const BOY_AGE = 16
// הפנים הצעירות באמת בכל מאגר, לשחקני נוער עד גיל 16
export const BOYS = {
  young: [0, 2, 5, 6, 9, 10, 12, 13, 16, 18, 22, 24, 25, 27, 29, 30, 31, 32, 35, 36, 37, 38, 40, 42, 43, 45, 47, 48, 50, 52, 54, 56, 57, 59, 61, 63],
  gk: [0, 2, 4, 6, 7, 11, 12, 15],
}

const nameOf = (group, i) => `${group}_${String(i).padStart(2, '0')}`
export const PORTRAIT_NAMES = Object.entries(PORTRAIT_COUNTS).flatMap(([group, count]) => Array.from({ length: count }, (_, i) => nameOf(group, i)))

export const portraitGroup = ({ position, age }) => (position === 'GK' ? 'gk' : age <= 21 ? 'young' : age <= 29 ? 'prime' : 'vet')

// צעדים ראשוניים שזרים לגודל של כל מאגר, ולכן כל צעד עובר על כל התמונות
const STEPS = [7, 11, 13, 17, 19, 23, 29, 31]

// כל הפורטרטים של המאגר, מהמועדף לפחות מועדף. הסדר קבוע לשחקן, והעדפות הגיל רק מקדימות חלק ממנו.
function choices(p) {
  const group = portraitGroup(p)
  const count = PORTRAIT_COUNTS[group]
  const seed = hashSeed('portrait', p.id)
  const step = STEPS[(seed >>> 16) % STEPS.length]
  const order = Array.from({ length: count }, (_, k) => ((seed % count) + k * step) % count)
  const first = (test) => [...order.filter(test), ...order.filter((i) => !test(i))]
  if (p.age <= BOY_AGE) return first((i) => BOYS[group].includes(i))
  if (group === 'gk') return first((i) => (i < KEEPER_HALF) === (p.age <= 25))
  return order
}

// שיוך בלי כפילויות לקבוצת שחקנים אחת. הצעירים בוחרים ראשונים, כי הפנים שמתאימות להם מעטות.
export function assignPortraits(players) {
  const taken = new Set()
  const result = new Map()
  const boy = (p) => p.age <= BOY_AGE
  for (const p of [...players].sort((a, b) => boy(b) - boy(a) || (a.id < b.id ? -1 : 1))) {
    const group = portraitGroup(p)
    const list = choices(p)
    const name = nameOf(group, list.find((i) => !taken.has(nameOf(group, i))) ?? list[0])
    taken.add(name)
    result.set(p.id, name)
  }
  return result
}

// לכל מצב קריירה: שיוך לכל מועדון, מחושב רק כשמציגים אותו
const cache = new WeakMap()
function clubPortraits(career, clubId) {
  let entry = cache.get(career)
  if (!entry) {
    const clubs = new Map([[career.clubId, [...career.youth.u18, ...career.youth.u16]]])
    for (const p of Object.values(career.players)) {
      if (!clubs.has(p.clubId)) clubs.set(p.clubId, [])
      clubs.get(p.clubId).push(p)
    }
    cache.set(career, (entry = { clubs, done: new Map() }))
  }
  if (!entry.done.has(clubId)) entry.done.set(clubId, assignPortraits(entry.clubs.get(clubId) ?? []))
  return entry.done.get(clubId)
}

// { name, flip }. flip = שיקוף התמונה, כשלשחקן מחוץ למועדון שלי יש אותו פורטרט כמו לשחקן שלי.
export function portraitOf(career, player) {
  const mine = clubPortraits(career, career.clubId)
  if (mine.has(player.id)) return { name: mine.get(player.id), flip: false }
  const name = (player.clubId && clubPortraits(career, player.clubId).get(player.id)) || nameOf(portraitGroup(player), choices(player)[0])
  return { name, flip: [...mine.values()].includes(name) }
}
