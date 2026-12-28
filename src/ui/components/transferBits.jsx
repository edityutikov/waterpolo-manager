import { useGame } from '../../state/useGame.js'
import { windowStatus } from '../../world/calendar.js'
import { isLastSeason } from '../../world/players.js'
import { foreignCap, foreignCount, futureSquadOf, isForeign } from '../../world/squads.js'
import { pendingDeal } from '../../world/transfers.js'
import { formatDay } from '../format.js'

export const Tag = ({ tone, children }) => <span className={`shrink-0 rounded px-1.5 text-xs leading-5 font-bold whitespace-nowrap ${tone}`}>{children}</span>

// "מצטרף בחלון הבא" / "עוזב בחלון הבא" לשחקן שיש עליו העברה ממתינה. קדם-חוזה מתבצע בקיץ.
export function MoveTag({ playerId }) {
  const { career } = useGame()
  const deal = pendingDeal(career, playerId)
  if (!deal) return null
  const when = deal.free ? 'בקיץ' : 'בחלון הבא'
  return deal.to === career.clubId ? <Tag tone="bg-kelp text-deep">מצטרף {when}</Tag> : <Tag tone="bg-rope text-deep">עוזב {when}</Tag>
}

// יתרת החוזה. העונה האחרונה בולטת. quiet = מציגים רק אותה, small = אותיות קטנות לשורות צפופות.
export function ContractTag({ player: p, quiet = false, small = false }) {
  const size = small ? 'px-1! text-[0.6875rem]!' : ''
  if (isLastSeason(p)) return <Tag tone={`bg-doubt text-deep ${size}`}>עונה אחרונה</Tag>
  if (quiet) return null
  return <Tag tone={`bg-deep text-mist ${size}`}>{p.contract ? `חוזה ${p.contract}` : 'בלי חוזה'}</Tag>
}

// זר ביחס למדינת הליגה של club. בלי club: של הקבוצה שלי.
export function ForeignTag({ player, club }) {
  const { career } = useGame()
  return isForeign(player, club ?? career.clubs[career.clubId]) ? <Tag tone="bg-deep text-aqua">זר</Tag> : null
}

// מכסת הזרים של הקבוצה שלי, כולל העברות ממתינות
export function ForeignCount() {
  const { career } = useGame()
  const club = career.clubs[career.clubId]
  const count = foreignCount(futureSquadOf(career, club.id), club)
  return (
    <span className="num whitespace-nowrap">
      זרים: <b className={count >= foreignCap(club) ? 'text-buoy' : 'text-foam'}>{`\u2066${count}/${foreignCap(club)}\u2069`}</b>
    </span>
  )
}

function statusText(career) {
  const status = windowStatus(career.day)
  if (status.open) {
    if (status.weekends > 1) return `חלון ההעברות פתוח: נשארו ${status.weekends} סופי שבוע`
    return status.weekends === 1 ? 'חלון ההעברות פתוח: סוף שבוע אחרון' : 'חלון ההעברות פתוח: נסגר אחרי המועד הזה'
  }
  if (status.opensDay === null) return 'חלון ההעברות סגור: ייפתח בתחילת העונה הבאה'
  return `חלון ההעברות סגור: ייפתח ב-${formatDay(career.year, status.opensDay)}`
}

export function WindowStatus({ className = '' }) {
  const { career } = useGame()
  const { open } = windowStatus(career.day)
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${className}`}>
      <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${open ? 'bg-kelp' : 'bg-rope'}`} />
      <span className="truncate">{statusText(career)}</span>
    </span>
  )
}
