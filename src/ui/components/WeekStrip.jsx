import { CalendarDays } from 'lucide-react'
import { useMemo } from 'react'
import { SEASON_WEEKS, weekOf } from '../../world/calendar.js'
import { weekBlock } from '../../world/prep.js'
import { weekView } from '../../world/weekView.js'
import WeekCell from './WeekCell.jsx'

const SHOWN = 5

// השבועות הקרובים בראש מסך הבית. שבוע פנוי או אירוע שנקבע: onPick. כל השאר, והכפתור שבסוף, פותחים את הלו"ז.
export default function WeekStrip({ career, onOpen, onPick }) {
  const weeks = useMemo(() => {
    const now = weekOf(career)
    return Array.from({ length: Math.min(SHOWN, SEASON_WEEKS - now) }, (_, i) => ({ view: weekView(career, now + i), bookable: !weekBlock(career, now + i) }))
  }, [career])
  if (!weeks.length) return null
  return (
    <div className="flex shrink-0 gap-1.5">
      <ul aria-label="השבועות הקרובים" className="grid min-w-0 flex-1 auto-cols-fr grid-flow-col gap-1.5 p-px">
        {weeks.map(({ view, bookable }) => {
          const pick = bookable || view.prep
          return (
            <li key={view.week} className="min-w-0">
              <button type="button" title={bookable ? 'קביעת אירוע הכנה' : view.prep ? 'פרטי האירוע' : 'ללו"ז'} onClick={() => (pick ? onPick(view.week) : onOpen())} className="block h-full w-full text-start">
                <WeekCell career={career} view={view} bookable={bookable} />
              </button>
            </li>
          )
        })}
      </ul>
      <button type="button" aria-label={'ללו"ז המלא'} onClick={onOpen} className="flex w-12 flex-col items-center justify-center gap-0.5 rounded-lg bg-raised text-xs font-semibold text-aqua active:bg-line">
        <CalendarDays size={18} aria-hidden="true" />
        לו"ז
      </button>
    </div>
  )
}
