import { BONUS_KEYS, BONUS_NAMES } from '../../../data/sponsors.js'
import { SEASON_WEEKS } from '../../../world/calendar.js'
import { formatMoney } from '../../format.js'

export const seasonAmount = (base) => base * SEASON_WEEKS
export const yearsText = (n) => (n === 1 ? 'עונה אחת' : `${n} עונות`)
export const forYears = (n) => (n === 1 ? 'לעונה אחת' : `ל-${n} עונות`)
export const bonusList = (bonuses) => BONUS_KEYS.filter((key) => bonuses[key]).map((key) => ({ key, name: BONUS_NAMES[key], amount: bonuses[key] }))
export const bonusText = (bonuses) =>
  bonusList(bonuses)
    .map((b) => `${b.name} ${formatMoney(b.amount)}`)
    .join(', ')
