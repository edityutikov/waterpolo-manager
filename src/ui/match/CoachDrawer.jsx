import { SET_PLAYS } from '../../data/labels.js'
import { Button, Segmented } from '../components/bits.jsx'
import Sheet from '../components/Sheet.jsx'
import TacticsPicker from '../components/TacticsPicker.jsx'
import SubsPanel from './SubsPanel.jsx'

const TABS = [
  { id: 'subs', name: 'חילופים' },
  { id: 'tactics', name: 'טקטיקה' },
  { id: 'timeout', name: 'פסק זמן' },
]

export default function CoachDrawer({ tab, onTab, onClose, snap, engine, userTeam, refresh }) {
  const team = snap.teams[userTeam]
  const act = (fn) => {
    fn()
    refresh()
  }
  const stopped = Boolean(snap.awaiting) || Boolean(snap.shootout) || ['goal', 'break', 'timeout'].includes(snap.phase)
  return (
    <Sheet title="ניהול הקבוצה" onClose={onClose} clear>
      <Segmented label="אזור ניהול" options={TABS} value={tab} onChange={onTab} />
      <div className="mt-4">
        {tab === 'subs' && (
          <SubsPanel
            team={team}
            stopped={stopped}
            onSub={(out, inn, mode) => act(() => engine.requestSub(userTeam, out, inn, mode))}
            onCancel={(out) => act(() => engine.cancelSub(userTeam, out))}
          />
        )}
        {tab === 'tactics' && <TacticsPicker tactics={team.tactics} onChange={(patch) => act(() => engine.setTactics(userTeam, patch))} />}
        {tab === 'timeout' && (
          <div className="space-y-3">
            <p>
              נותרו <b className="num text-buoy">{team.timeouts}</b> פסקי זמן. פסק זמן ניתן רק כשהכדור אצלך, מחזיר מעט כושר ומורל, ומאפשר לבחור תרגיל.
            </p>
            {team.timeoutPending ? (
              <>
                <p className="text-aqua" role="status">הבקשה ממתינה. פסק הזמן יתחיל כשהכדור יהיה אצלך.</p>
                <Button className="w-full" onClick={() => act(() => engine.cancelTimeout(userTeam))}>
                  ביטול הבקשה
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                className="w-full"
                disabled={team.timeouts === 0 || stopped}
                onClick={() => {
                  act(() => engine.requestTimeout(userTeam))
                  onClose()
                }}
              >
                {team.timeouts === 0 ? 'אין יותר פסקי זמן' : 'לקחת פסק זמן'}
              </Button>
            )}
          </div>
        )}
      </div>
    </Sheet>
  )
}

export function SetPlayPicker({ onPick }) {
  return (
    <div className="space-y-2">
      {SET_PLAYS.map((o) => (
        <button key={o.id} type="button" onClick={() => onPick(o.id)} className="block min-h-14 w-full rounded-xl bg-raised px-4 py-2 text-start active:bg-line">
          <span className="block font-bold">{o.name}</span>
          <span className="block text-sm text-mist">{o.hint}</span>
        </button>
      ))}
    </div>
  )
}
