import { AWARD_NAMES } from '../../data/awards.js'
import { useGame } from '../../state/useGame.js'
import { isolate } from '../format.js'
import PlayerAvatar from './PlayerAvatar.jsx'

// זוכי הפרסים של עונה אחת, כמו שנשמרו ביום הבחירה. שחקן מהמועדון שלי מודגש.
export default function AwardList({ awards, className = '' }) {
  const { career } = useGame()
  return (
    <ul className={`grid gap-1.5 ${className}`}>
      {awards.map((a) => {
        const mine = a.clubId === career.clubId
        return (
          <li key={a.type} className={`flex min-w-0 items-center gap-2 rounded-xl bg-raised px-2 py-1 ${mine ? 'ring-1 ring-buoy' : ''}`}>
            <PlayerAvatar player={a} portrait={{ name: a.face, flip: Boolean(a.mirrored) }} size={40} />
            <div className="min-w-0 flex-1 leading-tight">
              <h3 className="truncate text-xs font-bold text-buoy">{AWARD_NAMES[a.type]}</h3>
              <p className="truncate text-sm font-bold">{a.name}</p>
              <p className="num truncate text-xs text-mist">
                {isolate(career.clubs[a.clubId].short)}, {a.note}
              </p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
