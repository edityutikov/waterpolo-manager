import { ArrowLeft, X } from 'lucide-react'
import { useState } from 'react'
import { POSITION_LABELS } from '../../data/labels.js'
import { positionFit } from '../../data/positions.js'
import { Condition, ConditionKey } from '../components/bits.jsx'
import PlayerAvatar from '../components/PlayerAvatar.jsx'

function SubRow({ player: p, face, side, note, selected, disabled, onClick, children }) {
  return (
    <li className={`flex items-center rounded-lg ${selected ? 'bg-raised ring-2 ring-buoy' : 'bg-raised/60'} ${disabled ? 'opacity-45' : ''}`}>
      <button type="button" disabled={disabled} aria-pressed={selected} onClick={onClick} className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 px-1.5 text-start">
        <PlayerAvatar player={{ ...face, number: p.number }} side={side} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm leading-tight font-bold">{p.name}</span>
          <span className="block truncate text-xs leading-tight text-mist">{note}</span>
        </span>
        {p.fouls > 0 && (
          <span aria-label={`${p.fouls} אישיות`} className={`num shrink-0 rounded px-1 text-xs font-bold ${p.fouls >= 2 ? 'bg-rope text-deep' : 'bg-deep'}`}>
            {p.fouls} א׳
          </span>
        )}
        <span className="num shrink-0 text-sm font-bold">{p.overall}</span>
        <Condition player={p} className="w-15 shrink-0 gap-y-0.5" />
      </button>
      {children}
    </li>
  )
}

// חילוף בשתי לחיצות: מי יוצא, ואז מי נכנס
export default function SubsPanel({ team, side, faces, onSub, onCancel, stopped }) {
  const [outId, setOutId] = useState(null)
  const [mode, setMode] = useState('fly')
  const byId = Object.fromEntries(team.bench.map((p) => [p.id, p]))
  const pendingFor = (x) => byId[x.subIn ?? team.pendingSubs.find((s) => s.outId === x.player.id)?.inId]
  const out = team.pool.find((x) => x.player.id === outId)

  return (
    <>
      <div className="mb-1.5 flex min-h-9 items-center justify-between gap-2">
        <h3 className="text-sm font-bold">{out ? 'מי נכנס?' : 'מי יוצא?'}</h3>
        {!stopped && (
          <button
            type="button"
            aria-pressed={mode === 'stoppage'}
            onClick={() => setMode(mode === 'fly' ? 'stoppage' : 'fly')}
            className={`min-h-9 rounded-lg px-2 text-xs font-semibold ${mode === 'stoppage' ? 'bg-buoy text-deep' : 'bg-deep text-mist'}`}
          >
            {mode === 'stoppage' ? 'בעצירה הבאה' : 'מיד, תוך כדי משחק'}
          </button>
        )}
      </div>
      <ConditionKey className="mb-1 block" />
      <ul className="space-y-1">
        {(out ? [out] : team.pool).map((x) => {
          const incoming = pendingFor(x)
          return (
            <SubRow
              key={x.slot}
              player={x.player}
              face={faces[x.player.id]}
              side={side}
              selected={outId === x.player.id}
              onClick={() => setOutId(outId === x.player.id ? null : x.player.id)}
              note={
                incoming ? (
                  <span className="flex items-center gap-1 text-aqua">
                    <ArrowLeft size={12} aria-hidden="true" /> נכנס {incoming.name}
                  </span>
                ) : x.state === 'excluded' ? (
                  <span className="text-rope">
                    {POSITION_LABELS[x.slot]}, {x.player.out ? 'סיים את המשחק' : 'מורחק'}
                  </span>
                ) : (
                  <>
                    {POSITION_LABELS[x.slot]}
                    {x.player.doubt && <span className="text-doubt">, בספק</span>}
                  </>
                )
              }
            >
              {incoming && !x.player.out && (
                <button type="button" aria-label="ביטול החילוף" onClick={() => onCancel(x.player.id)} className="grid size-11 place-items-center text-mist">
                  <X size={18} />
                </button>
              )}
            </SubRow>
          )
        })}
      </ul>
      {out && (
        <ul aria-label="ספסל" className="mt-2 space-y-1 border-t border-line pt-2">
          {team.bench
            .filter((p) => !p.out && positionFit(p.position, out.slot) > 0)
            .map((p) => (
              <SubRow
                key={p.id}
                player={p}
                face={faces[p.id]}
                side={side}
                note={p.doubt ? <span className="text-doubt">{POSITION_LABELS[p.position]}, בספק</span> : POSITION_LABELS[p.position]}
                onClick={() => {
                  onSub(outId, p.id, mode)
                  setOutId(null)
                }}
              />
            ))}
        </ul>
      )}
      {!out && team.bench.some((p) => p.hurt) && (
        <p className="mt-2 rounded-lg bg-raised/60 px-2 py-1.5 text-xs text-rope">
          נפצע ולא יכול לחזור:{' '}
          {team.bench
            .filter((p) => p.hurt)
            .map((p) => p.name)
            .join(', ')}
        </p>
      )}
    </>
  )
}
