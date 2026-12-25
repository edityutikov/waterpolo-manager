import { POSITION_LABELS } from '../../data/labels.js'
import ClubBadge from './ClubBadge.jsx'

// שורת שחקן ברשימה. action = כפתור נפרד בסוף השורה.
export default function PlayerRow({ player: p, club, detail, side, action, onClick }) {
  return (
    <li className="flex items-center border-t border-line first:border-t-0">
      <button type="button" onClick={onClick} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3 py-2 text-start active:bg-raised">
        {club && <ClubBadge club={club} size={26} />}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{p.name}</span>
          <span className="num block truncate text-sm text-mist">
            {POSITION_LABELS[p.position]}, גיל {p.age}
            {detail && `, ${detail}`}
          </span>
        </span>
        <span className="shrink-0 text-center">
          <span className="num block text-lg leading-tight font-black">{p.overall}</span>
          {side}
        </span>
      </button>
      {action}
    </li>
  )
}
