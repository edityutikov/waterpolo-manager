import { Star } from 'lucide-react'
import { useState } from 'react'
import { POSITION_LABELS } from '../../data/labels.js'
import { bestPlayer } from '../../world/rating.js'
import { Button } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import PlayerAvatar from '../components/PlayerAvatar.jsx'
import StatsPanel, { Rating } from './StatsPanel.jsx'

const lineOf = ({ position, stat }) =>
  position === 'GK' ? `${stat.saves} עצירות מתוך ${stat.saves + stat.conceded}` : [`${stat.goals} שערים`, stat.assists && `${stat.assists} בישולים`, stat.steals && `${stat.steals} חטיפות`].filter(Boolean).join(', ')

export default function MatchSummary({ engine, faces, result, userTeam, note, onDone }) {
  const [{ teams }] = useState(() => engine.snapshot())
  const [home, away] = teams
  const margin = (result.home - result.away) * (userTeam === 0 ? 1 : -1)
  const pens = result.shootout
  const outcome = margin || (pens ? (pens[0] - pens[1]) * (userTeam === 0 ? 1 : -1) : 0)
  const best = bestPlayer(teams)

  return (
    <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-2 pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))]">
      <header className="flex shrink-0 items-center gap-4">
        <div className="w-32">
          <h1 className={`text-2xl leading-tight font-black ${outcome > 0 ? 'text-buoy' : ''}`}>{outcome > 0 ? 'ניצחון!' : outcome === 0 ? 'תיקו' : 'הפסד'}</h1>
          {pens && (
            <p className="num flex gap-1.5 text-sm text-mist">
              בפנדלים <b className="text-foam">{pens[0]}</b>:<b className="text-foam">{pens[1]}</b>
            </p>
          )}
          {note && <p className="num text-xs leading-tight text-mist">{note}</p>}
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-center gap-3">
          <span className="min-w-0 flex-1 truncate text-end font-bold">{home.club.short}</span>
          <ClubBadge club={home.club} size={40} />
          <p className="num flex items-center gap-2 text-4xl leading-none font-black">
            <span>{result.home}</span>
            <span className="text-2xl text-mist">:</span>
            <span>{result.away}</span>
          </p>
          <ClubBadge club={away.club} size={40} />
          <span className="min-w-0 flex-1 truncate font-bold">{away.club.short}</span>
        </div>
        <Button variant="primary" className="w-32" onClick={onDone}>
          המשך
        </Button>
      </header>
      <div className="lane-rope shrink-0" />
      <div className="grid min-h-0 flex-1 grid-cols-[13rem_1fr] gap-3">
        {best && (
          <section aria-label="מצטיין המשחק" className="scroll-thin flex min-h-0 flex-col items-center overflow-y-auto rounded-2xl bg-surface p-3 text-center *:shrink-0 before:m-auto after:m-auto">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-buoy">
              <Star size={16} aria-hidden="true" className="fill-buoy" />
              מצטיין המשחק
            </h2>
            <span className="mt-1.5">
              <PlayerAvatar player={{ ...faces[best.player.id].player, number: best.player.number, injury: null }} portrait={faces[best.player.id].portrait} side={best.side === 0 ? 'home' : 'away'} size={68} />
            </span>
            <p className="mt-1 leading-tight font-black">{best.player.name}</p>
            <p className="text-xs text-mist">
              {POSITION_LABELS[best.player.position]}, {teams[best.side].club.short}
            </p>
            <p className="mt-1.5 text-lg">
              <Rating value={best.rating} />
            </p>
            <p className="num mt-1 text-sm">{lineOf(best.player)}</p>
          </section>
        )}
        <section aria-label="סטטיסטיקה" className="flex min-h-0 min-w-0 flex-col rounded-2xl bg-surface p-2">
          <StatsPanel teams={teams} userTeam={userTeam} />
        </section>
      </div>
    </main>
  )
}
