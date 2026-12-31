import { useGame } from '../../state/useGame.js'
import { Card, Meter } from './bits.jsx'

const TROPHY_NAMES = [
  ['league', 'אליפויות'],
  ['cup', 'גביעים'],
  ['euro', 'ליגת האלופות'],
]

export default function ManagerCard() {
  const { career } = useGame()
  const m = career.manager
  if (!m) return null
  const reputation = Math.round(m.reputation)
  return (
    <Card aria-label="פרופיל המאמן">
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate font-black">
          <bdi>{m.name}</bdi>
        </h3>
        <span className="num shrink-0 text-sm text-mist">
          מוניטין <b className="text-foam">{reputation}</b> מתוך 100
        </span>
      </div>
      <Meter value={reputation} tone="bg-buoy" className="mt-1" />
      <p className="num mt-2 text-sm">
        עונות: <b>{m.seasonsManaged}</b>. משחקים: <b>{m.matches}</b>
      </p>
      <p className="num text-sm">
        ניצחונות <b className="text-kelp">{m.wins}</b>, תיקו <b>{m.draws}</b>, הפסדים <b className="text-rope">{m.losses}</b>
      </p>
      <p className="num text-xs text-mist">{TROPHY_NAMES.map(([key, name]) => `${name}: ${m.trophies[key]}`).join(', ')}</p>
    </Card>
  )
}
