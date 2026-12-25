import { LEAGUES } from '../../data/leagues.js'
import { FlagStripe } from './bits.jsx'

export default function LeagueChips({ value, onChange, cols = 'grid-cols-2' }) {
  return (
    <div role="group" aria-label="בחירת ליגה" className={`grid gap-1.5 ${cols}`}>
      {LEAGUES.map((l) => (
        <button
          key={l.id}
          type="button"
          aria-pressed={value === l.id}
          onClick={() => onChange(l.id)}
          className={`flex min-h-11 min-w-0 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold ${value === l.id ? 'bg-buoy text-deep' : 'bg-surface text-foam'}`}
        >
          <FlagStripe colors={l.flag} />
          <span className="truncate">{l.country}</span>
        </button>
      ))}
    </div>
  )
}
