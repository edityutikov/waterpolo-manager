import { useMemo } from 'react'
import { SEASON_WEEKS, weekOf } from '../../world/calendar.js'
import { weekView } from '../../world/weekView.js'
import WeekCell from './WeekCell.jsx'

const SHOWN = 5

// השבועות הקרובים בראש מסך הבית. לחיצה פותחת את לוח העונה.
export default function WeekStrip({ career, onOpen }) {
  const weeks = useMemo(() => {
    const now = weekOf(career)
    return Array.from({ length: Math.min(SHOWN, SEASON_WEEKS - now) }, (_, i) => weekView(career, now + i))
  }, [career])
  if (!weeks.length) return null
  return (
    <button type="button" aria-label="השבועות הקרובים, ללוח העונה" onClick={onOpen} className="grid shrink-0 auto-cols-fr grid-flow-col gap-1.5 p-px text-start">
      {weeks.map((view) => (
        <WeekCell key={view.week} career={career} view={view} />
      ))}
    </button>
  )
}
