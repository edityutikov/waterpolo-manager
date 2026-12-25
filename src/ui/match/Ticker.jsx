import { formatClock } from '../format.js'

const TONE = (type) =>
  type.startsWith('goal') || type === 'shootoutGoal' || type === 'shootoutEnd' ? 'font-bold text-buoy' : type === 'exclusion' || type === 'foulOut' || type === 'penalty' ? 'text-rope' : ''

// שידור חי: האחרון למעלה
export default function Ticker({ events }) {
  const recent = events.slice(-3).reverse()
  return (
    <ol aria-live="polite" aria-label="שידור חי" className="h-[5.25rem] overflow-hidden bg-surface px-3 py-1.5">
      {recent.map((e, i) => (
        <li key={e.id} className={`flex h-6 items-center gap-2 ${i > 0 ? 'text-sm opacity-75' : ''}`}>
          <span className="num w-10 shrink-0 text-xs text-mist">{formatClock(e.clock)}</span>
          <span className={`truncate ${TONE(e.type)}`}>{e.text}</span>
        </li>
      ))}
    </ol>
  )
}
