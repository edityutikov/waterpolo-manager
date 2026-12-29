import { useEffect, useMemo, useRef } from 'react'
import { bosmanDate } from '../../world/calendar.js'
import { weekBlock } from '../../world/prep.js'
import { seasonWeeks } from '../../world/weekView.js'
import { formatDay, formatMonth } from '../format.js'
import { WEEK_TONE, weekName } from '../weekKinds.js'
import WeekCell from './WeekCell.jsx'

const LEGEND = ['league', 'cup', 'euro', 'playoff', 'preseason', 'winter', 'prep', 'free']

// המקרא של לוח העונה, בעמודה הצדדית
export function CalendarKey({ career }) {
  return (
    <ul className="grid grid-cols-[auto_auto] justify-between gap-x-1 gap-y-0.5 text-xs text-mist">
      {LEGEND.map((kind) => (
        <li key={kind} className="flex items-center gap-1 whitespace-nowrap">
          <span aria-hidden="true" className={`size-2 rounded-sm ${WEEK_TONE[kind]}`} />
          {weekName(kind)}
        </li>
      ))}
      <li className="col-span-2 flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2 rounded-full bg-kelp" />
        חלון העברות פתוח
      </li>
      <li className="col-span-2">מסגרת מקווקוות: בלי משחק שלך</li>
      <li className="col-span-2">קדם-חוזים מ-{formatDay(bosmanDate(career.calendar))}</li>
    </ul>
  )
}

// כל העונה מהצד של הקבוצה שלי: שורה לכל חודש, תא לכל שבוע. קו מקווקו = שבוע בלי משחק שלי.
// onPick: שבוע שאפשר לקבוע בו, או שכבר נקבע בו אירוע
export default function SeasonCalendar({ career, onPick }) {
  const months = useMemo(() => {
    const groups = new Map()
    for (const v of seasonWeeks(career)) groups.set(v.date.slice(0, 7), [...(groups.get(v.date.slice(0, 7)) ?? []), { view: v, bookable: !weekBlock(career, v.week) }])
    return [...groups]
  }, [career])
  const current = useRef(null)
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'center' })
  }, [])
  return (
    <div className="space-y-2">
      {months.map(([month, weeks]) => (
        <section key={month} ref={weeks.some((w) => w.view.now) ? current : null} className="grid grid-cols-[2.75rem_1fr] items-stretch gap-1">
          <h2 className="self-center text-xs font-bold">{formatMonth(month)}</h2>
          <ul className="grid grid-cols-5 gap-1">
            {weeks.map(({ view, bookable }) => (
              <li key={view.week} className="min-w-0">
                {bookable || view.prep ? (
                  <button type="button" title={bookable ? 'קביעת אירוע הכנה' : 'פרטי האירוע'} onClick={() => onPick(view.week)} className="block h-full w-full text-start">
                    <WeekCell career={career} view={view} bookable={bookable} />
                  </button>
                ) : (
                  <WeekCell career={career} view={view} />
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
