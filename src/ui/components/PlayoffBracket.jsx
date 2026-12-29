import { dateOfStage } from '../../world/calendar.js'
import { PLAYOFF_ROUNDS } from '../../world/cups.js'
import { formatName, gameName, playoffSlot, seriesLength, seriesOf } from '../../world/playoffs.js'
import { formatDay, formatShortDay } from '../format.js'
import ClubBadge from './ClubBadge.jsx'
import ClubLink from './ClubLink.jsx'

function Series({ series, career, onClub }) {
  const { clubs, clubId } = career
  const { ids, wins, games, winner, length } = series
  return (
    <li className={`rounded-xl bg-surface px-2 py-1.5 ${ids.includes(clubId) ? 'ring-1 ring-buoy' : ''}`}>
      {ids.map((id, i) => (
        <ClubLink key={id} club={clubs[id]} onClub={onClub} className={`flex h-7 w-full items-center gap-1.5 text-sm ${winner === id ? 'font-bold' : winner ? 'text-mist' : ''}`}>
          <ClubBadge club={clubs[id]} size={20} />
          <span className={`min-w-0 flex-1 truncate ${id === clubId ? 'text-buoy' : ''}`}>{clubs[id].short}</span>
          {length > 1 && <span className="num w-6 text-center text-lg font-black">{wins[i]}</span>}
        </ClubLink>
      ))}
      <ol className="mt-1 border-t border-line pt-1 text-xs text-mist">
        {games.map((f) => (
          <li key={f.id} className="flex items-center gap-1.5">
            <span className="num min-w-0 flex-1 truncate">
              {gameName(f)}, {formatShortDay(f.date)}
              {!f.neutral && ` אצל ${clubs[f.home].short}`}
            </span>
            {f.result && (
              // הסדר קבוע: הקבוצה העליונה בכרטיס מימין
              <span className="num flex shrink-0 gap-1 font-bold text-foam">
                <span>{f.home === ids[0] ? f.result.home : f.result.away}</span>:<span>{f.home === ids[0] ? f.result.away : f.result.home}</span>
                {f.result.shootout && <span className="font-normal text-mist">פנ׳</span>}
              </span>
            )}
          </li>
        ))}
      </ol>
    </li>
  )
}

// חצי הגמר מימין, הגמר משמאל. המספר הגדול: ניצחונות בסדרה.
export default function PlayoffBracket({ career, leagueId, onClub }) {
  return (
    <div className="grid min-h-full grid-cols-2 gap-3 pb-1">
      {PLAYOFF_ROUNDS.map((name, round) => {
        const list = (round === 0 ? [0, 1] : [0]).map((tie) => seriesOf(career.fixtures, leagueId, round, tie)).filter(Boolean)
        return (
          <section key={name} className="flex flex-col">
            <h2 className="mb-1.5 text-sm leading-tight font-bold">
              {name}
              <span className="num block text-xs font-normal text-mist">
                {formatName(seriesLength(leagueId, round))}, מ-{formatDay(dateOfStage(career.calendar, 'playoff', playoffSlot(leagueId, round, 0)))}
              </span>
            </h2>
            {list.length ? (
              <ul className="flex flex-1 flex-col justify-around gap-2">
                {list.map((s) => (
                  <Series key={s.tie} series={s} career={career} onClub={onClub} />
                ))}
              </ul>
            ) : (
              <p className="grid flex-1 place-items-center rounded-xl border border-dashed border-line p-3 text-center text-sm text-mist">
                {round === 0 ? 'ארבע הראשונות בסוף העונה הסדירה: 1 מול 4 ו-2 מול 3. יתרון הביתיות למדורגת גבוה יותר.' : 'המנצחות בחצי הגמר. הזוכה היא אלופת הליגה.'}
              </p>
            )}
          </section>
        )
      })}
    </div>
  )
}
