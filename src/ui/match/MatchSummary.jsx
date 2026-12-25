import { matchRating } from '../../world/advanceDay.js'
import { Button, Card, Column, Columns } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import PlayerAvatar from '../components/PlayerAvatar.jsx'

export default function MatchSummary({ engine, faces, result, userTeam, onDone }) {
  const [home, away] = engine.teams
  const margin = (result.home - result.away) * (userTeam === 0 ? 1 : -1)
  const pens = result.shootout
  const outcome = margin || (pens ? (pens[0] - pens[1]) * (userTeam === 0 ? 1 : -1) : 0)
  const against = userTeam === 0 ? result.away : result.home
  const [hs, as] = result.teamStats
  const saves = engine.teams.map((t) => t.roster.reduce((s, p) => s + p.stats.saves, 0))
  const fouls = engine.teams.map((t) => t.roster.reduce((s, p) => s + p.fouls, 0))
  const players = engine.teams[userTeam].roster
    .filter((p) => result.players[p.id].played)
    .map((p) => ({ ...p, stat: result.players[p.id], rating: matchRating(result.players[p.id], p.position === 'GK', against, margin) }))
    .sort((a, b) => b.rating - a.rating)

  return (
    <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-2 pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom)] pl-[max(0.75rem,env(safe-area-inset-left))]">
      <header className="flex shrink-0 items-center gap-4">
        <div className="w-28">
          <h1 className={`text-2xl leading-tight font-black ${outcome > 0 ? 'text-buoy' : ''}`}>{outcome > 0 ? 'ניצחון!' : outcome === 0 ? 'תיקו' : 'הפסד'}</h1>
          {pens && (
            <p className="num flex gap-1.5 text-sm text-mist">
              בפנדלים <b className="text-foam">{pens[0]}</b>:<b className="text-foam">{pens[1]}</b>
            </p>
          )}
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-center gap-3">
          <span className="min-w-0 flex-1 truncate text-end font-bold">{home.club.short}</span>
          <ClubBadge club={home.club} size={44} />
          <p className="num flex items-center gap-2 text-4xl font-black">
            <span>{result.home}</span>
            <span className="text-2xl text-mist">:</span>
            <span>{result.away}</span>
          </p>
          <ClubBadge club={away.club} size={44} />
          <span className="min-w-0 flex-1 truncate font-bold">{away.club.short}</span>
        </div>
        <Button variant="primary" className="w-28" onClick={onDone}>
          המשך
        </Button>
      </header>
      <div className="lane-rope shrink-0" />
      <Columns className="grid-cols-[1fr_1.2fr]">
        <Column>
          <Card flush>
            <dl>
              {[
                ...result.quarters.map((q, i) => [`רבע ${i + 1}`, q[0], q[1]]),
                ['זריקות', hs.shots, as.shots],
                ['יתרון מספרי', `${hs.powerGoals} מ-${hs.powerPlays}`, `${as.powerGoals} מ-${as.powerPlays}`],
                ['הצלות', saves[0], saves[1]],
                ['חטיפות', hs.steals, as.steals],
                ['אישיות', fouls[0], fouls[1]],
              ].map(([label, a, b]) => (
                <div key={label} className="grid min-h-8 grid-cols-3 items-center border-t border-line px-3 text-center first:border-t-0">
                  <dd className="num font-bold">{a}</dd>
                  <dt className="text-sm text-mist">{label}</dt>
                  <dd className="num font-bold">{b}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </Column>
        <Column>
          <Card flush>
            <ul>
              {players.map((p) => (
                <li key={p.id} className="flex min-h-11 items-center gap-3 border-t border-line px-3 first:border-t-0">
                  <PlayerAvatar player={{ ...faces[p.id], number: p.number }} colors={engine.teams[userTeam].club.colors} size={36} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                  <span className="num shrink-0 text-sm text-mist">{p.position === 'GK' ? `${p.stat.saves} הצלות` : `${p.stat.goals} שע׳, ${p.stat.assists} ביש׳`}</span>
                  <span className={`num w-10 text-center font-black ${p.rating >= 7.5 ? 'text-kelp' : p.rating < 5.5 ? 'text-rope' : ''}`}>{p.rating.toFixed(1)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </Column>
      </Columns>
    </main>
  )
}
