import { formatShortDay } from '../format.js'
import { WEEK_TONE, weekName } from '../weekKinds.js'

function outcome({ result, home }, clubId) {
  const pens = result.shootout
  const gap = (result.home - result.away || (pens ? pens[0] - pens[1] : 0)) * (home === clubId ? 1 : -1)
  return gap > 0 ? ['נ', 'text-kelp'] : gap < 0 ? ['ה', 'text-rope'] : ['ת', 'text-mist']
}

// שבוע אחד: תאריך, סוג, היריבה אם יש, והאם חלון ההעברות פתוח
export default function WeekCell({ career, view }) {
  const { clubs, clubId } = career
  const { kind, games, maybe, past, now } = view
  const idle = games.length === 0 && maybe.length === 0
  const kinds = [...new Set([...games.map((f) => f.comp), ...maybe.map((e) => e.type)])]
  return (
    <div className={`relative h-full min-w-0 overflow-hidden rounded-lg py-1 ps-2.5 pe-1.5 text-xs leading-tight ${idle ? 'border border-dashed border-line' : 'bg-surface'} ${now ? 'ring-1 ring-buoy' : ''} ${past ? 'opacity-60' : ''}`}>
      <span aria-hidden="true" className={`absolute inset-y-0 start-0 w-1 ${WEEK_TONE[kind]}`} />
      <p className="flex items-center gap-1">
        <span className="num shrink-0 text-mist">{formatShortDay(view.date)}</span>
        <span className="truncate font-bold">{(kinds.length ? kinds : [kind]).map(weekName).join(' + ')}</span>
      </p>
      {games.map((f) => {
        const [letter, tone] = f.result ? outcome(f, clubId) : []
        return (
          <p key={f.id} className="flex items-center gap-1">
            <span className="min-w-0 truncate">
              {clubs[f.home === clubId ? f.away : f.home].short}
              {!f.result && <span className="text-mist">{f.neutral ? '' : f.home === clubId ? ', בית' : ', חוץ'}</span>}
            </span>
            {letter && (
              <b className={`num ms-auto shrink-0 ${tone}`}>
                {letter} {f.home === clubId ? f.result.home : f.result.away}:{f.home === clubId ? f.result.away : f.result.home}
              </b>
            )}
          </p>
        )
      })}
      {games.length === 0 && (
        <p className="flex items-center gap-1 text-mist">
          <span className="truncate">{maybe.length ? 'אם תעלו' : kind === 'free' ? 'בלי משחק שלך' : 'בלי משחקים'}</span>
          {view.window && <span role="img" aria-label="חלון ההעברות פתוח" title="חלון ההעברות פתוח" className="ms-auto size-2 shrink-0 rounded-full bg-kelp" />}
        </p>
      )}
    </div>
  )
}
