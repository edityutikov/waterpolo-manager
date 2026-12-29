import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { useState } from 'react'
import { POSITION_LABELS } from '../../data/labels.js'
import { positionFit } from '../../data/positions.js'
import { Condition, ConditionKey } from '../components/bits.jsx'
import PlayerAvatar from '../components/PlayerAvatar.jsx'
import { liveRating } from '../../world/rating.js'
import FoulDots from './FoulDots.jsx'
import { Rating } from './StatsPanel.jsx'

// הדירוג הכללי הוא מספר לבן ליד התפקיד, וציון המשחק הוא התגית הצבעונית
function SubRow({ player: p, margin, face, side, note, selected, out, dimmed, disabled, onClick, children }) {
  return (
    <li className={`flex items-center rounded-lg ${selected ? 'bg-raised ring-2 ring-buoy' : 'bg-raised/60'} ${disabled ? 'opacity-45' : dimmed ? 'opacity-65' : ''}`}>
      <button type="button" disabled={disabled} aria-pressed={selected} onClick={onClick} className="flex min-h-11 min-w-0 flex-1 items-center gap-1 px-1 text-start">
        <PlayerAvatar player={{ ...face.player, number: p.number }} portrait={face.portrait} side={side} selected={selected} out={out} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.8125rem] leading-tight font-bold">{p.name}</span>
          <span className="block truncate text-xs leading-tight text-mist">
            <b className="num me-1 text-foam">{p.overall}</b>
            {note}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-center gap-1">
          <Rating value={liveRating(p, margin)} className="min-w-8 text-xs leading-4" />
          <FoulDots fouls={p.fouls} />
        </span>
        <Condition player={p} className="w-13 shrink-0 gap-y-0.5" />
      </button>
      {children}
    </li>
  )
}

const Title = ({ children, count }) => (
  <h4 className="mt-2 mb-1 text-sm font-bold text-aqua">
    {children} <span className="num">({count})</span>
  </h4>
)

const canReplace = (x, p) => !p.out && positionFit(p.position, x.slot) > 0

// כל 15 הרשומים. חילוף בשתי לחיצות, בכל סדר: מי שבמים ואז מחליף, או מחליף ואז מי שבמים.
export default function SubsPanel({ team, margin, side, faces, onSub, onCancel, stopped }) {
  const [picked, setPicked] = useState(null)
  const [mode, setMode] = useState('fly')
  const incomingOf = (x) => team.bench.find((p) => p.id === (x.subIn ?? team.pendingSubs.find((s) => s.outId === x.player.id)?.inId))
  const water = team.pool.find((x) => x.player.id === picked)
  const spare = team.bench.find((p) => p.id === picked && !p.out)

  const swap = (outId, inId) => {
    onSub(outId, inId, mode)
    setPicked(null)
  }
  const toggle = (id) => setPicked(id === picked ? null : id)

  return (
    <>
      <div className="flex min-h-9 items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-sm font-bold">{water ? 'מי נכנס?' : spare ? 'במקום מי?' : 'בחר שחקן'}</h3>
        {!stopped && (
          <button
            type="button"
            aria-pressed={mode === 'stoppage'}
            onClick={() => setMode(mode === 'fly' ? 'stoppage' : 'fly')}
            className={`min-h-9 shrink-0 rounded-lg px-2 text-xs font-semibold ${mode === 'stoppage' ? 'bg-buoy text-deep' : 'bg-deep text-mist'}`}
          >
            {mode === 'stoppage' ? 'בעצירה הבאה' : 'מיד, תוך כדי משחק'}
          </button>
        )}
      </div>
      <Title count={team.pool.length}>במים</Title>
      <ul className="space-y-1">
        {team.pool.map((x) => {
          const p = x.player
          const incoming = incomingOf(x)
          return (
            <SubRow
              key={x.slot}
              player={p}
              margin={margin}
              face={faces[p.id]}
              side={side}
              selected={picked === p.id}
              out={p.out || x.state === 'excluded'}
              dimmed={spare && !canReplace(x, spare)}
              onClick={() => (spare && canReplace(x, spare) ? swap(p.id, spare.id) : toggle(p.id))}
              note={
                incoming ? (
                  <span className="text-aqua">
                    <ArrowLeft size={12} aria-hidden="true" className="inline" /> נכנס {incoming.name}
                  </span>
                ) : x.state === 'excluded' ? (
                  <span className="text-rope">
                    {POSITION_LABELS[x.slot]}, {p.out ? 'סיים את המשחק' : 'מורחק'}
                  </span>
                ) : (
                  <>
                    {POSITION_LABELS[x.slot]}
                    {p.doubt && <span className="text-doubt">, בספק</span>}
                  </>
                )
              }
            >
              {incoming && !p.out && (
                <button type="button" aria-label="ביטול החילוף" onClick={() => onCancel(p.id)} className="grid size-11 place-items-center text-mist">
                  <X size={18} />
                </button>
              )}
            </SubRow>
          )
        })}
      </ul>
      <Title count={team.bench.length}>בספסל</Title>
      <ul className="space-y-1">
        {team.bench.map((p) => {
          const outgoing = team.pool.find((x) => incomingOf(x) === p)
          return (
            <SubRow
              key={p.id}
              player={p}
              margin={margin}
              face={faces[p.id]}
              side={side}
              selected={picked === p.id}
              out={p.out}
              disabled={p.out}
              dimmed={water && !canReplace(water, p)}
              onClick={() => (water && canReplace(water, p) ? swap(water.player.id, p.id) : toggle(p.id))}
              note={
                p.out ? (
                  <span className="text-rope">{p.hurt ? 'נפצע' : 'סיים לשחק'}</span>
                ) : outgoing ? (
                  <span className="text-aqua">
                    <ArrowRight size={12} aria-hidden="true" className="inline" /> במקום {outgoing.player.name}
                  </span>
                ) : (
                  <>
                    {POSITION_LABELS[p.position]}
                    {p.doubt && <span className="text-doubt">, בספק</span>}
                  </>
                )
              }
            />
          )
        })}
      </ul>
      <p className="mt-2 text-xs text-mist">התגית הצבעונית = ציון המשחק, אחרי 2 דקות במים. המספר ליד התפקיד = דירוג כללי.</p>
      <ConditionKey className="mt-1 block pb-2" />
    </>
  )
}
