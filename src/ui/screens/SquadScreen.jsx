import { ArrowLeftRight, Info, Wand2 } from 'lucide-react'
import { Fragment, useState } from 'react'
import { POSITION_LABELS } from '../../data/labels.js'
import { SLOTS, positionFit } from '../../data/positions.js'
import { useGame } from '../../state/useGame.js'
import { lineupIds, swapPlayers } from '../../world/lineup.js'
import { squadOf } from '../../world/squads.js'
import { Button, SectionTitle, Segmented, StaminaBar } from '../components/bits.jsx'
import PlayerSheet from '../components/PlayerSheet.jsx'
import TacticsPicker from '../components/TacticsPicker.jsx'
import { average } from '../format.js'

// מיקום באחוזים על הבריכה, תוקפים למעלה
const SPOTS = { CF: [50, 17], LW: [16, 21], RW: [84, 21], LD: [22, 48], RD: [78, 48], CB: [50, 56], GK: [50, 86] }

export default function SquadScreen() {
  const { career, dispatch } = useGame()
  const [view, setView] = useState('lineup')
  const [selected, setSelected] = useState(null)
  const [details, setDetails] = useState(null)
  const squad = squadOf(career, career.clubId)
  const { lineup } = career
  const registered = new Set(lineupIds(lineup))
  const groups = [
    { title: 'ספסל', ids: lineup.bench },
    { title: 'מחוץ ל-13', ids: squad.filter((p) => !registered.has(p.id)).sort((a, b) => b.overall - a.overall).map((p) => p.id) },
  ]

  const canSwap = (id) => selected && id !== selected && swapPlayers(lineup, selected, id, squad) !== null
  const tap = (id) => {
    if (!selected) setSelected(id)
    else if (id === selected) setSelected(null)
    else if (canSwap(id)) {
      dispatch({ type: 'SWAP_PLAYERS', a: selected, b: id })
      setSelected(null)
    } else setSelected(id)
  }

  return (
    <>
      <h1 className="mb-3 text-2xl font-black">סגל וטקטיקה</h1>
      <Segmented
        label="תצוגה"
        value={view}
        onChange={setView}
        options={[
          { id: 'lineup', name: 'הרכב' },
          { id: 'tactics', name: 'טקטיקה' },
        ]}
      />
      {view === 'tactics' ? (
        <div className="mt-4">
          <TacticsPicker tactics={career.tactics} onChange={(patch) => dispatch({ type: 'SET_TACTICS', patch })} />
        </div>
      ) : (
        <>
          <div className="mt-3 mb-2 flex min-h-11 items-center justify-between gap-2">
            {selected ? (
              <>
                <p className="flex min-w-0 items-center gap-2 text-buoy">
                  <ArrowLeftRight size={18} aria-hidden="true" className="shrink-0" />
                  <span className="text-sm leading-tight">בחר שחקן להחלפה עם {career.players[selected].name}</span>
                </p>
                <Button className="shrink-0 px-3" onClick={() => setDetails(career.players[selected])}>
                  <Info size={18} aria-hidden="true" />
                  פרטים
                </Button>
              </>
            ) : (
              <>
                <p className="text-sm text-mist">לחץ על שחקן כדי להחליף או לראות פרטים</p>
                <Button className="shrink-0 px-3" onClick={() => dispatch({ type: 'AUTO_LINEUP' })}>
                  <Wand2 size={18} aria-hidden="true" />
                  הרכב מומלץ
                </Button>
              </>
            )}
          </div>

          <div className="relative aspect-[10/11] overflow-hidden rounded-2xl bg-[#14799b] ring-4 ring-[#c9d9de]">
            <div aria-hidden="true" className="absolute inset-x-0 top-[8%] border-t-2 border-dashed border-rope" />
            <div aria-hidden="true" className="absolute inset-x-0 top-[33%] border-t-2 border-dashed border-buoy" />
            <div aria-hidden="true" className="absolute top-0 left-1/2 h-2 w-24 -translate-x-1/2 bg-foam" />
            <div aria-hidden="true" className="absolute bottom-0 left-1/2 h-2 w-24 -translate-x-1/2 bg-foam" />
            {SLOTS.map((slot) => {
              const p = career.players[lineup.starters[slot]]
              return (
                <button
                  key={slot}
                  type="button"
                  aria-pressed={selected === p.id}
                  onClick={() => tap(p.id)}
                  className="absolute flex w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                  style={{ left: `${SPOTS[slot][0]}%`, top: `${SPOTS[slot][1]}%` }}
                >
                  <span
                    className="grid size-12 place-items-center rounded-full p-1"
                    style={{ background: `conic-gradient(${p.stamina > 60 ? '#5be08f' : p.stamina > 35 ? '#ffd23f' : '#ff6b63'} ${p.stamina}%, #0a3247 0)` }}
                  >
                    <span
                      className={`num grid size-full place-items-center rounded-full text-lg font-black ${slot === 'GK' ? 'bg-[#d92f36] text-white' : 'bg-foam text-deep'} ${selected === p.id ? 'ring-4 ring-buoy' : canSwap(p.id) ? 'ring-2 ring-buoy' : ''}`}
                    >
                      {p.number}
                    </span>
                  </span>
                  <span className="mt-0.5 max-w-full truncate rounded-md bg-deep/80 px-1.5 text-xs font-semibold">{p.name.split(' ').slice(1).join(' ')}</span>
                  <span className="num mt-0.5 flex items-center gap-1 rounded-md bg-deep/80 px-1.5 text-xs">
                    <span className={positionFit(p.position, slot) < 1 ? 'text-buoy' : 'text-mist'}>{POSITION_LABELS[slot]}</span>
                    <b>{p.overall}</b>
                  </span>
                </button>
              )
            })}
          </div>

          {groups.filter((g) => g.ids.length > 0).map(({ title, ids }) => (
          <Fragment key={title}>
          <SectionTitle>{title}</SectionTitle>
          <ul className="space-y-2">
            {ids.map((id) => {
              const p = career.players[id]
              const form = average(p.ratings)
              return (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={selected === id}
                    onClick={() => tap(id)}
                    className={`flex w-full items-center gap-3 rounded-xl p-2 text-start ${selected === id ? 'bg-raised ring-2 ring-buoy' : canSwap(id) ? 'bg-surface ring-1 ring-buoy' : 'bg-surface'}`}
                  >
                    <span className={`num grid size-10 shrink-0 place-items-center rounded-full font-black ${p.position === 'GK' ? 'bg-[#d92f36] text-white' : 'bg-foam text-deep'}`}>
                      {p.number}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{p.name}</span>
                      <span className="num block text-sm text-mist">
                        {POSITION_LABELS[p.position]}, גיל {p.age}
                        {form && `, יכולת ${form.toFixed(1)}`}
                      </span>
                    </span>
                    <span className="w-14">
                      <span className="num block text-center text-lg leading-tight font-black">{p.overall}</span>
                      <StaminaBar value={p.stamina} />
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          </Fragment>
          ))}
        </>
      )}
      {details && <PlayerSheet player={details} onClose={() => setDetails(null)} />}
    </>
  )
}
