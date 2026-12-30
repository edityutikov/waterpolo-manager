import { useGame } from '../../state/useGame.js'
import { captainCandidates, captainOf } from '../../world/captain.js'
import { squadOf } from '../../world/squads.js'
import PlayerAvatar from './PlayerAvatar.jsx'
import Sheet from './Sheet.jsx'

// בחירת קפטן מכל הסגל, מהמתאים ביותר. onPicked: מה עושים אחרי הבחירה (ברירת מחדל: סגירה).
export default function CaptainPicker({ intro, onPicked, onClose }) {
  const { career, dispatch } = useGame()
  const current = captainOf(career)
  const list = captainCandidates(squadOf(career, career.clubId))
  return (
    <Sheet title="בחירת קפטן" onClose={onClose}>
      <p className="mb-2 text-sm text-mist">{intro ?? 'הקפטן מחזק את השיחות שלך ומרגיע את הקבוצה כשהוא במים. הבחירה ננעלת אחרי המשחק הרשמי הראשון.'}</p>
      <ul className="space-y-1">
        {list.map((p, i) => (
          <li key={p.id}>
            <button
              type="button"
              aria-pressed={p.id === current}
              onClick={() => {
                dispatch({ type: 'SET_CAPTAIN', playerId: p.id })
                ;(onPicked ?? onClose)()
              }}
              className={`flex min-h-12 w-full items-center gap-2 rounded-xl px-2 text-start ${p.id === current ? 'bg-raised ring-2 ring-buoy' : 'bg-raised/60'}`}
            >
              <PlayerAvatar player={p} size={38} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm leading-tight font-bold">{p.name}</span>
                <span className="num block truncate text-xs text-mist">
                  גיל {p.age}, דירוג {p.overall}
                  {i === 0 && <span className="text-buoy">, המומלץ</span>}
                </span>
              </span>
              {[['מנהיגות', p.leadership], ['ניסיון', p.experience]].map(([label, value]) => (
                <span key={label} className="w-13 shrink-0 text-center">
                  <b className="num block leading-tight">{Math.round(value)}</b>
                  <span className="block text-xs leading-tight text-mist">{label}</span>
                </span>
              ))}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
