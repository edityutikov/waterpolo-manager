import { useEffect, useRef, useState } from 'react'
import { portraitOf } from '../../art/portraits.js'
import { createUserMatch } from '../../engine/createMatch.js'
import { useGame } from '../../state/useGame.js'
import { COMP_NAMES, roundName } from '../../world/cups.js'
import { PREP_NAMES } from '../../data/prep.js'
import { gameName, seriesOfFixture, seriesStatus } from '../../world/playoffs.js'
import { prepNow, userFixture } from '../../world/squads.js'
import { Button } from '../components/bits.jsx'
import Sheet from '../components/Sheet.jsx'
import CoachPanel, { SetPlayPicker } from '../match/CoachPanel.jsx'
import MatchSummary from '../match/MatchSummary.jsx'
import PowerPlayBanner from '../match/PowerPlayBanner.jsx'
import Scoreboard from '../match/Scoreboard.jsx'
import StatsPanel from '../match/StatsPanel.jsx'
import Ticker from '../match/Ticker.jsx'
import { useMatchLoop } from '../match/useMatchLoop.js'

// כותרת משחק פלייאוף, עם מצב הסדרה: לפני המשחק, או אחריו כש-result ניתן
function playoffNote(career, fixture, result) {
  if (fixture?.comp !== 'playoff') return null
  const fixtures = result ? career.fixtures.map((f) => (f.id === fixture.id ? { ...f, result } : f)) : career.fixtures
  const status = seriesStatus(seriesOfFixture(fixtures, fixture), career.clubId)
  const round = roundName('playoff', fixture.round)
  return status ? `${round}, ${gameName(fixture)}: ${status}` : `${COMP_NAMES.playoff}, ${round}`
}

// השחקן והפורטרט של כל מי שבטופס, לפי המצב לפני המשחק. נשאר קבוע גם אחרי שהקריירה התקדמה.
function facesOf(career, engine) {
  const youth = Object.fromEntries(career.youth.u18.map((p) => [p.id, p]))
  const ids = engine.snapshot().teams.flatMap((t) => [...t.pool.map((x) => x.player.id), ...t.bench.map((p) => p.id)])
  return Object.fromEntries(
    ids.map((id) => {
      const player = career.players[id] ?? youth[id]
      return [id, { player, portrait: portraitOf(career, player) }]
    }),
  )
}

// hold: המכשיר במצב אנכי, המשחק מחכה. game: משחק של אירוע הכנה, ובלעדיו המשחק הרשמי של המועד.
export default function MatchScreen({ hold, game = null, onExit }) {
  const { career, dispatch } = useGame()
  const [start] = useState(career) // המצב לפני המשחק. אחרי הסיום הקריירה כבר במועד הבא.
  const [fixture] = useState(() => game ?? userFixture(career))
  const [engine] = useState(() => createUserMatch(career, game))
  const [faces] = useState(() => facesOf(start, engine))
  const [result, setResult] = useState(null)

  const finish = () => {
    const final = engine.result()
    setResult(final)
    // נשמר מיד בסיום, גם אם סוגרים את הדפדפן במסך הסיכום
    dispatch(game ? { type: 'PLAY_PREP_GAME', gameId: game.id, result: final } : { type: 'FINISH_DAY', date: start.date, result: final })
  }
  const prepNote = game && [PREP_NAMES[prepNow(start).type], game.name].filter(Boolean).join(', ')

  return result ? (
    <MatchSummary engine={engine} faces={faces} result={result} userTeam={engine.userTeam} note={prepNote ?? playoffNote(start, fixture, result)} onDone={onExit} />
  ) : (
    <LiveMatch engine={engine} faces={faces} hold={hold} note={prepNote ?? playoffNote(start, fixture)} onFinish={finish} onExit={onExit} />
  )
}

function LiveMatch({ engine, faces, hold, note, onFinish, onExit }) {
  const canvas = useRef(null)
  const finished = useRef(false)
  const [speed, setSpeed] = useState(1)
  const [paused, setPaused] = useState(false)
  const [tab, setTab] = useState('tactics')
  const [leaving, setLeaving] = useState(false)
  const [stats, setStats] = useState(false) // חלונית הסטטיסטיקה פתוחה, והמשחק מחכה
  const [snap, refresh] = useMatchLoop(engine, canvas, speed, paused || leaving || hold || stats)
  const { userTeam } = engine

  useEffect(() => {
    if (snap.phase !== 'finished' || finished.current) return
    finished.current = true
    onFinish()
  }, [snap.phase, onFinish])

  const resume = (setPlay) => {
    engine.resume(setPlay)
    refresh()
  }

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)]">
        <Scoreboard snap={snap} userTeam={userTeam} statsOpen={stats} onStats={() => setStats(!stats)} />
        <div className="relative min-h-0 flex-1">
          <canvas ref={canvas} role="img" aria-label="בריכת המשחק בזווית שידור" className="absolute inset-0 size-full" />
          <PowerPlayBanner teams={snap.teams} userTeam={userTeam} />
          {paused && !snap.awaiting && !stats && (
            <p className="pointer-events-none absolute inset-0 grid place-items-center">
              <span className="rounded-xl bg-deep/80 px-5 py-2 text-xl font-bold">המשחק מושהה</span>
            </p>
          )}
          {snap.awaiting && (
            <div className="absolute inset-0 grid place-items-center overflow-y-auto bg-deep/65 p-3">
              <section aria-live="polite" className="w-full max-w-lg rounded-2xl border border-line bg-surface p-4">
                <Break snap={snap} onResume={resume} onTab={setTab} />
              </section>
            </div>
          )}
          {stats && (
            <section aria-label="סטטיסטיקה חיה" className="absolute inset-0 bg-deep/80 p-1.5">
              <div className="flex h-full flex-col rounded-2xl border border-line bg-surface p-2">
                <StatsPanel teams={snap.teams} userTeam={userTeam} onClose={() => setStats(false)} />
              </div>
            </section>
          )}
        </div>
        <Ticker events={snap.events} note={note} />
      </div>

      <CoachPanel
        snap={snap}
        engine={engine}
        userTeam={userTeam}
        faces={faces}
        refresh={refresh}
        tab={tab}
        onTab={setTab}
        speed={speed}
        onSpeed={setSpeed}
        paused={paused}
        onPause={() => setPaused(!paused)}
        onLeave={() => setLeaving(true)}
      />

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
    </div>
  )
}

// עצירה שמחכה להחלטת המאמן. הפאנל בצד נשאר פעיל לחילופים ולטקטיקה.
function Break({ snap, onResume, onTab }) {
  const [home, away] = snap.teams
  if (snap.awaiting === 'timeout') {
    return (
      <>
        <h2 className="mb-3 text-lg font-black">פסק זמן: מה התרגיל?</h2>
        <SetPlayPicker onPick={onResume} />
        <div className="mt-3 flex gap-2">
          <Button className="flex-1" onClick={() => onTab('subs')}>
            חילופים
          </Button>
          <Button className="flex-1" onClick={() => onResume(null)}>
            בלי תרגיל
          </Button>
        </div>
      </>
    )
  }
  const shootout = snap.awaiting === 'shootout'
  return (
    <>
      <h2 className="text-center text-lg font-black">{shootout ? 'תיקו, הולכים לפנדלים' : snap.quarter === 3 ? 'מחצית' : `סוף רבע ${snap.quarter - 1}`}</h2>
      {shootout ? (
        <p className="mt-2 text-center text-mist">5 פנדלים לכל קבוצה, ואז אחד-אחד עד הכרעה. זורקים לפי יכולת הזריקה של מי שבמים.</p>
      ) : (
        <p className="num mt-1 flex items-center justify-center gap-3 font-bold">
          <span className="min-w-0 flex-1 truncate text-end">{home.club.short}</span>
          <span className="text-3xl font-black">{home.score}</span>
          <span className="text-mist">:</span>
          <span className="text-3xl font-black">{away.score}</span>
          <span className="min-w-0 flex-1 truncate">{away.club.short}</span>
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <Button variant="primary" className="flex-1" onClick={() => onResume()}>
          {shootout ? 'לפנדלים' : `לרבע ${snap.quarter}`}
        </Button>
        <Button className="flex-1" onClick={() => onTab('subs')}>
          חילופים
        </Button>
      </div>
    </>
  )
}
