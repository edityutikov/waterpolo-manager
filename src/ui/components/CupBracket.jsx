import { dateOfStage } from '../../world/calendar.js'
import { roundName } from '../../world/cups.js'
import { formatDay } from '../format.js'
import ClubBadge from './ClubBadge.jsx'
import ClubLink from './ClubLink.jsx'

function Match({ fixture: f, clubs, userClubId, onClub }) {
  const { result } = f
  const goals = result && [result.home, result.away]
  const pens = result?.shootout
  const won = result && (goals[0] - goals[1] || (pens ? pens[0] - pens[1] : 0))
  return (
    <li className={`rounded-xl bg-surface px-2 py-1 ${f.home === userClubId || f.away === userClubId ? 'ring-1 ring-buoy' : ''}`}>
      {[f.home, f.away].map((id, i) => {
        const winner = result && (i === 0 ? won > 0 : won < 0)
        return (
          <ClubLink key={id} club={clubs[id]} onClub={onClub} className={`flex h-7 w-full items-center gap-1.5 text-sm ${winner ? 'font-bold' : result ? 'text-mist' : ''}`}>
            <ClubBadge club={clubs[id]} size={20} />
            <span className={`min-w-0 flex-1 truncate ${id === userClubId ? 'text-buoy' : ''}`}>{clubs[id].short}</span>
            {pens && <span className="num text-xs text-mist">({pens[i]})</span>}
            {result && <span className="num w-5 text-center">{goals[i]}</span>}
          </ClubLink>
        )
      })}
    </li>
  )
}

// עמודה לכל שלב, מהראשון (ימין) לגמר (שמאל)
export default function CupBracket({ career, comp, leagueId = null, stages, onClub }) {
  return (
    <div className="scroll-thin grid min-h-full auto-cols-[minmax(7.4rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-1">
      {stages.map((stage) => {
        const fixtures = career.fixtures.filter((f) => f.comp === comp && f.round === stage && f.leagueId === leagueId)
        return (
          <section key={stage} className="flex flex-col">
            <h2 className="mb-1.5 text-sm leading-tight font-bold">
              {roundName(comp, stage)}
              <span className="num block text-xs font-normal text-mist">{formatDay(dateOfStage(career.calendar, comp, stage))}</span>
            </h2>
            {fixtures.length ? (
              <ul className="flex flex-1 flex-col justify-around gap-1.5">
                {fixtures.map((f) => (
                  <Match key={f.id} fixture={f} clubs={career.clubs} userClubId={career.clubId} onClub={onClub} />
                ))}
              </ul>
            ) : (
              <p className="grid flex-1 place-items-center rounded-xl border border-dashed border-line p-3 text-center text-sm text-mist">הזיווגים ייקבעו אחרי השלב הקודם</p>
            )}
          </section>
        )
      })}
    </div>
  )
}
