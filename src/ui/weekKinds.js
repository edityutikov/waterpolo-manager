import { TYPE_NAMES } from '../world/calendar.js'
import { COMP_NAMES } from '../world/cups.js'

// צבע ושם קצר לכל סוג שבוע, אותו דבר ברצועה בבית ובלוח העונה
export const WEEK_TONE = { league: 'bg-aqua', cup: 'bg-buoy', euro: 'bg-kelp', playoff: 'bg-rope', preseason: 'bg-mist', winter: 'bg-foam', free: 'bg-line', prep: 'bg-doubt' }
const SHORT = { ...TYPE_NAMES, league: COMP_NAMES.league, cup: 'גביע', euro: 'אלופות', winter: 'פגרה', prep: 'אירוע הכנה' }
export const PREP_SHORT = { friendly: 'משחק אימון', camp: 'מחנה', tournament: 'טורניר' }
// מדי התרגול, לפי סדר ההצגה
export const DRILL_NAMES = [
  ['attack', 'התקפה'],
  ['defense', 'הגנה'],
  ['powerplay', 'אחד יותר'],
  ['mandown', 'אחד פחות'],
  ['center', 'משחק סנטר (2 מ׳)'],
  ['zonal', 'אזורית'],
  ['cohesion', 'טקטיקה'],
]
export const weekName = (kind) => SHORT[kind]
