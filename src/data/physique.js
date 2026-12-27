import { clamp } from '../world/rng.js'

// טווחי גובה (ס"מ) ומשקל (ק"ג) של שחקן בוגר לפי לאום: שחקן שדה, סנטר, שוער
const BALKAN = { field: [190, 198, 90, 100], CF: [196, 205, 102, 115], GK: [196, 205, 94, 105] }
const BALANCED = { field: [188, 196, 87, 96], CF: [194, 202, 98, 110], GK: [194, 203, 91, 102] }
export const BODY = {
  srb: BALKAN,
  cro: BALKAN,
  mne: BALKAN,
  hun: BALANCED,
  gre: BALANCED,
  ita: { field: [185, 193, 84, 93], CF: [191, 199, 95, 106], GK: [191, 200, 88, 99] },
  esp: { field: [182, 191, 80, 89], CF: [189, 197, 92, 103], GK: [189, 198, 85, 96] },
  isr: { field: [177, 186, 74, 84], CF: [184, 194, 85, 97], GK: [186, 195, 80, 92] },
}
export const bodyRange = (nationality, position) => BODY[nationality][position] ?? BODY[nationality].field

// איפה בתוך הטווח נמצאת כל עמדה: מגן סנטר למעלה, כנפיים למטה
const PLACE = { GK: 0.5, CF: 0.55, CB: 0.75, LD: 0.5, RD: 0.5, LW: 0.28, RW: 0.28 }
const OUTLIERS = 0.05
export const MAX_LEFTIES = 3 // בסגל, בייצור העולם

const RIGHT_POSITIONS = ['RW', 'RD']

// יד חזקה וגוף של שחקן בוגר. canBeLefty = לא הגענו לתקרת השמאליים בסגל.
export function createPhysique(rng, { nationality, position, canBeLefty = true }) {
  const lefty = rng.chance(RIGHT_POSITIONS.includes(position) ? 0.36 : 0.07)
  const [h0, h1, w0, w1] = bodyRange(nationality, position)
  let tall = clamp(PLACE[position] + rng.gauss() * 0.24, 0, 1)
  let heavy = clamp(tall * 0.6 + PLACE[position] * 0.4 + rng.gauss() * 0.18, 0, 1)
  if (rng.chance(OUTLIERS)) {
    // חריג: עד מחצית הטווח מחוץ לגבולות
    const over = rng.range(0.1, 0.5)
    const up = rng.chance(0.5)
    tall = up ? 1 + over : -over
    heavy = up ? 1 + over * 0.7 : -over * 0.7
  }
  return {
    hand: lefty && canBeLefty ? 'left' : 'right',
    height: Math.round(h0 + (h1 - h0) * tall),
    weight: Math.round(w0 + (w1 - w0) * heavy),
  }
}

// height ו-weight שמורים כשל בוגר. צעירים נמוכים וקלים יותר, ומתמלאים עד גיל 22. בני 14-15 עוד צומחים מהר.
export function bodyOf({ height, weight, age }) {
  const young = clamp((22 - age) / 6, 0, 1)
  const kid = clamp(16 - age, 0, 2)
  return { height: Math.round(height - 4 * young - 3.5 * kid), weight: Math.round(weight - 9 * young - 5.5 * kid) }
}

// סטייה מהממוצע בעולם המשחק, ביחידות של 10 ק"ג ו-10 ס"מ
export const massOf = (body) => (body.weight - 92) / 10
export const tallOf = (body) => (body.height - 191) / 10

// דגש טבעי לפי לאום. מאוזן אחר כך כדי שהדירוג הכללי לא ישתנה.
export const NATURAL = { isr: { speed: 3, endurance: 3, strength: -3 } }

// כמה נקודות תכונה שווים 10 ק"ג או 10 ס"מ
export const BODY_EFFECT = {
  duel: 4, // משקל במאבקי כוח ובשמירה על הסנטר
  speed: 0.015, // אובדן מהירות יחסי ל-10 ק"ג
  drain: 0.06, // תוספת עייפות יחסית ל-10 ק"ג
  shotOver: 2.5, // גובה בזריקה מול שומר
  block: 5, // גובה בחסימה
  keeper: 3, // גובה שוער מול זריקות מרחוק
  keeperLob: 6, // גובה שוער מול לובים
}
