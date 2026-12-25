import { ArrowLeft, X } from 'lucide-react'
import { useState } from 'react'
import { POSITION_LABELS } from '../../data/labels.js'
import { positionFit } from '../../data/positions.js'
import { Segmented, StaminaBar } from '../components/bits.jsx'

function PlayerRow({ player: p, note, selected, disabled, onClick, children }) {
  return (
    <div className={`flex items-center rounded-xl ${selected ? 'bg-raised ring-2 ring-buoy' : 'bg-raised/60'} ${disabled ? 'opacity-45' : ''}`}>
      <button type="button" disabled={disabled} aria-pressed={selected} onClick={onClick} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 px-2 py-1 text-start">
        <span className={`num grid size-8 shrink-0 place-items-center rounded-full text-sm font-black ${p.position === 'GK' ? 'bg-[#d92f36] text-white' : 'bg-foam text-deep'}`}>
          {p.number}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold">{p.name}</span>
          <span className="block truncate text-xs text-mist">{note}</span>
        </span>
        {p.fouls > 0 && (
          <span className={`num shrink-0 rounded px-1 text-xs font-bold ${p.fouls >= 2 ? 'bg-rope text-deep' : 'bg-deep'}`}>{p.fouls} איש׳</span>
        )}
        <span className="w-12 shrink-0">
          <span className="num block text-center text-sm font-bold">{p.overall}</span>
          <StaminaBar value={p.stamina} />
        </span>
      </button>
      {children}
    </div>
  )
}

export default function SubsPanel({ team, onSub, onCancel, stopped }) {
  const [outId, setOutId] = useState(null)
  const [mode, setMode] = useState('fly')
  const byId = Object.fromEntries(team.bench.map((p) => [p.id, p]))
  const pendingFor = (x) => byId[x.subIn ?? team.pendingSubs.find((s) => s.outId === x.player.id)?.inId]
  const out = team.pool.find((x) => x.player.id === outId)

  return (
    <div className="space-y-4">
      {!stopped && (
        <Segmented
          label="מתי להחליף"
          value={mode}
          onChange={setMode}
          options={[
            { id: 'fly', name: 'תוך כדי משחק' },
            { id: 'stoppage', name: 'בעצירה הבאה' },
          ]}
        />
      )}
      <section>
        <h3 className="mb-2 font-bold">{out ? 'יוצא (לחיצה מבטלת)' : 'בבריכה: בחר מי יוצא'}</h3>
        <div className="space-y-1.5">
          {(out ? [out] : team.pool).map((x) => {
            const incoming = pendingFor(x)
            return (
              <PlayerRow
                key={x.slot}
                player={x.player}
                selected={outId === x.player.id}
                onClick={() => setOutId(outId === x.player.id ? null : x.player.id)}
                note={
                  incoming ? (
                    <span className="flex items-center gap-1 text-aqua">
                      <ArrowLeft size={12} aria-hidden="true" /> נכנס {incoming.name}
                    </span>
                  ) : x.state === 'excluded' ? (
                    `${POSITION_LABELS[x.slot]}, ${x.player.out ? 'סיים את המשחק' : 'מורחק'}`
                  ) : (
                    POSITION_LABELS[x.slot]
                  )
                }
              >
                {incoming && !x.player.out && (
                  <button type="button" aria-label="ביטול החילוף" onClick={() => onCancel(x.player.id)} className="grid size-11 place-items-center text-mist">
                    <X size={18} />
                  </button>
                )}
              </PlayerRow>
            )
          })}
        </div>
      </section>
      <section>
        <h3 className="mb-2 font-bold">{out ? 'מי נכנס?' : 'ספסל'}</h3>
        <div className="space-y-1.5">
          {team.bench.filter((p) => !out || (!p.out && positionFit(p.position, out.slot) > 0)).map((p) => (
            <PlayerRow
              key={p.id}
              player={p}
              note={p.out ? 'דגל אדום, 3 אישיות' : POSITION_LABELS[p.position]}
              disabled={!out}
              onClick={() => {
                onSub(outId, p.id, mode)
                setOutId(null)
              }}
            />
          ))}
        </div>
      </section>
    </div>
  )
}
