import { formatClock } from '../format.js'

const CAP = ['bg-[#f7fbfd]', 'bg-[#1c4fc4] ring-1 ring-foam/50']

function Side({ team, index, attacking, mine, shots }) {
  return (
    <div className={`min-w-0 flex-1 ${index === 1 ? 'text-end' : ''}`}>
      <p className={`flex items-center gap-1.5 ${index === 1 ? 'flex-row-reverse' : ''}`}>
        <span className={`size-3 shrink-0 rounded-full ${CAP[index]}`} aria-hidden="true" />
        <span className={`truncate text-sm font-bold ${mine ? 'text-buoy' : ''}`}>{team.club.short}</span>
      </p>
      <p className={`flex h-5 items-center gap-1 text-xs ${index === 1 ? 'flex-row-reverse' : ''}`}>
        {shots ? (
          <span className="flex gap-1" aria-label={`פנדלים: ${shots.filter(Boolean).length} מתוך ${shots.length}`}>
            {shots.slice(-7).map((hit, i) => (
              <span key={i} className={`size-2.5 rounded-full ${hit ? 'bg-kelp' : 'bg-rope'}`} />
            ))}
          </span>
        ) : team.exclusions.length > 0
          ? team.exclusions.map((x) => (
              <span key={x.number} className="num rounded bg-rope px-1 font-bold text-deep">
                {x.number} בחוץ {Math.ceil(x.timer)}
              </span>
            ))
          : attacking && <span className="text-mist">בהתקפה</span>}
      </p>
    </div>
  )
}

export default function Scoreboard({ snap, userTeam }) {
  const [home, away] = snap.teams
  const urgent = snap.shotClock <= 5
  return (
    <header className="flex items-center gap-2 bg-surface px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
      <Side team={home} index={0} attacking={snap.possession === 0} mine={userTeam === 0} shots={snap.shootout?.shots[0]} />
      <div className="flex items-center gap-2" aria-label={`תוצאה ${home.score} ${away.score}`}>
        <span className="num w-9 text-center text-3xl font-black">{home.score}</span>
        <div className="flex flex-col items-center">
          {snap.shootout ? (
            <>
              <span className="text-xs text-mist">פנדלים</span>
              <span className="num flex gap-1.5 text-xl leading-tight font-bold text-buoy">
                <span>{snap.shootout.goals[0]}</span>:<span>{snap.shootout.goals[1]}</span>
              </span>
            </>
          ) : (
          <>
          <span className="num text-xs text-mist">רבע {snap.quarter}</span>
          <span className="num text-lg leading-tight font-bold">{formatClock(snap.clock)}</span>
          <span
            aria-label="שעון זריקה"
            className={`num mt-0.5 min-w-9 rounded-md px-1.5 text-center text-sm font-bold ${urgent ? 'bg-rope text-deep' : 'bg-deep text-buoy'}`}
          >
            {Math.ceil(snap.shotClock)}
          </span>
          </>
          )}
        </div>
        <span className="num w-9 text-center text-3xl font-black">{away.score}</span>
      </div>
      <Side team={away} index={1} attacking={snap.possession === 1} mine={userTeam === 1} shots={snap.shootout?.shots[1]} />
    </header>
  )
}
