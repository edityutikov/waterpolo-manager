import { Check, Plus } from 'lucide-react'
import { POSITION_LABELS } from '../../data/labels.js'
import { MAX_GUESTS, PREP_NAMES, YOUTH_SIDE, formatOf } from '../../data/prep.js'
import { useGame } from '../../state/useGame.js'
import { emptySlots, lineupIds } from '../../world/lineup.js'
import { canCancel, nextGame, prepTitle, sideClub } from '../../world/prep.js'
import { prepNow, rosterOf } from '../../world/squads.js'
import { tournamentTable } from '../../world/tournament.js'
import { Button, Card, Column, Columns, Condition, Empty, Page, SectionTitle, StaminaBar } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import StandingsTable from '../components/StandingsTable.jsx'
import { average } from '../format.js'

// אירוע ההכנה של השבוע: המשחקים, הטבלה או העץ, מצב ההרכב והאורחים מהנוער
export default function PrepScreen({ onPlay, onSquad, onBack }) {
  const { career, dispatch } = useGame()
  const event = prepNow(career)
  if (!event)
    return (
      <Page title="אירוע הכנה" onBack={onBack}>
        <Empty>לא נקבע אירוע לשבוע הזה</Empty>
      </Page>
    )
  const next = event.started ? nextGame(career, event) : undefined
  const missing = emptySlots(career.lineup).length
  const drop = () => {
    dispatch({ type: 'CANCEL_PREP', week: event.week })
    onBack()
  }
  return (
    <Page
      title={PREP_NAMES[event.type]}
      onBack={onBack}
      actions={
        <>
          <p className="min-w-0 flex-1 truncate text-sm text-mist">{prepTitle(career, event)}</p>
          {event.started && canCancel(event) && (
            <Button className="shrink-0 px-3 text-sm" onClick={drop}>
              ביטול האירוע
            </Button>
          )}
          {event.done && (
            <Button variant="primary" className="shrink-0" onClick={onBack}>
              סיום
            </Button>
          )}
        </>
      }
    >
      <Columns className="grid-cols-[1.2fr_1fr]">
        <Column>
          {!event.started && (
            <Button variant="primary" className="mb-2 w-full" onClick={() => dispatch({ type: 'START_PREP' })}>
              התחלת האירוע
            </Button>
          )}
          {event.note && (
            <p role="status" className={`num mb-2 rounded-xl px-3 py-2 text-sm font-semibold ${event.done ? 'bg-buoy text-deep' : 'bg-raised'}`}>
              {event.note}
            </p>
          )}
          {next && <NextGame career={career} event={event} game={next} missing={missing} onPlay={() => onPlay(next)} onSim={() => dispatch({ type: 'PLAY_PREP_GAME', gameId: next.id })} />}
          <Games career={career} event={event} next={next} />
        </Column>
        <Column>
          {event.tournament && event.tournament.format !== 'final4' && (
            <Card className="mb-2 px-2 py-1">
              <StandingsTable rows={tournamentTable(event, career.clubId)} clubs={career.clubs} userClubId={career.clubId} compact />
            </Card>
          )}
          <Lineup career={career} event={event} onSquad={onSquad} />
        </Column>
      </Columns>
    </Page>
  )
}

const slotOf = (event, game) => (event.tournament ? formatOf(event.tournament.format).slots[game.round] : event.games.length > 1 ? `משחק ${game.round + 1}` : '')

function NextGame({ career, event, game, missing, onPlay, onSim }) {
  const rival = sideClub(career, game.home === career.clubId ? game.away : game.home)
  return (
    <Card className="mb-2 ring-1 ring-buoy">
      <div className="flex items-center gap-2.5">
        <ClubBadge club={rival} size={40} />
        <p className="min-w-0 flex-1">
          <span className="block truncate text-lg leading-tight font-black">{rival.short}</span>
          <span className="num block truncate text-sm text-mist">
            {[slotOf(event, game), game.name, game.away !== YOUTH_SIDE && `יוקרה ${rival.prestige}`].filter(Boolean).join(', ')}
          </span>
        </p>
      </div>
      {missing > 0 && <p className="mt-2 rounded-xl bg-rope px-3 py-1.5 text-sm font-semibold text-deep">חסרים שחקנים בהרכב. צריך למלא אותו לפני המשחק.</p>}
      <div className="mt-2 flex gap-2">
        <Button variant="primary" className="flex-1 px-2" disabled={missing > 0} onClick={onPlay}>
          לשחק חי
        </Button>
        <Button className="flex-1 px-2 whitespace-nowrap" disabled={missing > 0} onClick={onSim}>
          סימולציה מהירה
        </Button>
      </div>
    </Card>
  )
}

const Side = ({ club, mine, goals, won, end }) => (
  <span className={`flex min-w-0 items-center gap-1.5 ${end ? 'flex-row-reverse' : ''} ${won ? 'font-bold' : ''}`}>
    <ClubBadge club={club} size={20} />
    <span className={`min-w-0 flex-1 truncate ${end ? 'text-end' : ''} ${mine ? 'text-buoy' : ''}`}>{club.short}</span>
    <span className="num w-6 shrink-0 text-center text-base font-black">{goals}</span>
  </span>
)

// כל המשחקים לפי סיבובים. בפיינל-פור זה גם העץ: חצאי הגמר, ואחריהם מקום 3 והגמר.
function Games({ career, event, next }) {
  if (!event.games.length) return null
  const rounds = [...new Set(event.games.map((g) => g.round))]
  const knockout = event.tournament?.format === 'final4'
  return (
    <div className="space-y-2">
      {rounds.map((round) => {
        const games = event.games.filter((g) => g.round === round)
        return (
          <section key={round}>
            {event.type !== 'friendly' && <h2 className="mb-1 text-sm font-bold">{slotOf(event, games[0])}</h2>}
            <ul className="overflow-hidden rounded-xl bg-surface">
              {[...games].reverse().map((g) => {
                const { result: r } = g
                const pens = r?.shootout
                const gap = r ? r.home - r.away || (pens ? pens[0] - pens[1] : 0) : 0
                return (
                  <li key={g.id} className={`border-t border-line px-2 py-1 text-sm first:border-t-0 ${g === next ? 'bg-raised' : ''}`}>
                    {(g.name || pens) && (
                      <p className="num text-center text-xs text-mist">
                        {[g.name, pens && `פנדלים \u2066${pens[0]}:${pens[1]}\u2069`].filter(Boolean).join(', ')}
                      </p>
                    )}
                    <div className="grid min-h-8 grid-cols-2 items-center gap-1">
                      <Side club={sideClub(career, g.home)} mine={g.home === career.clubId} goals={r?.home} won={gap > 0} />
                      <Side club={sideClub(career, g.away)} mine={g.away === career.clubId} goals={r?.away} won={gap < 0} end />
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      {knockout && rounds.length === 1 && <p className="rounded-xl border border-dashed border-line p-2 text-center text-sm text-mist">ראשון: המנצחות לגמר, והמפסידות למשחק על מקום 3</p>}
    </div>
  )
}

function Lineup({ career, event, onSquad }) {
  const { dispatch } = useGame()
  const roster = rosterOf(career)
  const starters = roster.filter((p) => Object.values(career.lineup.starters).includes(p.id))
  const registered = new Set(lineupIds(career.lineup))
  const open = event.started && !event.done && !event.games.some((g) => g.away === YOUTH_SIDE)
  const young = [...career.youth.u18].sort((a, b) => event.guests.includes(b.id) - event.guests.includes(a.id) || b.overall - a.overall)
  return (
    <>
      <Card>
        <dl className="space-y-1.5 text-sm">
          {[['רעננות', 'stamina'], ['כושר משחק', 'sharpness']].map(([label, key]) => {
            const value = average(starters.map((p) => p[key])) ?? 0
            return (
              <div key={key} className="flex items-center gap-2">
                <dt className="w-20 shrink-0 text-mist">{label}</dt>
                <dd className="flex flex-1 items-center gap-2">
                  <StaminaBar value={value} label={`${label} של ההרכב`} className="flex-1" />
                  <span className="num w-6 text-end font-bold">{Math.round(value)}</span>
                </dd>
              </div>
            )
          })}
        </dl>
        {event.started && !event.done && (
          <>
            <Button className="mt-2 w-full text-sm" onClick={onSquad}>
              הרכב וטקטיקה
            </Button>
            <p className="mt-1.5 text-xs text-mist">ההרכב הרשמי נשמר, ויחזור בסוף האירוע.</p>
          </>
        )}
      </Card>
      {open && (
        <>
          <SectionTitle>
            אורחים מ-עד 18 <span className="num text-sm font-normal text-mist">{`\u2066${event.guests.length}/${MAX_GUESTS}\u2069`}</span>
          </SectionTitle>
          <ul className="space-y-1">
            {young.map((p) => {
              const on = event.guests.includes(p.id)
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    disabled={!on && event.guests.length >= MAX_GUESTS}
                    onClick={() => dispatch({ type: 'TOGGLE_GUEST', playerId: p.id })}
                    className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-2.5 py-1 text-start disabled:opacity-45 ${on ? 'bg-raised ring-1 ring-buoy' : 'bg-surface'}`}
                  >
                    {on ? <Check size={18} aria-hidden="true" className="shrink-0 text-buoy" /> : <Plus size={18} aria-hidden="true" className="shrink-0 text-mist" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm leading-tight font-bold">{p.name}</span>
                      <span className="num block truncate text-xs text-mist">
                        {POSITION_LABELS[p.position]}, גיל {p.age}
                        {on && !registered.has(p.id) && ', מחוץ לטופס'}
                      </span>
                    </span>
                    <Condition player={p} className="w-17 shrink-0 gap-y-1" />
                    <span className="num w-6 shrink-0 text-center font-black">{p.overall}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </>
  )
}
