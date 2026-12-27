import { useEffect, useRef, useState } from 'react'
import { ATTACK_TACTICS, DEFENSE_TACTICS, INTENSITIES, SIDE_LABELS, SPOT_LABELS } from '../../data/labels.js'
import { MAX_TACTICS, TACTIC_SIDES, TACTIC_SPOTS, tacticsClash, toggleTactic } from '../../data/tactics.js'
import { Segmented } from './bits.jsx'

const GROUPS = [
  { key: 'attack', title: 'התקפה', options: ATTACK_TACTICS },
  { key: 'defense', title: 'הגנה', options: DEFENSE_TACTICS },
]
const countText = (list) => `\u2066${list.length}/${MAX_TACTICS}\u2069`

// הסבר קצר מתחת לבחירה: האם יש מקום לעוד אחת, ומה עושה לחיצה על מעומעמת
const helpText = (list) => (list.length === MAX_TACTICS ? 'שתי טקטיקות, כל אחת ב-75% מהעוצמה' : 'אפשר להוסיף עוד אחת. מעומעמת סותרת, ולחיצה עליה מחליפה')

function Option({ option: o, on, faded, compact, onClick }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      title={compact ? o.hint : undefined}
      onClick={onClick}
      className={`${compact ? 'min-h-10 rounded-lg px-1 text-center text-xs' : 'flex min-h-14 flex-col justify-center rounded-xl px-3 py-1.5 text-start'} ${on ? 'bg-buoy text-deep' : 'bg-raised'} ${faded ? 'opacity-50' : ''}`}
    >
      <span className="leading-tight font-bold">{o.name}</span>
      {!compact && <span className={`mt-0.5 text-xs leading-snug ${on ? 'text-deep' : 'text-mist'}`}>{o.hint}</span>}
    </button>
  )
}

// הצד או העמדה של היריב, רק כשהטקטיקה שצריכה אותם פעילה
function Target({ title, ids, labels, value, onPick, compact }) {
  // בפאנל הנמוך הבורר נפתח מתחת לקיפול, ולכן גוללים אליו כשהוא מופיע
  const ref = useRef(null)
  useEffect(() => {
    if (compact) ref.current.scrollIntoView({ block: 'nearest' })
  }, [compact])
  return (
    <div ref={ref} role="group" aria-label={title} className={`rounded-xl bg-deep ${compact ? 'p-1' : 'p-2'}`}>
      <p className="mb-1 text-center text-xs text-mist">{title}</p>
      {/* לפי סדר העמדות משמאל לימין מנקודת המבט של התוקף */}
      <div dir="ltr" className="flex gap-1">
        {ids.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            onClick={() => onPick(id)}
            className={`min-h-10 min-w-0 flex-1 rounded-lg px-0.5 text-xs leading-tight font-semibold ${value === id ? 'bg-aqua text-deep' : 'bg-raised'}`}
          >
            {labels[id]}
          </button>
        ))}
      </div>
    </div>
  )
}

function Choices({ group: { key, title, options }, tactics, onChange, compact }) {
  const list = tactics[key]
  return (
    <div role="group" aria-label={title} className={compact ? 'space-y-1' : 'space-y-2'}>
      <div className={`grid grid-cols-2 ${compact ? 'gap-1' : 'gap-2'}`}>
        {options.map((o) => {
          const on = list.includes(o.id)
          return (
            <Option
              key={o.id}
              option={o}
              on={on}
              faded={!on && list.some((id) => tacticsClash(id, o.id))}
              compact={compact}
              onClick={() => onChange({ [key]: toggleTactic(list, o.id) })}
            />
          )
        })}
      </div>
      {list.includes('side') && (
        <Target compact={compact} title="צד היריב לעזוב" ids={[...TACTIC_SIDES].reverse()} labels={SIDE_LABELS} value={tactics.side} onPick={(side) => onChange({ side })} />
      )}
      {list.includes('spot') && <Target compact={compact} title="עמדת היריב לעזוב" ids={TACTIC_SPOTS} labels={SPOT_LABELS} value={tactics.spot} onPick={(spot) => onChange({ spot })} />}
    </div>
  )
}

const Intensity = ({ tactics, onChange, compact }) => (
  <div role="group" aria-label="עצימות" className={`grid ${compact ? 'gap-1' : 'grid-cols-3 gap-2'}`}>
    {INTENSITIES.map((o) => (
      <Option key={o.id} option={o} on={tactics.intensity === o.id} compact={false} onClick={() => onChange({ intensity: o.id })} />
    ))}
  </div>
)

// compact: לפאנל הצר של המשחק החי. קבוצה אחת בכל פעם, כדי שהכול ייכנס בלי גלילה.
export default function TacticsPicker({ tactics, onChange, compact = false }) {
  const [shown, setShown] = useState('defense')
  if (compact) {
    const group = GROUPS.find((g) => g.key === shown)
    return (
      <div className="space-y-1.5">
        <Segmented
          compact
          label="סוג טקטיקה"
          value={shown}
          onChange={setShown}
          options={[...GROUPS.map(({ key, title }) => ({ id: key, name: `${title} ${countText(tactics[key])}` })), { id: 'intensity', name: 'עצימות' }]}
        />
        {group ? <Choices group={group} tactics={tactics} onChange={onChange} compact /> : <Intensity tactics={tactics} onChange={onChange} compact />}
      </div>
    )
  }
  return (
    <div className="space-y-3">
      {GROUPS.map((group) => (
        <section key={group.key}>
          <h3 className="mb-1.5 flex items-center gap-2 font-bold">
            {group.title}
            <span className={`num rounded-md px-1.5 text-sm ${tactics[group.key].length === MAX_TACTICS ? 'bg-buoy text-deep' : 'bg-raised'}`}>{countText(tactics[group.key])}</span>
            <span className="min-w-0 text-xs leading-tight font-normal text-mist">{helpText(tactics[group.key])}</span>
          </h3>
          <Choices group={group} tactics={tactics} onChange={onChange} />
        </section>
      ))}
      <section>
        <h3 className="mb-1.5 font-bold">עצימות</h3>
        <Intensity tactics={tactics} onChange={onChange} />
      </section>
    </div>
  )
}
