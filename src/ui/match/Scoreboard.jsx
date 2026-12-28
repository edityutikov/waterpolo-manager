import { ChartColumn } from 'lucide-react'
import ClubBadge from '../components/ClubBadge.jsx'
import { formatClock } from '../format.js'

const CAP = ['bg-[#f7fbfd]', 'bg-[#2a62dd] ring-1 ring-foam/50']

function Side({ team, index, attacking, mine, shots }) {
  const away = index === 1
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-2 ${away ? 'flex-row-reverse' : ''}`}>
      <ClubBadge club={team.club} size={32} />
      <div className="min-w-0">
        <p className={`flex items-center gap-1.5 ${away ? 'flex-row-reverse' : ''}`}>
          <span className={`truncate text-sm leading-tight font-bold ${mine ? 'text-buoy' : ''}`}>{team.club.short}</span>
          <span className={`size-2.5 shrink-0 rounded-full ${CAP[index]}`} aria-hidden="true" />
        </p>
        <p className={`flex h-4 items-center gap-1 text-xs leading-none ${away ? 'flex-row-reverse' : ''}`}>
          {shots ? (
            <span className="flex gap-1" aria-label={`פנדלים: ${shots.filter(Boolean).length} מתוך ${shots.length}`}>
              {shots.slice(-7).map((hit, i) => (
                <span key={i} className={`size-2.5 rounded-full ${hit ? 'bg-kelp' : 'bg-rope'}`} />
              ))}
            </span>
          ) : (
            attacking && <span className="text-mist">בהתקפה</span>
          )}
        </p>
      </div>
    </div>
  )
}

export default function Scoreboard({ snap, userTeam, statsOpen, onStats }) {
  const [home, away] = snap.teams
  const urgent = snap.shotClock <= 5
  return (
    <header className="flex h-11 shrink-0 items-center gap-3 bg-surface px-2">
      <Side team={home} index={0} attacking={snap.possession === 0} mine={userTeam === 0} shots={snap.shootout?.shots[0]} />
      <div className="flex shrink-0 items-center gap-2" aria-label={`תוצאה ${home.score} ${away.score}`}>
        <span className="num w-9 text-center text-3xl leading-none font-black">{home.score}</span>
        {snap.shootout ? (
          <div className="flex flex-col items-center">
            <span className="text-xs leading-tight text-mist">פנדלים</span>
            <span className="num flex gap-1.5 text-lg leading-tight font-bold text-buoy">
              <span>{snap.shootout.goals[0]}</span>:<span>{snap.shootout.goals[1]}</span>
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-lg bg-deep px-2 py-0.5">
            <div className="flex w-11 flex-col items-center">
              <span className="num text-xs leading-tight text-mist">רבע {snap.quarter}</span>
              <span className="num text-base leading-tight font-bold">{formatClock(snap.clock)}</span>
            </div>
            <span aria-label="שעון זריקה" className={`num w-8 rounded-md py-1 text-center text-base leading-none font-bold ${urgent ? 'bg-rope text-deep' : 'bg-raised text-buoy'}`}>
              {Math.ceil(snap.shotClock)}
            </span>
          </div>
        )}
        <span className="num w-9 text-center text-3xl leading-none font-black">{away.score}</span>
      </div>
      <Side team={away} index={1} attacking={snap.possession === 1} mine={userTeam === 1} shots={snap.shootout?.shots[1]} />
      <button type="button" aria-pressed={statsOpen} onClick={onStats} className={`-ms-1 flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold ${statsOpen ? 'bg-buoy text-deep' : 'bg-raised text-buoy'}`}>
        <ChartColumn size={16} aria-hidden="true" />
        סטטיסטיקה
      </button>
    </header>
  )
}
