import { formatClock } from '../format.js'

const TONE = (type) =>
  type.startsWith('goal') || type === 'shootoutGoal' || type === 'shootoutEnd' ? 'font-bold text-buoy' : type === 'exclusion' || type === 'foulOut' || type === 'penalty' ? 'text-rope' : ''

// שורת שידור חיה: האירוע האחרון, ולידו הקודם אם יש מקום
export default function Ticker({ events }) {
  const [last, previous] = events.slice(-2).reverse()
  return (
    <div className="flex h-7 shrink-0 items-center gap-3 overflow-hidden bg-surface px-3 text-sm whitespace-nowrap">
      {last && (
        <p aria-live="polite" className="flex min-w-0 shrink-0 items-center gap-2" style={{ maxWidth: '100%' }}>
          <span className="num shrink-0 text-xs text-mist">{formatClock(last.clock)}</span>
          <span className={`truncate ${TONE(last.type)}`}>{last.text}</span>
        </p>
      )}
      {previous && <p className="min-w-0 truncate border-s border-line ps-3 text-xs text-mist">{previous.text}</p>}
    </div>
  )
}
