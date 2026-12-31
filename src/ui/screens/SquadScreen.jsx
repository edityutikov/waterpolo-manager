import { Eraser, Info, Plus } from 'lucide-react'
import { useState } from 'react'
import { POSITION_LABELS } from '../../data/labels.js'
import { SLOTS, positionFit } from '../../data/positions.js'
import { DIST, POOL } from '../../engine/rules.js'
import { GOAL_LINE } from '../../render/markings.js'
import { useGame } from '../../state/useGame.js'
import { emptySlots, lineupIds, placePlayer, slotScore, swapPlayers } from '../../world/lineup.js'
import { captainBlock, captainOf } from '../../world/captain.js'
import { guestsOf, isDoubtful, isForeign, loanedOut, prepNow, rosterOf } from '../../world/squads.js'
import { isUnsigned } from '../../world/players.js'
import CaptainPicker from '../components/CaptainPicker.jsx'
import { ContractActions } from '../components/ContractCard.jsx'
import { pendingDeal } from '../../world/transfers.js'
import { PREP_NAMES } from '../../data/prep.js'
import { LAYER_NAMES, isYouthAge, layerFor, returnBlock } from '../../world/youth.js'
import { Button, Column, Columns, Empty, Page, SectionTitle, Segmented, Condition, ConditionKey } from '../components/bits.jsx'
import Flag from '../components/Flag.jsx'
import { HandText, InjuryTag } from '../components/playerTags.jsx'
import PlayerAvatar from '../components/PlayerAvatar.jsx'
import PlayerCard from '../components/PlayerCard.jsx'
import TacticsPicker from '../components/TacticsPicker.jsx'
import { ContractTag, ForeignCount, ForeignTag, LoanTag, MoveTag, Tag } from '../components/transferBits.jsx'
import { average } from '../format.js'

// מיקום באחוזים על הבריכה לרוחב: תוקפים שמאלה, השער שלנו מימין. אותה כיווניות כמו במשחק החי.
const SPOTS = { CF: [17, 50], LW: [23, 83], RW: [23, 17], LD: [47, 79], RD: [47, 21], CB: [58, 50], GK: [87, 50] }

// קווי 2, 5 ו-6 מ' וקו השער בשני הצדדים, באותם מרחקים וקטעים כמו בבריכה החיה
const percent = (d) => `${(d / POOL.L) * 100}%`
const SIDES = [(d) => d, (d) => POOL.L - d]

const hint = (p) => (isDoubtful(p) ? 'בספק, עלול להחמיר' : p.injury ? 'פצוע, לא יכול להיכנס לטופס' : 'לחץ על שחקן אחר להחלפה')
const ring = (v) => (v > 60 ? '#5be08f' : v > 35 ? '#ffd23f' : '#ff6b63')

export default function SquadScreen({ tabs, onEvent }) {
  const { career, dispatch } = useGame()
  const [view, setView] = useState('squad')
  const [selected, setSelected] = useState(null)
  const [shownId, setShownId] = useState(null)
  const [choosing, setChoosing] = useState(false) // חלונית בחירת הקפטן
  const [openSlot, setOpenSlot] = useState(null) // המשבצת הריקה שהלחיצה הבאה על שחקן ממלאת
  // בזמן אירוע הכנה משבצים גם את האורחים מהנוער, וההרכב הרשמי מחכה בצד
  const event = prepNow(career)
  const active = event?.started && !event.done
  const squad = rosterOf(career)
  const guests = new Set(guestsOf(career).map((p) => p.id))
  const players = Object.fromEntries(squad.map((p) => [p.id, p]))
  // מושאלים בחוץ: רק צפייה, בלי שיבוץ
  const away = loanedOut(career).sort((a, b) => b.overall - a.overall)
  const shown = players[shownId] ?? away.find((p) => p.id === shownId)
  const club = career.clubs[career.clubId]
  const { lineup } = career
  const registered = new Set(lineupIds(lineup))
  const empty = emptySlots(lineup)
  const target = empty.includes(openSlot) ? openSlot : null
  const canPlace = (slot, id) => placePlayer(lineup, slot, id, squad) !== null
  // ממלאים משבצת ריקה: מי שיכול לשחק בה ועוד לא פותח עולה לראש הרשימה, כדי לא לחפש אותו בגלילה
  const candidates = target
    ? squad.filter((p) => !SLOTS.some((s) => lineup.starters[s] === p.id) && canPlace(target, p.id)).sort((a, b) => slotScore(b, target) - slotScore(a, target)).map((p) => p.id)
    : []
  // כל הסגל בשלוש קבוצות: מי שבמים, מי שעל הספסל, ומי שלא רשום (כולל פצועים)
  const squadGroups = [
    { title: `הרכב פותח (${SLOTS.length - empty.length}${empty.length ? ` מתוך ${SLOTS.length}` : ''})`, ids: SLOTS.map((s) => lineup.starters[s]).filter(Boolean), roleOf: (id) => POSITION_LABELS[SLOTS.find((s) => lineup.starters[s] === id)] },
    { title: `ספסל (${lineup.bench.length})`, ids: lineup.bench, roleOf: (id) => players[id].position === 'GK' && 'שוער מחליף' },
    { title: `מחוץ לטופס (${squad.length - registered.size})`, ids: squad.filter((p) => !registered.has(p.id)).sort((a, b) => b.overall - a.overall).map((p) => p.id) },
  ]
  const groups = target
    ? [{ title: `מתאימים ל${POSITION_LABELS[target]} (${candidates.length})`, ids: candidates }, ...squadGroups.map((g) => ({ ...g, ids: g.ids.filter((id) => !candidates.includes(id)) }))]
    : squadGroups

  const canSwap = (id) => selected && id !== selected && swapPlayers(lineup, selected, id, squad) !== null
  const dimmed = (id) => (target ? !canPlace(target, id) : Boolean(selected) && id !== selected && !canSwap(id))
  // שיבוץ במשבצת ריקה, ומעבר למשבצת הריקה הבאה
  const place = (slot, id) => {
    dispatch({ type: 'PLACE_PLAYER', slot, playerId: id })
    setSelected(null)
    setShownId(id)
    setOpenSlot(empty.find((s) => s !== slot) ?? null)
  }
  const tapSlot = (slot) => {
    if (selected && canPlace(slot, selected)) return place(slot, selected)
    setSelected(null)
    setOpenSlot(slot === target ? null : slot)
  }
  const sendDown = (id) => {
    setSelected(null)
    setShownId(null)
    setView('squad')
    dispatch({ type: 'RETURN_TO_YOUTH', playerId: id })
  }
  const tap = (id) => {
    if (target && canPlace(target, id)) return place(target, id)
    setOpenSlot(null)
    if (id === selected) return setSelected(null)
    if (canSwap(id)) {
      dispatch({ type: 'SWAP_PLAYERS', a: selected, b: id })
      return setSelected(null)
    }
    setSelected(id)
    setShownId(id)
  }

  return (
    <Page
      title="סגל וטקטיקה"
      tabs={tabs}
      actions={
        <>
          <p aria-live="polite" className="min-w-0 flex-1 text-sm leading-tight text-mist">
            {target ? (
              <span className="inline-block max-w-full truncate rounded-lg bg-raised px-2.5 py-1.5">
                מי ישחק <b className="text-buoy">{POSITION_LABELS[target]}</b>? {empty.length === 1 ? 'זו המשבצת האחרונה' : `נשארו ${empty.length} משבצות`}
              </span>
            ) : selected ? (
              <span className="inline-block max-w-full truncate rounded-lg bg-raised px-2.5 py-1.5">
                נבחר: <span className="font-bold text-buoy">{players[selected].name}</span> — {hint(players[selected])}
              </span>
            ) : empty.length > 0 ? (
              <span className="font-semibold text-rope">{empty.length === 1 ? 'חסרה עמדה אחת' : `חסרות ${empty.length} עמדות`}. לחץ על משבצת ריקה</span>
            ) : (
              'לחץ על שחקן ואז על מחליף'
            )}
          </p>
          {active && (
            <Button variant="primary" className="shrink-0 px-3 text-sm" onClick={onEvent}>
              ל{PREP_NAMES[event.type]}
            </Button>
          )}
          {selected && (
            <Button className="shrink-0 px-3 text-sm" onClick={() => setView('card')}>
              <Info size={18} aria-hidden="true" />
              פרטים
            </Button>
          )}
          <Button
            className="shrink-0 px-3 text-sm"
            onClick={() => {
              setSelected(null)
              setView('squad')
              setOpenSlot(SLOTS[0])
              dispatch({ type: 'CLEAR_LINEUP' })
            }}
          >
            <Eraser size={18} aria-hidden="true" />
            נקה הרכב
          </Button>
        </>
      }
    >
      <Columns className="grid-cols-[1.15fr_1fr]">
        {/* כל המידות של השחקנים ב-em, והגופן נגזר מגובה הבריכה: במסך נמוך הם קטנים ולא נחתכים.
            --ring: קוטר הפורטרט עם הטבעת. גדל מגובה מסך 360 ומעלה, כשיש מקום */}
        <div className="mb-3 min-h-0 [container-type:size]">
          <div className="relative h-full max-h-[34rem] overflow-hidden rounded-2xl text-[min(1rem,6cqh)] [--ring:max(3.25em,min(19.5cqh,3.6em))] bg-linear-to-b from-[#0f86ad] to-[#1fa6c8] ring-3 ring-[#c9d9de] ring-inset">
            {SIDES.map((at, i) => (
              <div key={i} aria-hidden="true">
                <div className="absolute inset-y-0 border-s-2 border-dashed border-rope opacity-80" style={{ left: percent(at(DIST.two)) }} />
                <div className="absolute inset-y-0 border-s-2 border-dashed border-buoy opacity-80" style={{ left: percent(at(DIST.six)) }} />
                <div className="absolute inset-y-0 border-s-2 border-dashed border-rope opacity-80" style={{ left: percent(at(DIST.penalty)) }} />
              </div>
            ))}
            <div aria-hidden="true" className="absolute inset-y-0 left-1/2 border-s border-foam/50" />
            {['left-0', 'right-0'].map((side) => (
              <div key={side} aria-hidden="true" className={`absolute inset-y-0 w-1 ${side}`}>
                {GOAL_LINE.map(({ x0, x1, color }) => (
                  <div key={x0} style={{ height: `${((x0 - x1) / POOL.W) * 100}%`, background: color }} />
                ))}
                <div className={`absolute top-1/2 h-[15%] w-2.5 -translate-y-1/2 bg-foam ${side}`} />
              </div>
            ))}
            {empty.map((slot) => (
              <button
                key={slot}
                type="button"
                aria-pressed={slot === target}
                aria-label={`משבצת ריקה: ${POSITION_LABELS[slot]}`}
                onClick={() => tapSlot(slot)}
                className="absolute flex w-[5.5em] -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                style={{ left: `${SPOTS[slot][0]}%`, top: `${SPOTS[slot][1]}%` }}
              >
                <span className={`grid size-(--ring) place-items-center rounded-full border-2 border-dashed ${slot === target ? 'border-buoy bg-deep/70 text-buoy ring-4 ring-buoy/50' : 'border-foam/80 bg-deep/45'}`}>
                  <Plus size={22} aria-hidden="true" />
                </span>
                <span className="mt-0.5 rounded-md bg-deep/85 px-1.5 py-0.5 text-[0.75em] leading-tight font-semibold">{POSITION_LABELS[slot]}</span>
              </button>
            ))}
            {SLOTS.filter((slot) => lineup.starters[slot]).map((slot) => {
              const p = players[lineup.starters[slot]]
              return (
                <button
                  key={slot}
                  type="button"
                  aria-pressed={selected === p.id}
                  onClick={() => tap(p.id)}
                  className={`absolute flex w-[6em] -translate-x-1/2 -translate-y-1/2 flex-col items-center ${dimmed(p.id) ? 'opacity-50' : ''}`}
                  style={{ left: `${SPOTS[slot][0]}%`, top: `${SPOTS[slot][1]}%` }}
                >
                  <span
                    className={`relative grid size-(--ring) place-items-center rounded-full ${selected === p.id ? 'ring-4 ring-buoy' : ''}`}
                    style={{ background: `conic-gradient(${ring(p.stamina)} ${p.stamina}%, #0a3247 0)` }}
                  >
                    <PlayerAvatar player={p} selected={selected === p.id} size="calc(var(--ring) * 0.892)" />
                    {pendingDeal(career, p.id) && pendingDeal(career, p.id).to !== career.clubId && <span className="absolute -start-[1.2em] top-0 rounded-full bg-rope px-[0.4em] text-[0.6875em] leading-[1.35] font-bold text-deep">עוזב</span>}
                    {p.injury && <span className="absolute -end-[1.6em] top-0 rounded-full bg-doubt px-[0.4em] text-[0.6875em] leading-[1.35] font-bold text-deep">בספק</span>}
                    {isForeign(p, club) && <span className="absolute -end-[0.9em] top-[42%] rounded-full border border-aqua/70 bg-deep px-[0.4em] text-[0.6875em] leading-[1.35] font-bold text-aqua">זר</span>}
                  </span>
                  <span className={`relative -mt-[0.5em] max-w-full rounded-[0.8em] border bg-linear-to-b from-raised/95 to-deep/95 px-[0.6em] py-[0.15em] text-center text-[0.75em] leading-tight shadow-[0_2px_5px_rgb(2_10_16/0.5)] ${selected === p.id ? 'border-buoy' : 'border-foam/25'}`}>
                    <span className="flex items-center justify-center gap-1">
                      <Flag nation={p.nationality} className="w-[1.33em]" />
                      <span className="truncate font-semibold">{p.name.split(' ').slice(1).join(' ')}</span>
                    </span>
                    <span className="num flex items-center justify-center gap-1">
                      <span className={`whitespace-nowrap ${positionFit(p.position, slot) < 1 ? 'text-buoy' : 'text-mist'}`}>{POSITION_LABELS[slot]}</span>
                      <b className="text-[1.15em] leading-none text-buoy">{p.overall}</b>
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex min-h-0 min-w-0 flex-col gap-2">
          <Segmented
            compact
            label="תצוגה"
            value={view}
            onChange={setView}
            options={[
              { id: 'squad', name: 'סגל' },
              { id: 'card', name: 'כרטיס שחקן' },
              { id: 'tactics', name: 'טקטיקה' },
            ]}
          />
          <p className="flex flex-wrap items-center gap-x-2.5 text-sm text-mist">
            <span className="num">
              בטופס: <b className="text-foam">{`\u2066${registered.size}/${squad.length}\u2069`}</b>
            </span>
            <ForeignCount />
            {view === 'squad' && <ConditionKey className="ms-auto" />}
          </p>
          <Column key={view === 'card' ? shownId : view} className="flex-1">
            {view === 'tactics' && <TacticsPicker tactics={career.tactics} onChange={(patch) => dispatch({ type: 'SET_TACTICS', patch })} />}
            {view === 'card' && (shown ? guests.has(shownId) || shown.loan ? <PlayerCard player={shown} /> : <SeniorCard career={career} player={shown} onReturn={sendDown} /> : <Empty>לחץ על שחקן בבריכה או ברשימה כדי לראות את הכרטיס שלו</Empty>)}
            {view === 'squad' && !target && captainBlock(career) === null && <CaptainRow captain={players[captainOf(career)]} onOpen={() => setChoosing(true)} />}
            {view === 'squad' &&
              groups
                .filter((g) => g.ids.length > 0)
                .map(({ title, ids, roleOf }) => (
                  <section key={title} className="mb-3">
                    <SectionTitle>{title}</SectionTitle>
                    <ul className="space-y-1.5">
                      {ids.map((id) => (
                        <SquadRow
                          key={id}
                          player={players[id]}
                          role={roleOf?.(id)}
                          guest={guests.has(id)}
                          selected={selected === id}
                          dimmed={dimmed(id)}
                          onClick={() => tap(id)}
                        />
                      ))}
                    </ul>
                  </section>
                ))}
            {view === 'squad' && !target && away.length > 0 && (
              <section className="mb-3">
                <SectionTitle>מושאלים בחוץ ({away.length})</SectionTitle>
                <ul className="space-y-1.5">
                  {away.map((p) => (
                    <SquadRow
                      key={p.id}
                      player={p}
                      host={career.clubs[p.clubId].short}
                      onClick={() => {
                        setSelected(null)
                        setShownId(p.id)
                        setView('card')
                      }}
                    />
                  ))}
                </ul>
              </section>
            )}
          </Column>
        </div>
      </Columns>
      {choosing && <CaptainPicker onClose={() => setChoosing(false)} />}
    </Page>
  )
}

// מופיעה רק כשאפשר לבחור: לפני המשחק הרשמי הראשון, או אחרי שהקפטן עזב
const CaptainRow = ({ captain, onOpen }) => (
  <button type="button" onClick={onOpen} className={`mb-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 text-start text-sm font-semibold ${captain ? 'bg-surface' : 'bg-doubt text-deep'}`}>
    <span className="min-w-0 truncate">{captain ? <>קפטן: <span className="font-bold text-buoy">{captain.name}</span></> : 'אין קפטן. צריך לבחור לפני המשחק הבא'}</span>
    <span className={`shrink-0 ${captain ? 'text-aqua' : 'underline'}`}>{captain ? 'החלפה' : 'בחירה'}</span>
  </button>
)

// חוזה, ולבני 16-18 גם חזרה לנוער. כשאי אפשר, הכפתור חסום והסיבה מופיעה מתחתיו.
function SeniorCard({ career, player, onReturn }) {
  const contract = <ContractActions key={`${player.id}-${player.contract}`} player={player} />
  if (!isYouthAge(player)) return <PlayerCard player={player}>{contract}</PlayerCard>
  const blocked = returnBlock(career, player)
  return (
    <PlayerCard player={player}>
      {contract}
      <Button className="mt-2 w-full text-sm" disabled={blocked !== null} onClick={() => onReturn(player.id)}>
        החזר לנוער
      </Button>
      <p className="mt-1 text-xs text-mist">{blocked ? `${blocked}.` : `ישחק בקבוצת ${LAYER_NAMES[layerFor(career, player)]} ויצבור כושר משחק. ${isUnsigned(player) ? 'הוא בלי חוזה ובלי שכר עד גיל 19.' : 'השכר שלו ממשיך לפי החוזה.'}`}</p>
    </PlayerCard>
  )
}

function SquadRow({ player: p, role, guest, host, selected, dimmed, onClick }) {
  const form = average(p.ratings)
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={onClick}
        className={`flex min-h-12 w-full items-center gap-2.5 rounded-xl px-2 py-1 text-start ${selected ? 'bg-raised ring-2 ring-buoy' : 'bg-surface'} ${dimmed ? 'opacity-50' : ''}`}
      >
        <span className="-my-[3px]">
          <PlayerAvatar player={p} selected={selected} size={46} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <Flag nation={p.nationality} />
            <span className="truncate leading-tight font-bold">{p.name}</span>
            <ForeignTag player={p} />
            {!host && <LoanTag player={p} />}
            <InjuryTag player={p} />
            <MoveTag playerId={p.id} />
          </span>
          <span className="flex min-w-0 items-center gap-1.5">
            {host ? <Tag tone="bg-deep text-aqua px-1! text-[0.6875rem]!">ל{host}</Tag> : guest ? <Tag tone="bg-buoy text-deep px-1! text-[0.6875rem]!">אורח</Tag> : <ContractTag player={p} small />}
            <span className="num block truncate text-xs text-mist">
              {role || POSITION_LABELS[p.position]}, גיל {p.age}
              {p.hand === 'left' && <>, <HandText hand={p.hand} /></>}
              {form && `, יכולת ${form.toFixed(1)}`}
            </span>
          </span>
        </span>
        <Condition player={p} className="w-17 shrink-0 gap-y-1" />
        <span className="num w-7 shrink-0 text-center text-lg leading-tight font-black">{p.overall}</span>
      </button>
    </li>
  )
}
