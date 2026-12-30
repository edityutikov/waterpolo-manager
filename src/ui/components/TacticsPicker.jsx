import { useEffect, useRef, useState } from 'react'
import { ATTACK_TACTICS, DEFENSE_TACTICS, INTENSITIES, MAN_DOWN, MAN_UP, SIDE_LABELS, SPOT_LABELS } from '../../data/labels.js'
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

const NUMBERS = [
  { key: 'manUp', title: 'אחד יותר (6 על 5)', options: MAN_UP },
  { key: 'manDown', title: 'אחד פחות (5 על 6)', options: MAN_DOWN },
]
const nameIn = (options, id) => options.find((o) => o.id === id).name

// המערכים ביתרון ובחיסרון מספרי. rival: הטקטיקה של היריבה, רק במשחק החי.
function ManUp({ tactics, rival, onChange, compact }) {
  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      {NUMBERS.map(({ key, title, options }) => (
        <div key={key} role="group" aria-label={title}>
          <p className={compact ? 'mb-0.5 text-xs text-mist' : 'mb-1 text-sm font-semibold'}>{title}</p>
          <div className={`grid grid-cols-2 ${compact ? 'gap-1' : 'gap-2'}`}>
            {options.map((o) => (
              <Option key={o.id} option={o} on={tactics[key] === o.id} compact={compact} onClick={() => onChange({ [key]: o.id })} />
            ))}
          </div>
        </div>
      ))}
      {rival && (
        <p className="text-xs text-mist">
          היריבה כרגע: <b className="text-foam">{nameIn(MAN_UP, rival.manUp)}</b> בהתקפה, <b className="text-foam">{nameIn(MAN_DOWN, rival.manDown)}</b> בהגנה
        </p>
      )}
    </div>
  )
}

// compact: לפאנל הצר של המשחק החי. קבוצה אחת בכל פעם, כדי שהכול ייכנס בלי גלילה.
export default function TacticsPicker({ tactics, rival = null, onChange, compact = false }) {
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
          options={[
            ...GROUPS.map(({ key, title }) => ({ id: key, name: title, note: countText(tactics[key]) })),
            { id: 'intensity', name: 'עצימות', note: nameIn(INTENSITIES, tactics.intensity) },
            { id: 'manUp', name: '6 על 5', note: tactics.manUp },
          ]}
        />
        {group && (
          <p className="truncate text-xs text-mist">
            פעיל: <b className="text-buoy">{tactics[shown].map((id) => nameIn(group.options, id)).join(' + ')}</b>
          </p>
        )}
        {group ? (
          <Choices group={group} tactics={tactics} onChange={onChange} compact />
        ) : shown === 'manUp' ? (
          <ManUp tactics={tactics} rival={rival} onChange={onChange} compact />
        ) : (
          <Intensity tactics={tactics} onChange={onChange} compact />
        )}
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
        <h3 className="mb-1.5 font-bold">יתרון וחיסרון מספרי</h3>
        <ManUp tactics={tactics} onChange={onChange} />
      </section>
      <section>
        <h3 className="mb-1.5 font-bold">עצימות</h3>
        <Intensity tactics={tactics} onChange={onChange} />
      </section>
    </div>
  )
}
