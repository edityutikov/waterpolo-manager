import PlayerAvatar from '../components/PlayerAvatar.jsx'
import { Button } from '../components/bits.jsx'

const ltr = (text) => `\u2066${text}\u2069`

// מצב מנטלי מ-10- עד 10
export const Mental = ({ value }) => {
  const v = Math.round(value)
  return <span className={v > 1 ? 'text-kelp' : v < -1 ? 'text-rope' : ''}>{ltr(v > 0 ? `+${v}` : v)}</span>
}

// פנדל שלי במשחק: מי זורק. הרשימה מסודרת מהזורק הטוב ביותר, והראשון הוא המומלץ.
export default function PenaltyPicker({ takers, faces, side, onPick, onAuto }) {
  return (
    <>
      <div className="mb-2 flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-lg font-black">פנדל! מי זורק?</h2>
        <Button className="px-3 text-sm whitespace-nowrap" onClick={onAuto}>
          תמיד אוטומטי
        </Button>
        <Button variant="primary" className="px-3 text-sm whitespace-nowrap" onClick={() => onPick(null)}>
          המומלץ
        </Button>
      </div>
      <ul className="grid grid-cols-2 gap-1.5">
        {takers.map((p, i) => (
          <li key={p.id}>
            <button type="button" onClick={() => onPick(p.id)} className={`flex min-h-12 w-full items-center gap-2 rounded-xl bg-raised px-2 py-1 text-start active:bg-line ${i === 0 ? 'ring-2 ring-buoy' : ''}`}>
              <PlayerAvatar player={{ ...faces[p.id].player, number: p.number }} portrait={faces[p.id].portrait} side={side} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm leading-tight font-bold">{p.name}</span>
                <span className="num block truncate text-xs leading-tight text-mist">
                  היום {ltr(`${p.stat.goals}/${p.stat.shots}`)}, רעננות {Math.round(p.stamina)}, מנטלי <Mental value={p.mental} />
                </span>
              </span>
              <b title="יכולת בפנדלים" className="num text-lg text-buoy">
                {p.shot}
              </b>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
