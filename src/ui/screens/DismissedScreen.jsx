import { END_REASONS, REPUTATION } from '../../data/board.js'
import { useGame } from '../../state/useGame.js'
import { seasonLabel } from '../../world/calendar.js'
import { currentStint } from '../../world/manager.js'
import { Button, Card, Column, Columns } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import Trophy from '../components/Trophy.jsx'
import { formatDay } from '../format.js'

const TROPHY_NAMES = [
  ['league', 'אליפות'],
  ['cup', 'גביע'],
  ['euro', 'ליגת האלופות'],
]

// מחליף את כל מסכי הניהול אחרי שהקדנציה הסתיימה
export default function DismissedScreen({ onLeave }) {
  const { career, dispatch } = useGame()
  const stint = currentStint(career)
  const { end } = stint
  const club = career.clubs[stint.clubId]
  const last = career.history.at(-1)
  const won = TROPHY_NAMES.filter(([key]) => stint.trophies[key] > 0)

  const rows = [
    ['תקופה', stint.from === end.year ? seasonLabel(end.year) : `${seasonLabel(stint.from)} עד ${seasonLabel(end.year)}`],
    ['עונות מלאות', stint.seasons],
    ['מאזן', `${stint.wins} ניצחונות, ${stint.draws} תיקו, ${stint.losses} הפסדים`],
    ...(last && last.year >= stint.from ? [[`עונת ${seasonLabel(last.year)}`, `מקום ${last.position} בליגה`]] : []),
    ['אמון בסיום', Math.round(end.trust)],
    ['מוניטין היום', `${Math.round(career.manager.reputation)}${end.reason === 'contract' ? '' : ` (הפיטורים: \u2066${REPUTATION.fired}\u2069)`}`],
  ]

  return (
    <main className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom)] pl-[max(0.75rem,env(safe-area-inset-left))]">
      <Columns>
        <Column className="flex flex-col gap-2 *:shrink-0 before:m-auto after:m-auto">
          <div>
            <h1 className="text-2xl leading-tight font-black">{END_REASONS[end.reason]}</h1>
            <p className="num text-sm text-mist">
              {formatDay(end.date)} {end.date.slice(0, 4)}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <ClubBadge club={club} size={52} />
            <div className="min-w-0">
              <p className="truncate text-lg font-bold">{club.name}</p>
              <p className="truncate text-sm text-mist">{career.managerName}</p>
            </div>
          </div>
          <p className="text-sm text-mist">הקריירה נשארת שמורה. שוק מאמנים יגיע בגרסה עתידית.</p>
          <Button
            variant="primary"
            onClick={() => {
              onLeave()
              dispatch({ type: 'CLOSE' })
            }}
          >
            חזרה למסך הפתיחה
          </Button>
        </Column>
        <Column className="flex flex-col gap-2 *:shrink-0 before:m-auto after:m-auto">
          <Card>
            <dl className="space-y-1 text-sm">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="shrink-0 text-mist">{label}</dt>
                  <dd className="num text-end font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card className="flex items-center justify-center gap-4">
            {won.length ? (
              won.map(([key, name]) => (
                <span key={key} className="flex flex-col items-center text-xs">
                  <Trophy type={key} className="size-10" />
                  <span className="num">
                    {name} × {stint.trophies[key]}
                  </span>
                </span>
              ))
            ) : (
              <p className="text-sm text-mist">בתקופה הזו לא זכיתם בתארים.</p>
            )}
          </Card>
        </Column>
      </Columns>
    </main>
  )
}
