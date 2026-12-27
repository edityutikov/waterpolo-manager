import { Bandage } from 'lucide-react'
import { HAND_LABELS } from '../../data/labels.js'
import { INJURIES, weeksText } from '../../world/injuries.js'

// יד חזקה כטקסט. רק שמאלי מקבל צבע, כי הוא נדיר ושווה יותר בצד ימין.
export const HandText = ({ hand }) => <span className={hand === 'left' ? 'text-buoy' : ''}>יד {HAND_LABELS[hand]}</span>

export function InjuryTag({ injury }) {
  if (!injury) return null
  return (
    <span title={INJURIES[injury.type].name} className="inline-flex shrink-0 items-center gap-1 rounded bg-rope px-1.5 text-xs leading-5 font-bold whitespace-nowrap text-deep">
      <Bandage size={13} role="img" aria-label="פצוע" />
      {weeksText(injury.weeks)}
    </span>
  )
}
