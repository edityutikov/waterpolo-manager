import { Hand, Pause, Play, X } from 'lucide-react'
import { SET_PLAYS } from '../../data/labels.js'
import { Segmented } from '../components/bits.jsx'
import MuteButton from '../components/MuteButton.jsx'
import TacticsPicker from '../components/TacticsPicker.jsx'
import SubsPanel from './SubsPanel.jsx'
import TalkPanel from './TalkPanel.jsx'

const TABS = [
  { id: 'tactics', name: 'טקטיקה' },
  { id: 'subs', name: 'חילופים' },
  { id: 'talk', name: 'שיחה' },
]
const SPEEDS = [1, 2, 4]

// שליפת השוער, או החזרה שלו. מופיע רק כשמותר לשלוף, או כשהוא כבר בחוץ.
export function PullButton({ pull, onPull, className = '' }) {
  if (!pull.can && !pull.on) return null
  return (
    <button type="button" aria-pressed={pull.on} onClick={() => onPull(!pull.on)} className={`min-h-11 shrink-0 rounded-xl px-3 text-sm leading-tight font-bold text-deep ${pull.on ? 'bg-aqua' : 'bg-rope'} ${className}`}>
      {pull.on ? 'החזר שוער' : 'הוצא שוער (7 על 6)'}
    </button>
  )
}

const Toggle = ({ label, on, text, onClick }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className="mt-1.5 flex min-h-10 w-full items-center justify-between gap-2 rounded-lg bg-deep px-2 text-xs font-semibold">
    <span className="text-mist">{label}</span>
    <span className={on ? 'text-buoy' : ''}>{text}</span>
  </button>
)

// פאנל קבוע לצד הבריכה. פסק הזמן ושליטת המשחק גלויים תמיד, ורק האמצע מתחלף.
export default function CoachPanel({ snap, engine, userTeam, faces, refresh, tab, onTab, speed, onSpeed, paused, onPause, onLeave, autoPenalty, onAutoPenalty }) {
  const team = snap.teams[userTeam]
  const act = (fn) => {
    fn()
    refresh()
  }
  const margin = team.score - snap.teams[1 - userTeam].score
  const stopped = Boolean(snap.awaiting && snap.awaiting !== 'penalty') || Boolean(snap.shootout) || ['goal', 'break', 'timeout'].includes(snap.phase)
  const noTimeout = !team.timeoutPending && (team.timeouts === 0 || stopped)

  return (
    <aside
      aria-label="ניהול הקבוצה"
      className="flex w-[30%] max-w-96 min-w-60 shrink-0 flex-col gap-1.5 border-s border-line bg-surface pt-[max(0.375rem,env(safe-area-inset-top))] pr-2 pb-[max(0.375rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))]"
    >
      <Segmented label="אזור ניהול" options={TABS} value={tab} onChange={onTab} compact />
      <div key={tab} className="scroll-thin -mx-1 min-h-0 flex-1 overflow-y-auto px-1 py-0.5">
        {tab === 'tactics' ? (
          <>
            <PullButton pull={team.pull} onPull={(on) => act(() => engine.setPull(userTeam, on))} className="mb-1.5 w-full" />
            <TacticsPicker compact tactics={team.tactics} rival={snap.teams[1 - userTeam].tactics} onChange={(patch) => act(() => engine.setTactics(userTeam, patch))} />
            <Toggle label="הזורק בפנדל" on={autoPenalty} text={autoPenalty ? 'תמיד אוטומטי' : 'אני בוחר'} onClick={() => onAutoPenalty(!autoPenalty)} />
            {snap.tip.level > 0 && <Toggle label="המלצות העוזר" on={!snap.tip.muted} text={snap.tip.muted ? 'מושתקות' : 'פעילות'} onClick={() => act(() => engine.muteTips(!snap.tip.muted))} />}
          </>
        ) : tab === 'talk' ? (
          <TalkPanel team={team} closed={Boolean(snap.shootout)} margin={margin} onTalk={(id, playerId) => act(() => engine.talk(userTeam, id, playerId))} />
        ) : (
          <SubsPanel
            team={team}
            margin={margin}
            side={userTeam === 0 ? 'home' : 'away'}
            faces={faces}
            stopped={stopped}
            onSub={(out, inn, mode) => act(() => engine.requestSub(userTeam, out, inn, mode))}
            onCancel={(out) => act(() => engine.cancelSub(userTeam, out))}
          />
        )}
      </div>
      <button
        type="button"
        disabled={noTimeout}
        aria-pressed={team.timeoutPending}
        onClick={() => act(() => (team.timeoutPending ? engine.cancelTimeout(userTeam) : engine.requestTimeout(userTeam)))}
        className={`flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-2 text-sm leading-tight font-bold disabled:opacity-45 ${team.timeoutPending ? 'bg-aqua text-deep' : 'bg-buoy text-deep'}`}
      >
        <Hand size={18} aria-hidden="true" className="shrink-0" />
        {team.timeoutPending ? 'ממתין לכדור אצלך (לביטול)' : team.timeouts === 0 ? 'אין יותר פסקי זמן' : `פסק זמן (נשארו ${team.timeouts})`}
      </button>
      <div className="flex shrink-0 items-center justify-between gap-1">
        <button type="button" aria-label={paused ? 'המשך' : 'השהיה'} onClick={onPause} className="grid h-11 flex-1 place-items-center rounded-xl bg-raised text-buoy">
          {paused ? <Play size={20} /> : <Pause size={20} />}
        </button>
        <div role="group" aria-label="מהירות" className="flex rounded-xl bg-deep p-0.5" dir="ltr">
          {SPEEDS.map((s) => (
            <button key={s} type="button" aria-pressed={speed === s} onClick={() => onSpeed(s)} className={`num h-10 w-9 rounded-lg text-sm font-bold ${speed === s ? 'bg-raised text-buoy' : 'text-mist'}`}>
              x{s}
            </button>
          ))}
        </div>
        <MuteButton className="grid h-11 w-9 place-items-center rounded-xl" />
        <button type="button" aria-label="יציאה מהמשחק" onClick={onLeave} className="grid h-11 w-9 place-items-center rounded-xl text-mist">
          <X size={20} />
        </button>
      </div>
    </aside>
  )
}

export function SetPlayPicker({ onPick }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {SET_PLAYS.map((o) => (
        <button key={o.id} type="button" onClick={() => onPick(o.id)} className="min-h-14 rounded-xl bg-raised px-2.5 py-1.5 text-start active:bg-line">
          <span className="block leading-tight font-bold">{o.name}</span>
          <span className="mt-0.5 block text-xs leading-snug text-mist">{o.hint}</span>
        </button>
      ))}
    </div>
  )
}
