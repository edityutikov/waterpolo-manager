import { formatClock } from '../format.js'

const TALK_TONE = { Good: 'text-kelp', Meh: 'text-mist', Bad: 'text-rope' }
const TONE = (type) =>
  TALK_TONE[/^(?:talk|solo)(Good|Meh|Bad)$/.exec(type)?.[1]] ??
  (type.startsWith('goal') || type === 'shootoutGoal' || type === 'shootoutEnd' ? 'font-bold text-buoy' : type === 'exclusion' || type === 'foulOut' || type === 'penalty' ? 'text-rope' : '')

// שורת שידור חיה: האירוע האחרון, ולידו הקודם אם יש מקום. note: מצב הסדרה בפלייאוף, במקום האירוע הקודם.
export default function Ticker({ events, note }) {
  const [last, previous] = events.slice(-2).reverse()
  return (
    <div className="flex h-7 shrink-0 items-center gap-3 overflow-hidden bg-surface px-3 text-sm whitespace-nowrap">
      {last && (
        <p aria-live="polite" className={`flex min-w-0 items-center gap-2 ${note ? 'flex-1' : 'shrink-0'}`} style={{ maxWidth: '100%' }}>
          <span className="num shrink-0 text-xs text-mist">{formatClock(last.clock)}</span>
          <span className={`truncate ${TONE(last.type)}`}>{last.text}</span>
        </p>
      )}
      {note && <p className="num ms-auto shrink-0 text-xs font-semibold text-buoy">{note}</p>}
      {previous && !note && <p className="min-w-0 truncate border-s border-line ps-3 text-xs text-mist">{previous.text}</p>}
    </div>
  )
}
