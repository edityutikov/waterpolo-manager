import { TYPE_NAMES } from '../world/calendar.js'
import { COMP_NAMES } from '../world/cups.js'

// צבע ושם קצר לכל סוג שבוע, אותו דבר ברצועה בבית ובלוח העונה
export const WEEK_TONE = { league: 'bg-aqua', cup: 'bg-buoy', euro: 'bg-kelp', playoff: 'bg-rope', preseason: 'bg-mist', winter: 'bg-foam', free: 'bg-line' }
const SHORT = { ...TYPE_NAMES, league: COMP_NAMES.league, cup: 'גביע', euro: 'אלופות', winter: 'פגרה' }
export const weekName = (kind) => SHORT[kind]
