import { ArrowDown, ArrowUp, Bandage, Minus, Star } from 'lucide-react'
import { HAND_LABELS } from '../../data/labels.js'
import { useGame } from '../../state/useGame.js'
import { INJURIES, returnText } from '../../world/injuries.js'
import { isDoubtful } from '../../world/squads.js'
import { seasonGain, starsAccuracy, starsOf, trendOf } from '../../world/youth.js'

// יד חזקה כטקסט. רק שמאלי מקבל צבע, כי הוא נדיר ושווה יותר בצד ימין.
export const HandText = ({ hand }) => <span className={hand === 'left' ? 'text-buoy' : ''}>יד {HAND_LABELS[hand]}</span>

// פצוע: אדום עם צפי החזרה. בספק: כתום, ואפשר לשבץ.
export function InjuryTag({ player }) {
  const { career } = useGame()
  if (!player.injury) return null
  const doubt = isDoubtful(player)
  return (
    <span
      title={INJURIES[player.injury.type].name}
      className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 text-xs leading-5 font-bold whitespace-nowrap text-deep ${doubt ? 'bg-doubt' : 'bg-rope'}`}
    >
      <Bandage size={13} role="img" aria-label="פצוע" />
      {doubt ? 'בספק' : returnText(career, player)}
    </span>
  )
}

// פוטנציאל של שחקן נוער, 1-5 כוכבים ביחס לרמת המועדון
export function Stars({ player, size = 13 }) {
  const { career } = useGame()
  const stars = starsOf(career, player)
  return (
    <span role="img" aria-label={`פוטנציאל ${stars} מתוך 5 כוכבים, דיוק ההערכה ${starsAccuracy(career)}`} className="inline-flex shrink-0 align-middle">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} className={n <= stars ? 'fill-buoy text-buoy' : 'text-line'} />
      ))}
    </span>
  )
}

const TREND = {
  up: [ArrowUp, 'text-kelp', 'בעלייה'],
  flat: [Minus, 'text-mist', 'יציב'],
  down: [ArrowDown, 'text-rope', 'בירידה'],
}

// חץ: 4 המחזורים האחרונים. מספר: השינוי מתחילת העונה.
export function Trend({ player }) {
  const [Icon, tone, label] = TREND[trendOf(player)]
  const gain = seasonGain(player)
  return (
    <span dir="ltr" className="num inline-flex items-center gap-0.5 text-sm font-bold">
      <Icon size={14} role="img" aria-label={`מגמה: ${label}`} className={tone} />
      <span className={gain > 0 ? 'text-kelp' : gain < 0 ? 'text-rope' : 'text-mist'}>{gain > 0 ? `+${gain}` : gain}</span>
    </span>
  )
}
