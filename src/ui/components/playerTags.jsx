import { Bandage } from 'lucide-react'
import { HAND_LABELS } from '../../data/labels.js'
import { INJURIES, weeksText } from '../../world/injuries.js'

// יד חזקה. שמאלי מודגש, כי הוא נדיר ושווה יותר בצד ימין.
export function HandMark({ hand, className = '' }) {
  const label = `יד ${HAND_LABELS[hand]}`
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`shrink-0 rounded px-1 text-xs leading-4 font-bold ${hand === 'left' ? 'bg-buoy text-deep' : 'bg-deep text-mist'} ${className}`}
    >
      {hand === 'left' ? 'שמ׳' : 'ימ׳'}
    </span>
  )
}

export function InjuryTag({ injury }) {
  if (!injury) return null
  return (
    <span title={INJURIES[injury.type].name} className="inline-flex shrink-0 items-center gap-1 rounded bg-rope px-1.5 text-xs leading-5 font-bold whitespace-nowrap text-deep">
      <Bandage size={13} role="img" aria-label="פצוע" />
      {weeksText(injury.weeks)}
    </span>
  )
}
