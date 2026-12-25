import { useEffect, useRef } from 'react'
import { LEAGUES } from '../../data/leagues.js'
import { FlagStripe } from './bits.jsx'

export default function LeagueChips({ value, onChange }) {
  const active = useRef(null)
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [value])
  return (
    <div role="group" aria-label="בחירת ליגה" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1">
      {LEAGUES.map((l) => (
        <button
          key={l.id}
          ref={value === l.id ? active : null}
          type="button"
          aria-pressed={value === l.id}
          onClick={() => onChange(l.id)}
          className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 font-semibold ${value === l.id ? 'bg-buoy text-deep' : 'bg-surface text-foam'}`}
        >
          <FlagStripe colors={l.flag} />
          {l.country}
        </button>
      ))}
    </div>
  )
}
