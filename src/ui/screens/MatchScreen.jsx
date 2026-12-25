import { ArrowLeftRight, Hand, Pause, Play, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createUserMatch } from '../../engine/createMatch.js'
import { useGame } from '../../state/useGame.js'
import { Button } from '../components/bits.jsx'
import Sheet from '../components/Sheet.jsx'
import CoachDrawer, { SetPlayPicker } from '../match/CoachDrawer.jsx'
import MatchSummary from '../match/MatchSummary.jsx'
import Scoreboard from '../match/Scoreboard.jsx'
import Ticker from '../match/Ticker.jsx'
import { useMatchLoop } from '../match/useMatchLoop.js'

const SPEEDS = [1, 2, 4]

export default function MatchScreen({ onExit }) {
  const { career, dispatch } = useGame()
  const [day] = useState(career.day)
  const [engine] = useState(() => createUserMatch(career))
  const [result, setResult] = useState(null)

  const finish = () => {
    const final = engine.result()
    setResult(final)
    // נשמר מיד בסיום, גם אם סוגרים את הדפדפן במסך הסיכום
    dispatch({ type: 'FINISH_DAY', day, result: final })
  }

  return result ? (
    <MatchSummary engine={engine} result={result} userTeam={engine.userTeam} onDone={onExit} />
  ) : (
    <LiveMatch engine={engine} onFinish={finish} onExit={onExit} />
  )
}

function LiveMatch({ engine, onFinish, onExit }) {
  const canvas = useRef(null)
  const finished = useRef(false)
  const [speed, setSpeed] = useState(1)
  const [paused, setPaused] = useState(false)
  const [drawer, setDrawer] = useState(null)
  const [leaving, setLeaving] = useState(false)
  const [snap, refresh] = useMatchLoop(engine, canvas, speed, paused || leaving)
  const { userTeam } = engine
  const team = snap.teams[userTeam]
  const [home, away] = snap.teams

  useEffect(() => {
    if (snap.phase !== 'finished' || finished.current) return
    finished.current = true
    onFinish()
  }, [snap.phase, onFinish])

  const resume = (setPlay) => {
    setDrawer(null)
    engine.resume(setPlay)
    refresh()
  }

  return (
    <>
      <Scoreboard snap={snap} userTeam={userTeam} />
      <div className="relative min-h-0 flex-1">
        <canvas ref={canvas} role="img" aria-label="בריכת המשחק במבט מלמעלה" className="absolute inset-0 size-full" />
        <button type="button" aria-label="יציאה מהמשחק" onClick={() => setLeaving(true)} className="absolute top-2 right-2 grid size-11 place-items-center rounded-full bg-deep/75">
          <X size={20} />
        </button>
        {paused && !snap.awaiting && <p className="pointer-events-none absolute inset-x-0 top-4 text-center text-lg font-bold drop-shadow">המשחק מושהה</p>}

        {snap.awaiting && !drawer && (
          <div className="absolute inset-0 grid place-items-center overflow-y-auto bg-deep/70 p-4">
            <section aria-live="polite" className="w-full max-w-sm rounded-2xl bg-surface p-4">
              {snap.awaiting === 'shootout' ? (
                <>
                  <h2 className="text-center text-xl font-black">תיקו, הולכים לפנדלים</h2>
                  <p className="mt-2 text-center text-mist">5 פנדלים לכל קבוצה, ואז אחד-אחד עד הכרעה. זורקים לפי יכולת הזריקה של מי שבמים.</p>
                  <Button variant="primary" className="mt-4 w-full" onClick={() => resume()}>
                    לפנדלים
                  </Button>
                  <Button className="mt-2 w-full" onClick={() => setDrawer('subs')}>
                    חילופים
                  </Button>
                </>
              ) : snap.awaiting === 'break' ? (
                <>
                  <h2 className="text-center text-xl font-black">{snap.quarter === 3 ? 'מחצית' : `סוף רבע ${snap.quarter - 1}`}</h2>
                  <p className="num mt-2 flex items-center justify-center gap-2 text-3xl font-black">
                    <span>{home.score}</span>
                    <span className="text-mist">:</span>
                    <span>{away.score}</span>
                  </p>
                  <p className="mt-1 text-center text-mist">
                    {home.club.short} נגד {away.club.short}
                  </p>
                  <Button variant="primary" className="mt-4 w-full" onClick={() => resume()}>
                    לרבע {snap.quarter}
                  </Button>
                  <Button className="mt-2 w-full" onClick={() => setDrawer('subs')}>
                    חילופים וטקטיקה
                  </Button>
                </>
              ) : (
                <>
                  <h2 className="mb-3 text-xl font-black">פסק זמן: מה התרגיל?</h2>
                  <SetPlayPicker onPick={resume} />
                  <div className="mt-3 flex gap-2">
                    <Button className="flex-1" onClick={() => setDrawer('subs')}>
                      חילופים
                    </Button>
                    <Button className="flex-1" onClick={() => resume(null)}>
                      בלי תרגיל
                    </Button>
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </div>
      <Ticker events={snap.events} />

      <div className="flex items-stretch gap-1 border-t border-line bg-surface px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
        <button type="button" aria-label={paused ? 'המשך' : 'השהיה'} onClick={() => setPaused(!paused)} className="grid size-12 place-items-center rounded-xl bg-raised text-buoy">
          {paused ? <Play size={22} /> : <Pause size={22} />}
        </button>
        <div role="group" aria-label="מהירות" className="flex rounded-xl bg-deep p-0.5" dir="ltr">
          {SPEEDS.map((s) => (
            <button key={s} type="button" aria-pressed={speed === s} onClick={() => setSpeed(s)} className={`num min-w-11 rounded-lg font-bold ${speed === s ? 'bg-raised text-buoy' : 'text-mist'}`}>
              x{s}
            </button>
          ))}
        </div>
        {[
          ['subs', 'חילופים', ArrowLeftRight],
          ['tactics', 'טקטיקה', SlidersHorizontal],
          ['timeout', 'פסק זמן', Hand],
        ].map(([id, name, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setDrawer(id)}
            className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold ${id === 'timeout' && team.timeoutPending ? 'bg-raised text-aqua' : 'text-foam active:bg-raised'}`}
          >
            <Icon size={20} aria-hidden="true" />
            {name}
          </button>
        ))}
      </div>

      {drawer && <CoachDrawer tab={drawer} onTab={setDrawer} onClose={() => setDrawer(null)} snap={snap} engine={engine} userTeam={userTeam} refresh={refresh} />}
      {leaving && (
        <Sheet title="יציאה מהמשחק" onClose={() => setLeaving(false)}>
          <p className="mb-4">המשחק הזה לא נשמר באמצע. אם תצא עכשיו, הוא יתחיל מההתחלה בפעם הבאה.</p>
          <div className="flex gap-2">
            <Button variant="primary" className="flex-1" onClick={() => setLeaving(false)}>
              חזרה למשחק
            </Button>
            <Button variant="danger" className="flex-1" onClick={onExit}>
              יציאה
            </Button>
          </div>
        </Sheet>
      )}
    </>
  )
}
