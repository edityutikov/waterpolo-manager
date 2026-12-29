import { isDoubtful } from '../world/squads.js'

// המספר על הכובע: נייבי על לבן, לבן על אדום של שוער
export const capInk = (position) => (position === 'GK' ? '#ffffff' : '#0b2340')

// צבעי הטבעת סביב הפורטרט: [בהיר, כהה]
export const RINGS = {
  selected: ['#ffe98a', '#e0a100'],
  out: ['#ff9a94', '#c9342c'],
  doubt: ['#ffc48a', '#d9731a'],
  away: ['#86abff', '#1f4fc4'],
  keeper: ['#a4efff', '#1a93b3'],
  normal: ['#f2fafd', '#6d8c9b'],
}

// מצב אחד לכל שחקן, לפי סדר החשיבות. out = מורחק או סיים לשחק במשחק חי, side = 'home' או 'away' במשחק חי.
export function ringOf({ player, selected, out, side }) {
  if (selected) return 'selected'
  if (out || (player.injury && !isDoubtful(player))) return 'out'
  if (player.injury) return 'doubt'
  if (side === 'away') return 'away'
  return player.position === 'GK' ? 'keeper' : 'normal'
}
