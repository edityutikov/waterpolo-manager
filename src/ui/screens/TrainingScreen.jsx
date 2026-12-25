import { useState } from 'react'
import { TRAINING_FOCUSES } from '../../data/labels.js'
import { useGame } from '../../state/useGame.js'
import { squadOf } from '../../world/squads.js'
import { Card, Meter, SectionTitle } from '../components/bits.jsx'
import PlayerRow from '../components/PlayerRow.jsx'
import PlayerSheet from '../components/PlayerSheet.jsx'

export default function TrainingScreen() {
  const { career, dispatch } = useGame()
  const [details, setDetails] = useState(null)
  const { focus, powerplay, cohesion } = career.training
  const gain = (p) => p.overall - p.startOverall
  const squad = squadOf(career, career.clubId).sort((a, b) => gain(b) - gain(a) || a.age - b.age)

  return (
    <>
      <h1 className="text-2xl font-black">אימונים</h1>
      <p className="mt-1 mb-4 text-mist">בחר מיקוד לשבוע. ההתקדמות נרשמת בסוף כל סוף שבוע, וצעירים מתקדמים מהר יותר.</p>
      <div className="space-y-2">
        {TRAINING_FOCUSES.map((f) => {
          const on = focus === f.id
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={on}
              onClick={() => dispatch({ type: 'SET_FOCUS', focus: f.id })}
              className={`block min-h-14 w-full rounded-xl px-4 py-2 text-start ${on ? 'bg-buoy text-deep' : 'bg-surface'}`}
            >
              <span className="block font-bold">{f.name}</span>
              <span className={`block text-sm ${on ? 'text-deep' : 'text-mist'}`}>{f.hint}</span>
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
      {details && <PlayerSheet player={details} onClose={() => setDetails(null)} />}
    </>
  )
}
