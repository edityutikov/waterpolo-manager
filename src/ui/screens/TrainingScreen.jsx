import { useState } from 'react'
import { TRAINING_FOCUSES } from '../../data/labels.js'
import { useGame } from '../../state/useGame.js'
import { squadOf } from '../../world/squads.js'
import { Card, Column, Columns, Meter, Page, SectionTitle } from '../components/bits.jsx'
import PlayerRow from '../components/PlayerRow.jsx'
import PlayerCard from '../components/PlayerCard.jsx'
import Sheet from '../components/Sheet.jsx'

export default function TrainingScreen() {
  const { career, dispatch } = useGame()
  const [details, setDetails] = useState(null)
  const { focus, powerplay, cohesion } = career.training
  const gain = (p) => p.overall - p.startOverall
  const squad = squadOf(career, career.clubId).sort((a, b) => gain(b) - gain(a) || a.age - b.age)

  return (
    <Page title="אימונים" actions={<p className="truncate text-sm text-mist">ההתקדמות נרשמת בסוף כל שבוע, וצעירים מתקדמים מהר יותר</p>}>
      <Columns>
        <Column>
          <SectionTitle>המיקוד השבועי</SectionTitle>
          <div className="space-y-1.5">
            {TRAINING_FOCUSES.map((f) => {
              const on = focus === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => dispatch({ type: 'SET_FOCUS', focus: f.id })}
                  className={`block min-h-12 w-full rounded-xl px-3 py-1.5 text-start ${on ? 'bg-buoy text-deep' : 'bg-surface'}`}
                >
                  <span className="block leading-tight font-bold">{f.name}</span>
                  <span className={`block text-xs ${on ? 'text-deep' : 'text-mist'}`}>{f.hint}</span>
                </button>
              )
            })}
          </div>

          <SectionTitle>רמת התרגול</SectionTitle>
          <Card className="space-y-3">
            {[
              ['6 על 5', powerplay],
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
