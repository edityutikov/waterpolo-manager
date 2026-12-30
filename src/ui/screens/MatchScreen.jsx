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
import CoachPanel, { PullButton, SetPlayPicker } from '../match/CoachPanel.jsx'
import { isAutoPenalty, saveAutoPenalty } from '../match/autoPenalty.js'
import MatchSummary from '../match/MatchSummary.jsx'
import PenaltyPicker from '../match/PenaltyPicker.jsx'
import PowerPlayBanner from '../match/PowerPlayBanner.jsx'
import Scoreboard from '../match/Scoreboard.jsx'
import ShootoutOrder from '../match/ShootoutOrder.jsx'
import StatsPanel from '../match/StatsPanel.jsx'
import { TalkBar } from '../match/TalkPanel.jsx'
import Ticker from '../match/Ticker.jsx'
import TipBar from '../match/TipBar.jsx'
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
  const [engine] = useState(() => Object.assign(createUserMatch(career, game), { autoPenalty: isAutoPenalty() }))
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
  const [autoPenalty, setAutoPenalty] = useState(engine.autoPenalty)
  const [stats, setStats] = useState(false) // חלונית הסטטיסטיקה פתוחה, והמשחק מחכה
  const [snap, refresh] = useMatchLoop(engine, canvas, speed, paused || leaving || hold || stats)
  const { userTeam } = engine

  useEffect(() => {
    if (snap.phase !== 'finished' || finished.current) return
    finished.current = true
    onFinish()
  }, [snap.phase, onFinish])

  const resume = (choice) => {
    engine.resume(choice)
    refresh()
  }
  const changeAuto = (on) => {
    engine.setAutoPenalty(on)
    saveAutoPenalty(on)
    setAutoPenalty(on)
  }
  const talk = (id, playerId) => {
    engine.talk(userTeam, id, playerId)
    refresh()
  }
  const pull = (on) => {
    engine.setPull(userTeam, on)
    refresh()
  }
  const applyTip = () => {
    const next = engine.applyTip()
    if (next) setTab(next)
    refresh()
  }
  const closeTip = () => {
    engine.dismissTip()
    refresh()
  }
  const side = userTeam === 0 ? 'home' : 'away'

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
            <div className={`absolute inset-0 grid place-items-center overflow-y-auto bg-deep/65 p-1.5 ${snap.order ? 'grid-rows-[minmax(0,1fr)]' : ''}`}>
              <section aria-live="polite" className={`w-full max-w-xl rounded-2xl border border-line bg-surface p-2.5 ${snap.order ? 'h-full max-h-96' : ''}`}>
                {snap.order ? (
                  <ShootoutOrder view={snap.order} faces={faces} side={side} onStart={resume} />
                ) : snap.penalty ? (
                  <PenaltyPicker
                    takers={snap.penalty.takers}
                    faces={faces}
                    side={side}
                    onPick={resume}
                    onAuto={() => {
                      changeAuto(true)
                      resume(null)
                    }}
                  />
                ) : (
                  <Break snap={snap} team={snap.teams[userTeam]} margin={snap.teams[userTeam].score - snap.teams[1 - userTeam].score} onTalk={talk} onPull={pull} onResume={resume} onTab={setTab} />
                )}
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
        <div className="relative shrink-0">
          <Ticker events={snap.events} note={note} />
          {snap.tip.current && <TipBar tip={snap.tip.current} onApply={applyTip} onClose={closeTip} />}
        </div>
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
        autoPenalty={autoPenalty}
        onAutoPenalty={changeAuto}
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

// פסק זמן או הפסקה בין רבעים: שיחה, תרגיל להתקפה הבאה, והמשך. הפאנל בצד נשאר פעיל לחילופים ולטקטיקה.
function Break({ snap, team, margin, onTalk, onPull, onResume, onTab }) {
  const [home, away] = snap.teams
  const timeout = snap.awaiting === 'timeout'
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-lg font-black">
          {timeout ? 'פסק זמן' : snap.quarter === 3 ? 'מחצית' : `סוף רבע ${snap.quarter - 1}`}
          {!timeout && (
            <span className="num ms-3 text-base">
              {home.club.short} <bdi className="text-xl">{`\u2067${home.score} : ${away.score}\u2069`}</bdi> {away.club.short}
            </span>
          )}
        </h2>
        {timeout && <PullButton pull={team.pull} onPull={onPull} />}
        <Button className="px-3 text-sm" onClick={() => onTab('subs')}>
          חילופים
        </Button>
        {timeout ? (
          <Button className="px-3 text-sm whitespace-nowrap" onClick={() => onResume(null)}>
            בלי תרגיל
          </Button>
        ) : (
          <Button variant="primary" className="px-4 text-sm whitespace-nowrap" onClick={() => onResume()}>
            לרבע {snap.quarter}
          </Button>
        )}
      </div>
      <TalkBar row team={team} margin={margin} onTalk={onTalk} />
      {timeout && (
        <section className="border-t border-line pt-1">
          <h3 className="mb-1 text-sm leading-tight font-bold">מה התרגיל? הבחירה ממשיכה את המשחק</h3>
          <SetPlayPicker onPick={onResume} />
        </section>
      )}
    </div>
  )
}
