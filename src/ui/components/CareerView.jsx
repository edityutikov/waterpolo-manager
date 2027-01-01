import { END_REASONS } from '../../data/board.js'
import { seasonLabel } from '../../world/calendar.js'
import { formatDay, isolate } from '../format.js'
import { Card, Column, Columns, SectionTitle } from './bits.jsx'
import ClubBadge from './ClubBadge.jsx'
import ManagerCard from './ManagerCard.jsx'
import Trophy from './Trophy.jsx'

// from יכול להקדים את העונה הנוכחית כשחתמת בפגרה
function period({ from, end }, year) {
  if (from > (end ? end.year : year)) return `מעונת ${seasonLabel(from)}`
  if (!end) return `${seasonLabel(from)} עד היום`
  return from === end.year ? seasonLabel(from) : `${seasonLabel(from)} עד ${seasonLabel(end.year)}`
}

// לשונית הקריירה: הסך של המאמן ולצדו הקדנציות, החדשה קודם
export default function CareerView({ career }) {
  const { manager, clubs, year } = career
  const percent = manager.matches ? Math.round((manager.wins / manager.matches) * 100) : 0
  return (
    <Columns className="grid-cols-[1fr_1.4fr]">
      <Column>
        <ManagerCard />
        <Card className="mt-2 flex items-center justify-between gap-2">
          <span className="text-sm text-mist">אחוז ניצחונות</span>
          <span className="num text-2xl font-black text-buoy">{percent}%</span>
        </Card>
      </Column>
      <Column>
        <SectionTitle>הקדנציות שלך</SectionTitle>
        <ul className="space-y-2">
          {manager.stints
            .map((stint, i) => {
              const club = clubs[stint.clubId]
              const trophies = Object.entries(stint.trophies).filter(([, n]) => n > 0)
              return (
                <li key={i}>
                  <Card>
                    <div className="flex items-center gap-2">
                      <ClubBadge club={club} size={36} />
                      <div className="min-w-0 flex-1 leading-tight">
                        <h3 className="truncate font-bold">{club.name}</h3>
                        <p className="num text-xs text-mist">
                          {period(stint, year)}
                          {stint.since && `, הגעת ב-${isolate(formatDay(stint.since))}`}
                        </p>
                      </div>
                      {trophies.map(([key, n]) => (
                        <span key={key} className="flex shrink-0 items-center">
                          <Trophy type={key} className="size-7" />
                          {n > 1 && <span className="num text-sm font-bold">×{n}</span>}
                        </span>
                      ))}
                    </div>
                    <p className="num mt-1 text-sm">
                      עונות: <b>{stint.seasons}</b>. ניצחונות <b className="text-kelp">{stint.wins}</b>, תיקו <b>{stint.draws}</b>, הפסדים <b className="text-rope">{stint.losses}</b>
                    </p>
                    <p className={`text-sm font-semibold ${stint.end ? 'text-mist' : 'text-aqua'}`}>{stint.end ? END_REASONS[stint.end.reason] : 'המועדון הנוכחי'}</p>
                  </Card>
                </li>
              )
            })
            .reverse()}
        </ul>
      </Column>
    </Columns>
  )
}
