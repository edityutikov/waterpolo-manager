import { Plus } from 'lucide-react'
import { YOUTH_SIDE, campLevel, formatOf } from '../../data/prep.js'
import { formatShortDay } from '../format.js'
import { PREP_SHORT, WEEK_TONE, weekName } from '../weekKinds.js'

function outcome({ result, home }, clubId) {
  const pens = result.shootout
  const gap = (result.home - result.away || (pens ? pens[0] - pens[1] : 0)) * (home === clubId ? 1 : -1)
  return gap > 0 ? ['נ', 'text-kelp'] : gap < 0 ? ['ה', 'text-rope'] : ['ת', 'text-mist']
}

// מה כתוב בשורה השנייה של אירוע הכנה
function prepLine(career, { type, games, camp, tournament }) {
  if (type === 'camp') return campLevel(camp.level).name
  if (type === 'tournament') return formatOf(tournament.format).name
  const { away } = games[0]
  return away === YOUTH_SIDE ? 'נוער עד 18' : career.clubs[away].short
}

// שבוע אחד: תאריך, סוג, היריבה אם יש, והאם חלון ההעברות פתוח. bookable: שבוע פנוי שאפשר לקבוע בו אירוע הכנה.
export default function WeekCell({ career, view, bookable = false }) {
  const { clubs, clubId } = career
  const { kind, games, maybe, past, now, prep } = view
  const idle = games.length === 0 && maybe.length === 0 && !prep
  const [friendlyLetter, friendlyTone] = prep?.type === 'friendly' && prep.done ? outcome(prep.games[0], clubId) : []
  const kinds = [...new Set([...games.map((f) => f.comp), ...maybe.map((e) => e.type)])]
  return (
    <div className={`relative h-full min-w-0 overflow-hidden rounded-lg py-1 ps-2 pe-0.5 text-xs leading-tight ${bookable ? 'border border-dashed border-buoy/50' : idle ? 'border border-dashed border-line' : 'bg-surface'} ${now ? 'ring-1 ring-buoy' : ''} ${past ? 'opacity-60' : ''}`}>
      <span aria-hidden="true" className={`absolute inset-y-0 start-0 w-1 ${WEEK_TONE[prep ? 'prep' : kind]}`} />
      <p className="flex items-center gap-0.5">
        <span className="num shrink-0 text-mist">{formatShortDay(view.date)}</span>
        <span className="truncate font-bold tracking-tight">{prep ? PREP_SHORT[prep.type] : (kinds.length ? kinds : [kind]).map(weekName).join('/')}</span>
      </p>
      {games.map((f) => {
        const [letter, tone] = f.result ? outcome(f, clubId) : []
        return (
          <p key={f.id} className="flex items-center gap-0.5 tracking-tight">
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
          {bookable ? (
            <span className="flex min-w-0 items-center gap-0.5 rounded bg-buoy/15 px-1 font-bold text-buoy">
              <Plus size={12} aria-hidden="true" className="shrink-0" />
              הכנה
            </span>
          ) : (
            <span className={`truncate ${prep ? 'text-foam' : ''}`}>{prep ? prepLine(career, prep) : maybe.length ? 'אם תעלו' : kind === 'free' ? 'בלי משחק שלך' : 'בלי משחקים'}</span>
          )}
          {friendlyLetter && (
            <b className={`num ms-auto shrink-0 ${friendlyTone}`}>
              {friendlyLetter} {prep.games[0].result.home}:{prep.games[0].result.away}
            </b>
          )}
          {view.window && <span role="img" aria-label="חלון ההעברות פתוח" title="חלון ההעברות פתוח" className="ms-auto size-2 shrink-0 rounded-full bg-kelp" />}
        </p>
      )}
    </div>
  )
}
