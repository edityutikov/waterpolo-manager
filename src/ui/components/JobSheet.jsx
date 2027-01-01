import { useEffect, useMemo, useState } from 'react'
import { COACH } from '../../data/board.js'
import { VACANCY_REASONS } from '../../data/jobs.js'
import { LEAGUE_BY_ID } from '../../data/leagues.js'
import { useGame } from '../../state/useGame.js'
import { applyBlock, jobTalkBlock, jobView, offerOf, vacancyOf } from '../../world/jobs.js'
import { isJobless } from '../../world/manager.js'
import { leagueClubIds } from '../../world/squads.js'
import { computeStandings } from '../../world/standings.js'
import { previewJob } from '../../world/switchClub.js'
import { formatMoney } from '../format.js'
import { ContractTalk } from '../screens/finance/CoachContractSheet.jsx'
import { Button, Segmented } from './bits.jsx'
import Flag from './Flag.jsx'
import Sheet from './Sheet.jsx'

const CHANCE_TONES = { high: 'bg-kelp', mid: 'bg-buoy', low: 'bg-rope' }
const DEFAULT_TERMS = { years: COACH.years, goal: 1, bonus: 0 }
const TABS = [
  { id: 'goals', name: 'יעדים' },
  { id: 'table', name: 'טבלה' },
]
const JOB_NOTES = {
  send: 'אם המועדון יקבל את הדרישה, החוזה נחתם מיד.',
  last: 'נגמרו הסיבובים. אפשר לחתום או לוותר.',
  rejected: 'הדרישה נדחתה. זו ההצעה החדשה.',
  idle: 'אפשר לבקש תנאים אחרים, או לחתום על ההצעה.',
}
const MOVE_NOTE = 'חתימה מעבירה אותך מיד. הסגל, הנוער, הצוות והכסף נשארים במועדון הנוכחי.'

// תג המצב של משרה: הצעה אישית, דחייה, או הסיכוי להתקבל
export function JobTag({ job }) {
  const [text, tone] = job.offer
    ? ['הצעה אישית', 'bg-aqua']
    : job.vacancy?.answer?.ok === false
      ? ['נדחית', 'bg-mist']
      : [`סיכוי ${job.chance.name}`, CHANCE_TONES[job.chance.level]]
  return <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold text-deep ${tone}`}>{text}</span>
}

export const WeeksLeft = ({ weeks }) => <span className="num whitespace-nowrap">{weeks === 1 ? 'נשאר שבוע' : `נשארו ${weeks} שבועות`}</span>

export default function JobSheet({ clubId, onClose }) {
  const { career } = useGame()
  const talking = career.jobs?.talk?.clubId === clubId
  // אחרי חתימה, ויתור או סגירת המשרה אין יותר מה להציג
  const gone = !career.jobs || (!talking && !vacancyOf(career, clubId) && !offerOf(career, clubId))
  useEffect(() => {
    if (gone) onClose()
  }, [gone, onClose])
  if (gone) return null
  return (
    <Sheet wide bodyClass="px-3 py-2" title={career.clubs[clubId].name} onClose={onClose}>
      {talking ? <JobTalk clubId={clubId} onClose={onClose} /> : <JobFacts clubId={clubId} onClose={onClose} />}
    </Sheet>
  )
}

function usePreview(career, clubId, { years, goal, bonus }) {
  return useMemo(() => previewJob(career, clubId, { years, goal, bonus }), [career, clubId, years, goal, bonus])
}

function JobTalk({ clubId, onClose }) {
  const { career, dispatch } = useGame()
  const jobless = isJobless(career)
  return (
    <ContractTalk
      talk={career.jobs.talk}
      blockFor={(terms) => jobTalkBlock(career, terms)}
      onSend={(terms) => dispatch({ type: 'JOB_NEGOTIATE', ...terms })}
      notes={JOB_NOTES}
      offerLabel="ההצעה של המועדון"
      bonusHint="הבונוס מתווסף לתקציב ההעברות."
      extra={(terms) => <Budget clubId={clubId} terms={terms} />}
      footer={
        <>
          {!jobless && <p className="text-xs text-mist">{MOVE_NOTE}</p>}
          <Confirm
            label="ויתור"
            question="לוותר על המשרה?"
            onConfirm={() => {
              dispatch({ type: 'JOB_DROP', clubId })
              onClose()
            }}
          />
        </>
      }
    />
  )
}

function Budget({ clubId, terms }) {
  const { career } = useGame()
  const { transferBudget, wageCap, estimate } = usePreview(career, clubId, terms)
  return (
    <p className="num rounded-xl bg-deep/50 px-2.5 py-1 text-xs">
      {estimate ? 'הערכה לעונה הבאה: ' : ''}העברות <b>{formatMoney(transferBudget)}</b>, תקרת שכר <b>{formatMoney(wageCap)}</b> לשבוע
    </p>
  )
}

function JobFacts({ clubId, onClose }) {
  const { career } = useGame()
  const [tab, setTab] = useState('goals')
  const job = jobView(career, clubId)
  const preview = usePreview(career, clubId, DEFAULT_TERMS)
  const { club, league, vacancy, offer } = job

  const facts = [
    ['יוקרה', club.prestige],
    ['מקום בליגה', job.position === null ? 'עוד לא שיחקו' : `${job.position} מתוך ${job.teams}`],
    ['חוזק הסגל', job.strength],
    ['קופה', formatMoney(preview.treasury)],
    [preview.estimate ? 'להעברות (הערכה)' : 'תקציב העברות', formatMoney(preview.transferBudget)],
    [preview.estimate ? 'שכר לשבוע (הערכה)' : 'תקרת שכר לשבוע', formatMoney(preview.wageCap)],
  ]

  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="flex min-w-0 flex-col gap-2">
        <p className="flex items-center gap-1.5 text-sm text-mist">
          <Flag nation={club.leagueId} />
          <span className="truncate">
            {LEAGUE_BY_ID[club.leagueId].country}, <bdi>{league.name}</bdi>
          </span>
        </p>
        <dl className="grid grid-cols-2 gap-x-2 gap-y-1">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-mist">{label}</dt>
              <dd className="num text-sm leading-tight font-bold">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-auto flex flex-col gap-1.5">
          <Action job={job} onClose={onClose} />
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <Segmented compact label="מה להציג" value={tab} onChange={setTab} options={TABS} />
        {tab === 'table' ? (
          <Table clubId={clubId} leagueId={club.leagueId} />
        ) : (
          <>
            {preview.estimate ? (
              <p className="text-sm text-mist">העונה הסתיימה. היעדים ייקבעו כשהעונה הבאה תיפתח.</p>
            ) : (
              <ul aria-label="יעדי העונה" className="space-y-1">
                {preview.goals.map((g) => (
                  <li key={g.id} className="text-sm leading-tight">
                    <span className="block text-xs font-bold text-aqua">{g.title}</span>
                    <span className={`num ${g.skip ? 'text-mist' : ''}`}>{g.skip ? 'לא נמדד העונה' : g.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {tab === 'goals' && (vacancy || offer) && (
          <p className="num text-xs text-mist">
            {vacancy && `${VACANCY_REASONS[vacancy.reason]}. `}
            <WeeksLeft weeks={job.weeksLeft} />
          </p>
        )}
      </div>
    </div>
  )
}

function Action({ job, onClose }) {
  const { career, dispatch } = useGame()
  const jobless = isJobless(career)
  const { clubId, vacancy, offer } = job
  const answer = vacancy?.answer
  const blocked = answer || offer ? null : applyBlock(career, clubId)
  const busy = Boolean(career.jobs.talk) // מו"מ פתוח עם מועדון אחר
  return (
    <>
      <div className="flex items-center gap-2">
        <JobTag job={job} />
        {!jobless && offer && <p className="min-w-0 text-xs leading-tight text-mist">{MOVE_NOTE}</p>}
      </div>
      {answer && (
        <p role="status" className={`num text-xs ${answer.ok ? 'text-kelp' : 'text-rope'}`}>
          {answer.text}
        </p>
      )}
      {offer ? (
        <Confirm
          label={jobless ? 'לא מעוניין' : 'להישאר במועדון'}
          question="לדחות את ההצעה?"
          onConfirm={() => {
            dispatch({ type: 'JOB_DROP', clubId })
            onClose()
          }}
        >
          <Button variant="primary" className="flex-1 px-2 text-sm" disabled={busy} onClick={() => dispatch({ type: 'JOB_TALK', clubId })}>
            {busy ? 'יש מו"מ פתוח' : 'למשא ומתן'}
          </Button>
        </Confirm>
      ) : (
        !answer && (
          <>
            {blocked && <p className="num text-xs text-mist">{blocked}.</p>}
            {jobless && (
              <Button variant="primary" className="w-full text-sm" disabled={blocked !== null} onClick={() => dispatch({ type: 'JOB_APPLY', clubId })}>
                הגש מועמדות
              </Button>
            )}
          </>
        )
      )}
    </>
  )
}

// כפתור עם אישור באותה שורה. children = כפתור נוסף לידו
function Confirm({ label, question, onConfirm, children }) {
  const [asking, setAsking] = useState(false)
  if (asking)
    return (
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-xs">{question}</span>
        <Button variant="danger" className="px-3 text-sm" onClick={onConfirm}>
          אישור
        </Button>
        <Button className="px-3 text-sm" onClick={() => setAsking(false)}>
          ביטול
        </Button>
      </div>
    )
  return (
    <div className="flex gap-2">
      {children}
      <Button className="flex-1 px-2 text-sm" onClick={() => setAsking(true)}>
        {label}
      </Button>
    </div>
  )
}

// טבלה מצומצמת, כדי שכל הליגה תיכנס בחלון בלי גלילה
function Table({ clubId, leagueId }) {
  const { career } = useGame()
  const rows = useMemo(
    () =>
      computeStandings(
        leagueClubIds(career, leagueId),
        career.fixtures.filter((f) => f.comp === 'league' && f.leagueId === leagueId),
      ),
    [career, leagueId],
  )
  return (
    <table className="w-full text-xs">
      <thead className="text-mist">
        <tr>
          <th scope="col" className="w-5 font-semibold">#</th>
          <th scope="col" className="text-start font-semibold">קבוצה</th>
          <th scope="col" className="w-8 font-semibold">מש׳</th>
          <th scope="col" className="w-8 font-semibold">נק׳</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.clubId} className={`border-t border-line leading-4 ${r.clubId === clubId ? 'bg-raised font-bold text-buoy' : ''}`}>
            <td className="num text-center">{i + 1}</td>
            <td className="max-w-0 truncate">{career.clubs[r.clubId].short}</td>
            <td className="num text-center">{r.played}</td>
            <td className="num text-center">{r.points}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
