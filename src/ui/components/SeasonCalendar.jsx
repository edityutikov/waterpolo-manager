import { useEffect, useMemo, useRef } from 'react'
import { bosmanDate } from '../../world/calendar.js'
import { seasonWeeks } from '../../world/weekView.js'
import { formatDay, formatMonth } from '../format.js'
import { WEEK_TONE, weekName } from '../weekKinds.js'
import WeekCell from './WeekCell.jsx'

const LEGEND = ['league', 'cup', 'euro', 'playoff', 'preseason', 'winter', 'free']

// המקרא של לוח העונה, בעמודה הצדדית
export function CalendarKey({ career }) {
  return (
    <ul className="space-y-0.5 text-xs text-mist">
      {LEGEND.map((kind) => (
        <li key={kind} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`size-2 rounded-sm ${WEEK_TONE[kind]}`} />
          {weekName(kind)}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2 rounded-full bg-kelp" />
        חלון העברות פתוח
      </li>
      <li>מסגרת מקווקוות: בלי משחק שלך</li>
      <li>קדם-חוזים מ-{formatDay(bosmanDate(career.calendar))}</li>
    </ul>
  )
}

// כל העונה מהצד של הקבוצה שלי: שורה לכל חודש, תא לכל שבוע. קו מקווקו = שבוע בלי משחק שלי.
export default function SeasonCalendar({ career }) {
  const months = useMemo(() => {
    const groups = new Map()
    for (const v of seasonWeeks(career)) groups.set(v.date.slice(0, 7), [...(groups.get(v.date.slice(0, 7)) ?? []), v])
    return [...groups]
  }, [career])
  const current = useRef(null)
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'center' })
  }, [])
  return (
    <div className="space-y-2">
      {months.map(([month, weeks]) => (
        <section key={month} ref={weeks.some((v) => v.now) ? current : null} className="grid grid-cols-[3.1rem_1fr] items-stretch gap-2">
          <h2 className="self-center text-sm font-bold">{formatMonth(month)}</h2>
          <ul className="grid grid-cols-5 gap-1.5">
            {weeks.map((view) => (
              <li key={view.week} className="min-w-0">
                <WeekCell career={career} view={view} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
