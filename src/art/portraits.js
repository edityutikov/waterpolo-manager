import { hashSeed } from '../world/rng.js'

// 224 פורטרטים ב-public/portraits, שנחתכו ב-scripts/cutPortraits.mjs. הפורטרט של כל שחקן ננעל בשמירה, ב-world/faces.js.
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

// הבגרות: בגיל 21 עוברים פעם אחת מהמאגר הצעיר לבוגר. מי שנוצר בגיל 30 ומעלה מקבל פנים ותיקות.
export const GROWN_AGE = 21
export const portraitGroup = ({ position, age }, grown = GROWN_AGE) => (position === 'GK' ? 'gk' : age < grown ? 'young' : age <= 29 ? 'prime' : 'vet')

const indexOf = (name) => Number(name.split('_')[1])
// פנים שנשארו מהנוער אצל מי שכבר בגר
export const hasOutgrown = ({ position, age, face }) =>
  age >= GROWN_AGE && (position === 'GK' ? BOYS.gk.includes(indexOf(face)) : face.startsWith('young'))

// צעדים ראשוניים שזרים לגודל של כל מאגר, ולכן כל צעד עובר על כל התמונות
const STEPS = [7, 11, 13, 17, 19, 23, 29, 31]
const LEGACY_GROWN = 22

// כל הפורטרטים של המאגר, מהמועדף לפחות מועדף. הסדר קבוע לשחקן, והעדפות הגיל רק מקדימות חלק ממנו.
// legacy: בדיוק כמו לפני שהפורטרט ננעל בשמירה, כדי שהמרה לא תחליף פנים (migrate.js)
function choices(p, legacy) {
  const group = portraitGroup(p, legacy ? LEGACY_GROWN : GROWN_AGE)
  const count = PORTRAIT_COUNTS[group]
  const seed = hashSeed('portrait', p.id)
  const step = STEPS[(seed >>> 16) % STEPS.length]
  const order = Array.from({ length: count }, (_, k) => ((seed % count) + k * step) % count)
  const first = (list, test) => [...list.filter(test), ...list.filter((i) => !test(i))]
  let list = order
  if (p.age <= BOY_AGE) list = first(order, (i) => BOYS[group].includes(i))
  else if (group === 'gk') {
    list = first(order, (i) => (i < KEEPER_HALF) === (p.age <= 25))
    if (!legacy && p.age >= GROWN_AGE) list = first(list, (i) => !BOYS.gk.includes(i))
  }
  return list.map((i) => nameOf(group, i))
}

// שיוך בלי כפילויות לקבוצת שחקנים אחת, מעבר לפנים שכבר תפוסות בה. הצעירים בוחרים ראשונים, כי הפנים שמתאימות להם מעטות.
export function assignPortraits(players, { taken = [], legacy = false } = {}) {
  const used = new Set(taken)
  const result = new Map()
  const boy = (p) => p.age <= BOY_AGE
  for (const p of [...players].sort((a, b) => boy(b) - boy(a) || (a.id < b.id ? -1 : 1))) {
    const list = choices(p, legacy)
    const name = list.find((x) => !used.has(x)) ?? list[0]
    used.add(name)
    result.set(p.id, name)
  }
  return result
}

const cache = new WeakMap()
function myFaces(career) {
  let mine = cache.get(career)
  if (!mine) {
    const own = [...Object.values(career.players).filter((p) => p.clubId === career.clubId), ...career.youth.u18, ...career.youth.u16]
    cache.set(career, (mine = { ids: new Set(own.map((p) => p.id)), faces: new Set(own.filter((p) => !p.mirrored).map((p) => p.face)) }))
  }
  return mine
}

// { name, flip }. flip = שיקוף התמונה: קבוע אצל מי שהצטרף למועדון שבו הפנים שלו כבר תפוסות,
// וגם לשחקן מחוץ למועדון שלי שיש לו אותו פורטרט כמו לשחקן שלי.
export function portraitOf(career, player) {
  const mine = myFaces(career)
  return { name: player.face, flip: Boolean(player.mirrored) || (!mine.ids.has(player.id) && mine.faces.has(player.face)) }
}
