const HORN = new Set(['quarterEnd', 'final', 'shotClock'])
const WHISTLE = new Set(['start', 'exclusion', 'penalty', 'timeout', 'shootoutStart'])

// מה להשמיע עבור מה שקרה במנוע מאז הפריים הקודם: רשימה של [צליל, אפשרויות]
export function soundsFor(events, fx, userTeam) {
  const list = []
  for (const e of events) {
    if (HORN.has(e.type)) list.push(['horn', { long: e.type !== 'shotClock' }])
    else if (WHISTLE.has(e.type)) list.push(['whistle', { long: e.type === 'start' }])
    else if (e.type.startsWith('goal') || e.type === 'shootoutGoal') {
      list.push(['whistle', {}], ['crowd', { happy: e.team === userTeam }])
    }
  }
  const splash = fx.filter((f) => f.type === 'splash' || f.type === 'goal').sort((a, b) => b.size - a.size)[0]
  if (splash) list.push(['splash', { size: splash.size }])
  return list
}
