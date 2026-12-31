import { POSITION_LABELS } from '../../data/labels.js'
import ClubBadge from './ClubBadge.jsx'
import PlayerAvatar from './PlayerAvatar.jsx'
import Flag from './Flag.jsx'
import { HandText, InjuryTag } from './playerTags.jsx'
import { ContractTag, ForeignTag, LoanTag, MoveTag } from './transferBits.jsx'

// שורת שחקן ברשימה. action = כפתור נפרד בסוף השורה. club = הצגת סמל המועדון. note = פירוט בשורה נפרדת, כשאין לו מקום ליד הגיל והיד.
// badge = תג ליד הפרטים. extra = שורת תגים נוספת, שנשברת כשצריך.
export default function PlayerRow({ player: p, club, detail, note, badge, extra, side, action, selected, onClick }) {
  return (
    <li className={`flex items-center border-t border-line first:border-t-0 ${selected ? 'bg-raised' : ''}`}>
      <button type="button" aria-pressed={selected} onClick={onClick} className="flex min-h-13 min-w-0 flex-1 items-center gap-2.5 px-2.5 py-1 text-start active:bg-raised">
        <span className="-my-0.5">
          <PlayerAvatar player={p} selected={selected} size={48} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <Flag nation={p.nationality} />
            <span className="truncate leading-tight font-bold">{p.name}</span>
            <ForeignTag player={p} />
            <InjuryTag player={p} />
            <LoanTag player={p} />
            <MoveTag playerId={p.id} />
          </span>
          <span className="flex min-w-0 items-center gap-1.5">
            <ContractTag player={p} quiet />
            {badge}
            <span className="num block truncate text-xs text-mist">
              {POSITION_LABELS[p.position]}, גיל {p.age}, <HandText hand={p.hand} />
              {detail && `, ${detail}`}
            </span>
          </span>
          {note && <span className="num block truncate text-xs text-mist">{note}</span>}
          {extra && <span className="flex flex-wrap items-center gap-1 text-xs">{extra}</span>}
        </span>
        {club && <ClubBadge club={club} size={24} />}
        <span className="shrink-0 text-center">
          <span className="num block text-lg leading-tight font-black">{p.overall}</span>
          {side}
        </span>
      </button>
      {action}
    </li>
  )
}
