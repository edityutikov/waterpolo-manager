import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { TRAINING_FOCUSES } from '../../data/labels.js'
import { MAX_SESSIONS, MIN_SESSIONS, loadLevel, loadOf, unitsFor, unitsUsed } from '../../data/training.js'
import { useGame } from '../../state/useGame.js'
import { squadOf } from '../../world/squads.js'
import { conditionOf } from '../../world/training.js'
import { Card, Column, Columns, Meter, Page, SectionTitle } from '../components/bits.jsx'
import PlayerRow from '../components/PlayerRow.jsx'
import PlayerCard from '../components/PlayerCard.jsx'
import Sheet from '../components/Sheet.jsx'

const UnitButton = ({ label, ...props }) => (
  <button type="button" aria-label={label} className="grid size-11 shrink-0 place-items-center rounded-lg bg-deep text-aqua disabled:text-mist disabled:opacity-40" {...props} />
)

const DRILL_NAMES = [
  ['attack', 'התקפה'],
  ['defense', 'הגנה'],
  ['powerplay', 'אחד יותר'],
  ['mandown', 'אחד פחות'],
  ['center', 'משחק סנטר (2 מ׳)'],
  ['zonal', 'אזורית'],
  ['cohesion', 'טקטיקה'],
]

const LOAD_TONE = { light: 'bg-kelp', normal: 'bg-aqua', intense: 'bg-buoy', extreme: 'bg-rope' }
const SESSIONS = Array.from({ length: MAX_SESSIONS - MIN_SESSIONS + 1 }, (_, i) => MIN_SESSIONS + i)

export default function TrainingScreen() {
  const { career, dispatch } = useGame()
  const [details, setDetails] = useState(null)
  const { units, sessions } = career.training
  const total = unitsFor(sessions)
  const left = total - unitsUsed(units)
  const { recovery, floor } = conditionOf(career)
  const level = loadLevel(sessions)
  const gain = (p) => p.overall - p.startOverall
  const squad = squadOf(career, career.clubId).sort((a, b) => gain(b) - gain(a) || a.age - b.age)

  return (
    <Page title="אימונים" actions={<p className="truncate text-sm text-mist">ההתקדמות נרשמת בסוף כל שבוע, וצעירים מתקדמים מהר יותר</p>}>
      <Columns>
        <Column>
          <div className="sticky top-0 z-10 -mx-0.5 mb-1.5 flex min-h-10 items-center justify-between gap-2 rounded-xl bg-deep px-2.5">
            <h2 className="font-bold">יחידות אימון</h2>
            <p aria-live="polite" className="num text-sm">
              שובצו <b>{`\u2066${total - left}/${total}\u2069`}</b>
              {left > 0 ? <span className="ms-2 rounded-md bg-buoy px-1.5 font-bold text-deep">{left === 1 ? 'נשארה יחידה אחת' : `נשארו ${left}`}</span> : <span className="ms-2 text-kelp">הכול שובץ</span>}
            </p>
          </div>
          <ul className="space-y-1">
            {TRAINING_FOCUSES.map((f) => {
              const change = (by) => dispatch({ type: 'CHANGE_UNITS', focus: f.id, by })
              return (
                <li key={f.id} className={`flex items-center gap-1 rounded-xl py-0.5 ps-2.5 pe-1 ${units[f.id] ? 'bg-raised' : 'bg-surface'}`}>
                  <span className="min-w-0 flex-1 py-0.5">
                    <span className="block leading-tight font-bold">{f.name}</span>
                    <span className="mt-0.5 block text-xs leading-tight text-mist">{f.hint}</span>
                  </span>
                  <UnitButton label={`הורדת יחידה מ${f.name}`} disabled={units[f.id] === 0} onClick={() => change(-1)}>
                    <Minus size={18} />
                  </UnitButton>
                  <span aria-label={`${units[f.id]} יחידות`} className={`num w-6 text-center text-lg font-black ${units[f.id] ? 'text-buoy' : 'text-mist'}`}>
                    {units[f.id]}
                  </span>
                  <UnitButton label={`הוספת יחידה ל${f.name}`} disabled={left === 0} onClick={() => change(1)}>
                    <Plus size={18} />
                  </UnitButton>
                </li>
              )
            })}
          </ul>

          <SectionTitle>רמת התרגול</SectionTitle>
          <Card>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              {DRILL_NAMES.map(([key, label]) => (
                <div key={key}>
                  <div className="flex items-baseline justify-between gap-2 text-sm leading-tight">
                    <dt className="truncate">{label}</dt>
                    <dd className="num font-bold">{Math.round(career.training[key])}</dd>
                  </div>
                  <Meter value={career.training[key]} className="mt-1 !h-1.5" />
                </div>
              ))}
            </dl>
            <p className="mt-2 text-xs text-mist">50 היא רמה רגילה. יחידה אחת בשבוע מביאה לכ-60, שתיים לכ-80 וארבע לכ-90. בלי אימון הרמה יורדת לאט, ולא מתחת ל-50.</p>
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
            <p className="mt-2 text-sm">{level.hint}. כל אימון הוא 2 יחידות, והן מחלקות ביניהן את השיפור של השבוע.</p>
            <p className="num mt-1 text-xs text-mist">
              קצב התקדמות: {Math.round(loadOf(sessions).progress * 100)}%. התאוששות: כ-{Math.round(recovery)} נקודות רעננות בשבוע. כושר משחק מאימונים בלבד: עד {Math.round(floor)}%.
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
