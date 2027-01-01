import { isBosmanOpen, isWindowOpen } from './calendar.js'
import { notify } from './inbox.js'
import { loanAvailable } from './loans.js'
import { ownerOf } from './squads.js'
import { pendingDeal } from './transfers.js'

// רשימת מעקב: career.shortlist = { [playerId]: [המצבים שכבר דווחו] }. ההודעה היא רק על מצב חדש.

export const SHORTLIST_MAX = 30
export const STATUSES = ['bosman', 'free', 'loan', 'bid']
const TEXT_MAX = 199

export function statusesOf(career, playerId) {
  if (career.freeAgents[playerId]) return ['free']
  const player = career.players[playerId]
  if (!player) return []
  const has = {
    bosman: player.contract === 1 && isBosmanOpen(career) && !pendingDeal(career, playerId),
    loan: loanAvailable(career, player),
    bid: career.market.rivalBids.some((b) => b.playerId === playerId),
  }
  return STATUSES.filter((s) => has[s])
}

export const isShortlisted = (career, playerId) => Object.hasOwn(career.shortlist, playerId)

export function shortlistBlock(career, player) {
  if (ownerOf(player) === career.clubId) return 'השחקן שלך'
  if (isShortlisted(career, player.id)) return 'הוא כבר ברשימת המעקב'
  return Object.keys(career.shortlist).length >= SHORTLIST_MAX ? `רשימת המעקב מלאה (${SHORTLIST_MAX} שחקנים)` : null
}

export function toggleShortlist(career, playerId) {
  if (isShortlisted(career, playerId)) {
    const { [playerId]: _, ...shortlist } = career.shortlist
    return { ...career, shortlist }
  }
  const player = career.players[playerId] ?? career.freeAgents[playerId]
  if (!player || shortlistBlock(career, player)) return career
  // מה שנכון כבר עכשיו לא ידווח
  return { ...career, shortlist: { ...career.shortlist, [playerId]: statusesOf(career, playerId) } }
}

function statusText(career, playerId, status) {
  if (status === 'bid') return `קיבל הצעה מ${career.clubs[career.market.rivalBids.find((b) => b.playerId === playerId).clubId].name}`
  return { bosman: 'פתוח לקדם-חוזה', free: 'חופשי', loan: 'זמין להשאלה' }[status]
}

// שורה אחת עד TEXT_MAX תווים: מה שלא נכנס נספר ב"ועוד"
function listText(items, max) {
  for (let n = items.length; n > 0; n--) {
    const text = `במעקב: ${items.slice(0, n).join(', ')}${n < items.length ? ` ועוד ${items.length - n}` : ''}.`
    if (text.length <= max) return text
  }
  return `במעקב: ${items.length} עדכונים.`
}

// אחרי מעבר מועדון, ובלי מועדון: מי שנעלם או כבר שלי יוצא, והמצבים מתעדכנים בלי הודעה
export function syncShortlist(career) {
  const known = Object.keys(career.shortlist).filter((id) => {
    const player = career.players[id] ?? career.freeAgents[id]
    return player && (career.clubId === null || ownerOf(player) !== career.clubId)
  })
  return { ...career, shortlist: Object.fromEntries(known.map((id) => [id, statusesOf(career, id)])) }
}

export function shortlistWeek(career) {
  const shortlist = {}
  const news = []
  let gone = 0
  let changed = false
  for (const [id, told] of Object.entries(career.shortlist)) {
    const player = career.players[id] ?? career.freeAgents[id]
    if (!player || ownerOf(player) === career.clubId) {
      if (!player) gone++
      changed = true
      continue
    }
    const now = statusesOf(career, id)
    const fresh = now.filter((s) => !told.includes(s))
    if (fresh.length) news.push(`${player.name} ${fresh.map((s) => statusText(career, id, s)).join(' ו')}`)
    // זמינות להשאלה נשארת מדווחת עד סוף החלון, כדי שלא תוכרז בו פעמיים
    const sticky = told.includes('loan') && isWindowOpen(career)
    const next = STATUSES.filter((s) => now.includes(s) || (s === 'loan' && sticky))
    changed ||= next.join() !== told.join()
    shortlist[id] = next
  }
  if (!changed) return career

  const left = !gone ? '' : gone === 1 ? 'שחקן אחד מהמעקב פרש או עזב את המשחק.' : `${gone} שחקנים מהמעקב פרשו או עזבו את המשחק.`
  const text = [news.length ? listText(news, TEXT_MAX - (left ? left.length + 1 : 0)) : '', left].filter(Boolean).join(' ')
  const result = { ...career, shortlist }
  return text ? notify(result, 'shortlist', text) : result
}
