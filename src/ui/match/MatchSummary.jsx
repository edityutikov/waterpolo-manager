import { matchRating } from '../../world/advanceDay.js'
import { Button, Card } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'

export default function MatchSummary({ engine, result, userTeam, onDone }) {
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
    <>
      <main className="min-h-0 flex-1 overflow-y-auto px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-6">
        <h1 className="text-center text-2xl font-black">{outcome > 0 ? 'ניצחון!' : outcome === 0 ? 'תיקו' : 'הפסד'}</h1>
        {pens && (
          <p className="num mt-1 flex justify-center gap-1.5 text-mist">
            בפנדלים <b className="text-foam">{pens[0]}</b>:<b className="text-foam">{pens[1]}</b>
          </p>
        )}
        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
          <div className="flex min-w-0 flex-col items-center gap-1">
            <ClubBadge club={home.club} size={52} />
            <span className="font-bold">{home.club.short}</span>
          </div>
          <p className="num flex items-center gap-2 text-5xl font-black">
            <span>{result.home}</span>
            <span className="text-2xl text-mist">:</span>
            <span>{result.away}</span>
          </p>
          <div className="flex min-w-0 flex-col items-center gap-1">
            <ClubBadge club={away.club} size={52} />
            <span className="font-bold">{away.club.short}</span>
          </div>
        </div>
        <div className="lane-rope my-5" />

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
              <div key={label} className="grid min-h-10 grid-cols-3 items-center border-t border-line px-3 text-center first:border-t-0">
                <dd className="num font-bold">{a}</dd>
                <dt className="text-sm text-mist">{label}</dt>
                <dd className="num font-bold">{b}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <h2 className="mt-6 mb-2 text-lg font-bold">השחקנים שלך</h2>
        <Card flush>
          <ul>
            {players.map((p) => (
              <li key={p.id} className="flex min-h-12 items-center gap-3 border-t border-line px-3 first:border-t-0">
                <span className="num w-6 text-center text-mist">{p.number}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                <span className="num shrink-0 text-sm text-mist">
                  {p.position === 'GK' ? `${p.stat.saves} הצלות` : `${p.stat.goals} שע׳, ${p.stat.assists} ביש׳`}
                </span>
                <span className={`num w-10 text-center font-black ${p.rating >= 7.5 ? 'text-kelp' : p.rating < 5.5 ? 'text-rope' : ''}`}>{p.rating.toFixed(1)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </main>
      <footer className="border-t border-line bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button variant="primary" className="w-full" onClick={onDone}>
          המשך
        </Button>
      </footer>
    </>
  )
}
