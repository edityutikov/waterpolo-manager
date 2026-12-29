import { ChevronLeft, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useGame } from '../../state/useGame.js'
import { TYPE_NAMES, weekOf } from '../../world/calendar.js'
import { breakStatus, canCancel, nextFreeWeek, prepTitle } from '../../world/prep.js'
import { weekView } from '../../world/weekView.js'
import { Button, Card, Column, Columns, Page } from '../components/bits.jsx'
import PrepSheet from '../components/PrepSheet.jsx'
import SeasonCalendar, { CalendarKey } from '../components/SeasonCalendar.jsx'
import { formatMoney, formatShortDay } from '../format.js'
import { PREP_SHORT } from '../weekKinds.js'

// הלו"ז: כל העונה לפי שבועות, ובצד קביעת אירועי הכנה, מצב הפגרה והאירועים שנקבעו
export default function ScheduleScreen({ onEvent }) {
  const { career, dispatch } = useGame()
  const [week, setWeek] = useState(null) // השבוע שחלון הקביעה פתוח עליו
  const { free, status } = useMemo(() => ({ free: nextFreeWeek(career), status: breakStatus(career) }), [career])
  const planned = career.prep.filter((e) => !e.done).sort((a, b) => a.week - b.week)
  const now = weekOf(career)
  const dateOf = (w) => weekView(career, w).date

  return (
    <Page title={'לו"ז'} actions={<p className="min-w-0 flex-1 truncate text-sm text-mist">{free === undefined ? 'אין עוד שבועות פנויים העונה' : 'לחיצה על שבוע עם "+ הכנה" קובעת בו משחק אימון, מחנה או טורניר'}</p>}>
      <Columns className="grid-cols-[10rem_1fr] gap-2!">
        <Column className="space-y-2">
          <Button variant="primary" className="w-full flex-col gap-0! px-1! leading-tight whitespace-nowrap" disabled={free === undefined} onClick={() => setWeek(free)}>
            <span className="flex items-center gap-1 text-sm">
              <Plus size={16} aria-hidden="true" />
              קבע אירוע הכנה
            </span>
            <span className="num text-xs font-normal">{free === undefined ? 'אין שבוע פנוי' : `הפנוי הקרוב: ${formatShortDay(dateOf(free))}`}</span>
          </Button>

          <Card className="px-2.5 py-1.5 text-sm">
            <h2 className="font-bold">{status ? TYPE_NAMES[status.period] : 'אין עוד פגרה העונה'}</h2>
            {status?.items.map(({ type, event, free: open }) => (
              <p key={type} className="num flex justify-between gap-2">
                <span className="text-mist">{PREP_SHORT[type]}</span>
                {event ? (
                  <b className="text-doubt">{event.done ? 'התקיים' : `נקבע ל-${formatShortDay(dateOf(event.week))}`}</b>
                ) : (
                  <b className={open ? 'text-kelp' : 'text-mist'}>{open ? 'זמין' : 'אין שבוע פנוי'}</b>
                )}
              </p>
            ))}
          </Card>

          {planned.length > 0 && (
            <section>
              <h2 className="mb-1 text-sm font-bold">אירועים שנקבעו</h2>
              <ul className="space-y-1">
                {planned.map((event) => {
                  const name = `${PREP_SHORT[event.type]}, ${formatShortDay(dateOf(event.week))}`
                  return (
                    <li key={event.id} className="flex overflow-hidden rounded-xl bg-surface">
                      <button type="button" onClick={() => (event.week === now ? onEvent() : setWeek(event.week))} className="flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center px-2 py-1 text-start text-xs leading-tight active:bg-raised">
                        <span className="num font-bold whitespace-nowrap">{name}</span>
                        <span className="text-mist">{prepTitle(career, event)}</span>
                        {event.week === now && (
                          <span className="flex items-center font-bold text-buoy">
                            כניסה לאירוע
                            <ChevronLeft size={14} aria-hidden="true" />
                          </span>
                        )}
                      </button>
                      {canCancel(event) && (
                        <button
                          type="button"
                          aria-label={`ביטול ${name}${event.cost > 0 ? ` והחזר ${formatMoney(event.cost)}` : ''}`}
                          title="ביטול והחזר מלא"
                          onClick={() => dispatch({ type: 'CANCEL_PREP', week: event.week })}
                          className="grid w-9 shrink-0 place-items-center border-s border-line text-rope active:bg-raised"
                        >
                          <X size={16} aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          <CalendarKey career={career} />
        </Column>
        <Column>
          <SeasonCalendar career={career} onPick={setWeek} />
        </Column>
      </Columns>
      {week !== null && <PrepSheet week={week} onClose={() => setWeek(null)} />}
    </Page>
  )
}
