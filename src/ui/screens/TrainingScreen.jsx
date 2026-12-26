import { useState } from 'react'
import { TRAINING_FOCUSES } from '../../data/labels.js'
import { MAX_SESSIONS, MIN_SESSIONS, loadLevel, loadOf } from '../../data/training.js'
import { useGame } from '../../state/useGame.js'
import { squadOf } from '../../world/squads.js'
import { Card, Column, Columns, Meter, Page, SectionTitle } from '../components/bits.jsx'
import PlayerRow from '../components/PlayerRow.jsx'
import PlayerCard from '../components/PlayerCard.jsx'
import Sheet from '../components/Sheet.jsx'

const LOAD_TONE = { light: 'bg-kelp', normal: 'bg-aqua', intense: 'bg-buoy', extreme: 'bg-rope' }
const SESSIONS = Array.from({ length: MAX_SESSIONS - MIN_SESSIONS + 1 }, (_, i) => MIN_SESSIONS + i)

export default function TrainingScreen() {
  const { career, dispatch } = useGame()
  const [details, setDetails] = useState(null)
  const { focus, sessions, powerplay, mandown, cohesion } = career.training
  const level = loadLevel(sessions)
  const gain = (p) => p.overall - p.startOverall
  const squad = squadOf(career, career.clubId).sort((a, b) => gain(b) - gain(a) || a.age - b.age)

  return (
    <Page title="אימונים" actions={<p className="truncate text-sm text-mist">ההתקדמות נרשמת בסוף כל שבוע, וצעירים מתקדמים מהר יותר</p>}>
      <Columns>
        <Column>
          <SectionTitle>המיקוד השבועי</SectionTitle>
          <div className="grid grid-cols-2 gap-1.5">
            {TRAINING_FOCUSES.map((f) => {
              const on = focus === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => dispatch({ type: 'SET_FOCUS', focus: f.id })}
                  className={`min-h-12 rounded-xl px-2.5 py-1.5 text-start ${on ? 'bg-buoy text-deep' : 'bg-surface'}`}
                >
                  <span className="block leading-tight font-bold">{f.name}</span>
                  <span className={`mt-0.5 block text-xs leading-tight ${on ? 'text-deep' : 'text-mist'}`}>{f.hint}</span>
                </button>
              )
            })}
          </div>

          <SectionTitle>רמת התרגול</SectionTitle>
          <Card className="space-y-3">
            {[
              ['אחד יותר', powerplay],
              ['אחד פחות', mandown],
              ['טקטיקה', cohesion],
            ].map(([label, value]) => (
              <div key={label} className="grid grid-cols-[4.5rem_1fr_2rem] items-center gap-3">
                <span>{label}</span>
                <Meter value={value} />
                <span className="num text-end font-bold">{Math.round(value)}</span>
              </div>
            ))}
            <p className="text-sm text-mist">50 היא רמה רגילה. הרמה עולה בשבועות שבהם מתאמנים על הנושא ויורדת לאט כשלא.</p>
          </Card>
        </Column>
        <Column>
          <SectionTitle action={<span className={`rounded-md px-2 text-sm font-bold text-deep ${LOAD_TONE[level.id]}`}>עומס {level.name}</span>}>אימונים בשבוע</SectionTitle>
          <Card>
            <div role="group" aria-label="כמות אימונים בשבוע" className="flex gap-1">
              {SESSIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={sessions === n}
                  aria-label={`${n} אימונים, עומס ${loadLevel(n).name}`}
                  onClick={() => dispatch({ type: 'SET_SESSIONS', sessions: n })}
                  className={`num min-h-11 min-w-0 flex-1 rounded-lg text-base font-bold ${sessions === n ? `text-deep ${LOAD_TONE[level.id]}` : 'bg-raised'}`}
                >
                  {n}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm">{level.hint}.</p>
            <p className="num mt-1 text-xs text-mist">
              התאוששות: כ-{loadOf(sessions).recovery} נקודות כושר בשבוע. קצב התקדמות: {Math.round(loadOf(sessions).progress * 100)}%.
            </p>
          </Card>

          <SectionTitle>התקדמות העונה</SectionTitle>
          <Card flush>
            <ul>
              {squad.map((p) => (
                <PlayerRow
                  key={p.id}
                  player={p}
                  detail={`פוטנציאל ${p.potential}`}
                  onClick={() => setDetails(p)}
                  side={
                    <bdi dir="ltr" className={`num block text-sm font-bold ${gain(p) > 0 ? 'text-kelp' : gain(p) < 0 ? 'text-rope' : 'text-mist'}`}>
                      {gain(p) > 0 ? `+${gain(p)}` : gain(p)}
                    </bdi>
                  }
                />
              ))}
            </ul>
          </Card>
        </Column>
      </Columns>
      {details && (
        <Sheet title="כרטיס שחקן" onClose={() => setDetails(null)}>
          <PlayerCard player={details} />
        </Sheet>
      )}
    </Page>
  )
}
