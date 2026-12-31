import { useState } from 'react'
import { BUILD_WEEKS, FACILITY_EFFECTS, MAX_FACILITY, TRACKS } from '../../../data/facilities.js'
import { useGame } from '../../../state/useGame.js'
import { requestBlock, requestPreview } from '../../../world/boardDeals.js'
import { facilityLevel, upgradeBlock, upgradePlan, upkeepOf } from '../../../world/facilities.js'
import { boardRuns } from '../../../world/manager.js'
import { Button, Card, Column, Columns, Meter } from '../../components/bits.jsx'
import { formatDay, formatMoney } from '../../format.js'

const percent = (v) => `${Math.round(v * 1000) / 10}%`
const points = (v) => (v > 0 ? `+${v}` : `${v}`)
const EFFECTS = {
  training: [
    ['progress', 'קצב אימון', percent],
    ['recovery', 'התאוששות הרעננות', percent],
  ],
  academy: [
    ['intake', 'פוטנציאל הדור החדש (נקודות)', points],
    ['progress', 'קצב התפתחות בנוער', percent],
  ],
}

export default function FacilitiesView() {
  return (
    <Columns>
      {TRACKS.map((track) => (
        <Column key={track.id}>
          <Track track={track} />
        </Column>
      ))}
    </Columns>
  )
}

function Track({ track }) {
  const { career, dispatch } = useGame()
  const [confirm, setConfirm] = useState(false)
  const level = facilityLevel(career, track.id)
  const weeksLeft = career.facilities?.[track.id]?.weeksLeft ?? 0
  const plan = upgradePlan(career, track.id)
  const idle = plan !== null && weeksLeft === 0
  const manager = boardRuns(career) // הבקשה הולכת להנהלה, ולה יש סירובים משלה
  const blocked = idle ? (manager ? requestBlock(career, track.id) : upgradeBlock(career, track.id)) : null
  const preview = manager && idle ? requestPreview(career, track.id) : null
  const shrinks = preview && preview.transferAfter !== null && preview.transferAfter < career.finance.transferBudget
  const answer = manager ? career.board.requests[track.id] : null
  const total = BUILD_WEEKS[level + 1]

  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-black">{track.name}</h2>
        <span className="flex gap-1" role="img" aria-label={`רמה ${level} מתוך ${MAX_FACILITY}`}>
          {Array.from({ length: MAX_FACILITY }, (_, i) => (
            <span key={i} className={`size-2.5 rounded-full ${i < level ? 'bg-buoy' : 'bg-deep'}`} />
          ))}
        </span>
      </div>
      <p className="text-xs text-mist">{track.hint}</p>

      <dl className="mt-2 space-y-1 text-sm">
        {EFFECTS[track.id].map(([key, label, format]) => (
          <div key={key} className="flex justify-between gap-2">
            <dt>{label}</dt>
            <dd className="num shrink-0 font-bold">
              <bdi dir="ltr">{format(FACILITY_EFFECTS[track.id][key][level])}</bdi>
              {plan && (
                <span className="text-kelp">
                  {' ← '}
                  <bdi dir="ltr">{format(FACILITY_EFFECTS[track.id][key][plan.to])}</bdi>
                </span>
              )}
            </dd>
          </div>
        ))}
        <div className="flex justify-between gap-2">
          <dt>אחזקה לשבוע</dt>
          <dd className="num shrink-0 font-bold">
            {formatMoney(upkeepOf(career, track.id))}
            {plan && <span className="text-buoy"> ← {formatMoney(plan.upkeep)}</span>}
          </dd>
        </div>
      </dl>

      {!plan && <p className="mt-2 text-sm text-kelp">זו הרמה המרבית.</p>}
      {plan && weeksLeft > 0 && (
        <div className="mt-2">
          <p className="num mb-1 text-sm">
            בבנייה לרמה {plan.to}: {weeksLeft === 1 ? 'נשאר שבוע אחד' : `נשארו ${weeksLeft} שבועות`}
          </p>
          <Meter value={(100 * (total - weeksLeft)) / total} />
        </div>
      )}
      {idle && (
        <p className="num mt-2 text-sm text-mist">
          רמה {plan.to}: {formatMoney(plan.cost)} מהקופה הכללית, לא מתקציב ההעברות. בנייה של {plan.weeks} שבועות.
        </p>
      )}
      {preview && (
        <p className={`num text-sm ${Math.round(career.board.trust) < preview.need ? 'text-rope' : 'text-mist'}`}>
          אמון נדרש {preview.need}, האמון עכשיו {Math.round(career.board.trust)}
        </p>
      )}

      {idle &&
        (confirm && !blocked ? (
          <div className="mt-2">
            <p className="num text-sm">
              {manager ? `לבקש מההנהלה לשלם ${formatMoney(plan.cost)} מהקופה הכללית?` : `לשלם ${formatMoney(plan.cost)} מהקופה הכללית?`}
            </p>
            {shrinks && <p className="num text-sm text-doubt">תקציב ההעברות יקטן ל-{formatMoney(preview.transferAfter)}.</p>}
            <div className="mt-1.5 flex gap-2">
              <Button
                variant="primary"
                className="flex-1 text-sm"
                onClick={() => {
                  setConfirm(false)
                  dispatch(manager ? { type: 'BOARD_REQUEST', request: track.id } : { type: 'UPGRADE_FACILITY', track: track.id })
                }}
              >
                אישור
              </Button>
              <Button className="flex-1 text-sm" onClick={() => setConfirm(false)}>
                ביטול
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="primary" className="mt-2 w-full text-sm" aria-label={`${manager ? 'בקשה מההנהלה, ' : ''}שדרוג ${track.name} לרמה ${plan.to}`} disabled={blocked !== null} onClick={() => setConfirm(true)}>
            {manager ? 'בקש מההנהלה' : `שדרוג לרמה ${plan.to}`}
          </Button>
        ))}
      {blocked && <p className="num mt-1.5 text-sm text-rope">{blocked}.</p>}
      {answer && (
        <p role="status" className={`num mt-1.5 text-xs ${answer.ok ? 'text-kelp' : 'text-mist'}`}>
          תשובה אחרונה ({formatDay(answer.date)}): {answer.text}
        </p>
      )}
    </Card>
  )
}
