import { ChevronLeft } from 'lucide-react'
import { useState } from 'react'
import { useGame } from '../../state/useGame.js'
import { STOPS } from '../../world/advance.js'
import { daysBetween, isSeasonOver, seasonLabel } from '../../world/calendar.js'
import { vacancyList } from '../../world/jobs.js'
import { currentStint } from '../../world/manager.js'
import { Button, Card, Column, Columns, Empty, Meter, SectionTitle } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import Flag from '../components/Flag.jsx'
import JobSheet, { JobTag, WeeksLeft } from '../components/JobSheet.jsx'
import { formatDay } from '../format.js'
import TenureRecap from './DismissedScreen.jsx'

const weeksText = (n) => (n === 0 ? 'פחות משבוע בלי מועדון' : n === 1 ? 'שבוע בלי מועדון' : `${n} שבועות בלי מועדון`)

// מחליף את כל מסכי הניהול כשלמאמן אין מועדון
export default function JobMarketScreen({ onLeave }) {
  const { career, stop, dispatch } = useGame()
  const [openId, setOpenId] = useState(null)
  const [recap, setRecap] = useState(false)

  if (career.jobs.recap || recap)
    return (
      <TenureRecap
        onClose={() => {
          setRecap(false)
          if (career.jobs.recap) dispatch({ type: 'JOBS_RECAP' })
        }}
      />
    )

  const { date, year, manager } = career
  const reputation = Math.round(manager.reputation)
  const weeks = Math.max(0, Math.floor(daysBetween(currentStint(career).end.date, date) / 7))
  const jobs = vacancyList(career)

  return (
    <main className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom)] pl-[max(0.75rem,env(safe-area-inset-left))]">
      <Columns>
        <Column className="flex flex-col gap-2 *:shrink-0">
          <h1 className="text-2xl leading-tight font-black">מאמן פנוי</h1>
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate font-bold">
                <bdi>{manager.name}</bdi>
              </p>
              <p className="num shrink-0 text-sm text-mist">
                מוניטין <b className="text-foam">{reputation}</b> מתוך 100
              </p>
            </div>
            <Meter value={reputation} tone="bg-buoy" className="mt-1" />
            <p className="num mt-1.5 text-sm text-mist">
              {weeksText(weeks)}. {formatDay(date)}, עונת {seasonLabel(year)}
            </p>
          </Card>
          {STOPS[stop] && (
            <p role="status" className="rounded-xl bg-raised px-3 py-1 text-sm font-semibold">
              {STOPS[stop]}
            </p>
          )}
          {isSeasonOver(career) ? (
            <Button variant="primary" onClick={() => dispatch({ type: 'NEXT_SEASON', year })}>
              המשך לעונה הבאה
            </Button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="primary" className="px-2 text-sm" onClick={() => dispatch({ type: 'FINISH_DAY', date })}>
                המשך לשבוע הבא
              </Button>
              <Button className="px-2 text-sm" onClick={() => dispatch({ type: 'NEXT_EVENT', date })}>
                המשך לאירוע הבא
              </Button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button className="px-2 text-sm" onClick={() => setRecap(true)}>
              סיכום הקדנציה
            </Button>
            <Button
              className="px-2 text-sm"
              onClick={() => {
                onLeave()
                dispatch({ type: 'CLOSE' })
              }}
            >
              חזרה לתפריט
            </Button>
          </div>
        </Column>
        <Column>
          <SectionTitle>
            משרות פנויות <span className="num">({jobs.length})</span>
          </SectionTitle>
          {jobs.length === 0 ? (
            <Empty>אין כרגע משרה פנויה. מועדונים פותחים משרות במהלך העונה ובסופה, אז כדאי להתקדם בזמן.</Empty>
          ) : (
            <Card flush>
              <ul>
                {jobs.map((job) => (
                  <li key={job.clubId} className="border-t border-line first:border-t-0">
                    <JobRow job={job} onOpen={() => setOpenId(job.clubId)} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </Column>
      </Columns>
      {openId && <JobSheet key={openId} clubId={openId} onClose={() => setOpenId(null)} />}
    </main>
  )
}

function JobRow({ job, onOpen }) {
  const { club, league, position, teams } = job
  return (
    <button type="button" onClick={onOpen} className="flex min-h-13 w-full items-center gap-2 px-2.5 py-1 text-start active:bg-raised">
      <ClubBadge club={club} size={34} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate leading-tight font-bold">{club.name}</span>
          <JobTag job={job} />
        </span>
        <span className="flex items-center gap-1.5 text-xs text-mist">
          <Flag nation={club.leagueId} />
          <bdi className="min-w-0 truncate">{league.name}</bdi>
        </span>
        <span className="num flex flex-wrap gap-x-2.5 text-xs text-mist">
          <span>יוקרה {club.prestige}</span>
          <span>{position === null ? 'עוד לא שיחקו' : `מקום ${position} מתוך ${teams}`}</span>
          <WeeksLeft weeks={job.weeksLeft} />
        </span>
      </span>
      <ChevronLeft size={18} aria-hidden="true" className="shrink-0 text-mist" />
    </button>
  )
}
