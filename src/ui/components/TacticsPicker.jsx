import { ATTACK_TACTICS, DEFENSE_TACTICS, INTENSITIES } from '../../data/labels.js'

const GROUPS = [
  { key: 'attack', title: 'התקפה', options: ATTACK_TACTICS, cols: 'grid-cols-2' },
  { key: 'defense', title: 'הגנה', options: DEFENSE_TACTICS, cols: 'grid-cols-2' },
  { key: 'intensity', title: 'עצימות', options: INTENSITIES, cols: 'grid-cols-3' },
]

// compact: לפאנל הצר של המשחק החי. בלי הסברים, והכותרות בצד כדי שהכול ייכנס בלי גלילה.
export default function TacticsPicker({ tactics, onChange, compact = false }) {
  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-3'}>
      {GROUPS.map(({ key, title, options, cols }) => (
        <div key={key} role="group" aria-label={title} className={compact ? 'flex gap-1' : ''}>
          <h3 className={compact ? 'w-4 shrink-0 rotate-180 text-center text-xs leading-4 font-semibold text-mist [writing-mode:vertical-rl]' : 'mb-1.5 font-bold'}>{title}</h3>
          <div className={`grid flex-1 ${cols} ${compact ? 'gap-1' : 'gap-2'}`}>
            {options.map((o) => {
              const on = tactics[key] === o.id
              return (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={on}
                  title={compact ? o.hint : undefined}
                  onClick={() => onChange({ [key]: o.id })}
                  className={`${compact ? 'min-h-10 rounded-lg px-1 text-center text-xs' : 'flex min-h-14 flex-col justify-center rounded-xl px-3 py-1.5 text-start'} ${on ? 'bg-buoy text-deep' : 'bg-raised'}`}
                >
                  <span className="leading-tight font-bold">{o.name}</span>
                  {!compact && <span className={`mt-0.5 text-xs leading-snug ${on ? 'text-deep' : 'text-mist'}`}>{o.hint}</span>}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
