import { ATTACK_TACTICS, DEFENSE_TACTICS, INTENSITIES } from '../../data/labels.js'

const GROUPS = [
  { key: 'attack', title: 'התקפה', options: ATTACK_TACTICS, cols: 'grid-cols-2' },
  { key: 'defense', title: 'הגנה', options: DEFENSE_TACTICS, cols: 'grid-cols-2' },
  { key: 'intensity', title: 'עצימות', options: INTENSITIES, cols: 'grid-cols-3' },
]

export default function TacticsPicker({ tactics, onChange }) {
  return (
    <div className="space-y-4">
      {GROUPS.map(({ key, title, options, cols }) => (
        <fieldset key={key}>
          <legend className="mb-2 font-bold">{title}</legend>
          <div className={`grid gap-2 ${cols}`}>
            {options.map((o) => {
              const on = tactics[key] === o.id
              return (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChange({ [key]: o.id })}
                  className={`flex min-h-16 flex-col justify-center rounded-xl px-3 py-2 text-start ${on ? 'bg-buoy text-deep' : 'bg-raised'}`}
                >
                  <span className="leading-tight font-bold">{o.name}</span>
                  <span className={`mt-0.5 text-xs leading-snug ${on ? 'text-deep' : 'text-mist'}`}>{o.hint}</span>
                </button>
              )
            })}
          </div>
        </fieldset>
      ))}
    </div>
  )
}
