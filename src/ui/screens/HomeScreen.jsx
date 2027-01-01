import { ChevronLeft, Landmark, LogOut, Mail, Medal, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { LEAGUE_BY_ID } from '../../data/leagues.js'
import { useGame } from '../../state/useGame.js'
import { STOPS, waitingPrep } from '../../world/advance.js'
import { PREP_NAMES } from '../../data/prep.js'
import { TYPE_NAMES, breakOf, seasonLabel, weekOf } from '../../world/calendar.js'
import { COMP_NAMES, cupRun, roundName } from '../../world/cups.js'
import { expiring } from '../../world/contracts.js'
import { captainOf } from '../../world/captain.js'
import { goalViews, leagueGoalText, trustTone, ultimatumText } from '../../world/board.js'
import { awaitingCoach } from '../../world/boardDeals.js'
import { boardRuns } from '../../world/manager.js'
import { jobView } from '../../world/jobs.js'
import { SLOT_NAMES } from '../../data/sponsors.js'
import { vacantSlots } from '../../world/sponsors.js'
import { autoLineup, emptySlots, fullLineup, teamStrength } from '../../world/lineup.js'
import { PLAYOFF_TEAMS, clubSeries, gameName, seriesOfFixture, seriesStatus } from '../../world/playoffs.js'
import { isSeasonOver } from '../../world/seasonEnd.js'
import { leagueClubIds, prepNow, squadOf, userFixture } from '../../world/squads.js'
import { computeStandings } from '../../world/standings.js'
import { canCancel, prepTitle, sideClub, weekBlock } from '../../world/prep.js'
import { eventName, weekView } from '../../world/weekView.js'
import { graduates } from '../../world/youth.js'
import AwardList from '../components/AwardList.jsx'
import { Button, Card, Column, Columns, FormDots, Meter, SectionTitle, StaminaBar } from '../components/bits.jsx'
import CaptainPicker from '../components/CaptainPicker.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import ClubLink from '../components/ClubLink.jsx'
import FixtureList from '../components/FixtureList.jsx'
import JobSheet from '../components/JobSheet.jsx'
import PendingList from '../components/PendingList.jsx'
import PrepSheet from '../components/PrepSheet.jsx'
import Sheet from '../components/Sheet.jsx'
import StandingsTable from '../components/StandingsTable.jsx'
import Trophy from '../components/Trophy.jsx'
import WeekStrip from '../components/WeekStrip.jsx'
import { WindowStatus } from '../components/transferBits.jsx'
import { average, formatDay, formatMoney } from '../format.js'
import { weekName } from '../weekKinds.js'

const TRUST_TONES = { high: ['bg-kelp', 'text-kelp'], mid: ['bg-buoy', 'text-buoy'], low: ['bg-rope', 'text-rope'] }

export default function HomeScreen({ onPlay, onGo, onClub, onLeave }) {
  const { career, stop, dispatch } = useGame()
  const { clubs, clubId, year, date } = career
  const club = clubs[clubId]
  const league = LEAGUE_BY_ID[club.leagueId]
  const table = useMemo(
    () =>
      computeStandings(
        leagueClubIds(career, league.id),
        career.fixtures.filter((f) => f.comp === 'league' && f.leagueId === league.id),
      ),
    [career, league.id],
  )
  const position = table.findIndex((r) => r.clubId === clubId)
  const over = isSeasonOver(career)
  const next = userFixture(career)
  const start = Math.min(Math.max(0, position - 1), table.length - 3)
  const offers = career.market.offers.length
  const loanOffers = career.market.loanOffers.length
  const prep = waitingPrep(career)
  const vacant = over ? [] : vacantSlots(career)
  const [dialog, setDialog] = useState(null) // חלון פתוח: { week } להכנה, { job } להצעת עבודה
  const setWeek = (week) => setDialog({ week })
  const jobOffers = boardRuns(career) ? (career.jobs?.offers ?? []) : []
  const board = boardRuns(career) ? career.board : null
  const ultimatum = board ? ultimatumText(career) : null
  const toBoard = () => onGo('finance', { financeView: 'board' })

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col gap-1.5">
      <header className="flex min-h-12 shrink-0 items-center gap-3">
        <ClubBadge club={club} size={44} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl leading-tight font-black">{club.name}</h1>
          <p className="truncate text-sm text-mist">
            <bdi>{career.manager.name}</bdi>, <bdi>{league.name}</bdi> <span className="num">{seasonLabel(year)}</span>
          </p>
        </div>
        {board && <TrustChip career={career} onOpen={toBoard} />}
        <Inbox career={career} onRead={() => dispatch({ type: 'READ_INBOX' })} />
        <button
          type="button"
          aria-label="שמירה וחזרה לתפריט"
          onClick={() => {
            onLeave()
            dispatch({ type: 'CLOSE' })
          }}
          className="grid size-11 place-items-center text-mist"
        >
          <LogOut size={22} />
        </button>
      </header>
      {over ? <div className="lane-rope shrink-0" /> : <WeekStrip career={career} onOpen={() => onGo('schedule')} onPick={setWeek} />}
      {ultimatum && (
        <button type="button" onClick={toBoard} className="flex min-h-9 shrink-0 items-center justify-between gap-2 rounded-xl bg-rope px-3 text-start text-sm font-bold text-deep">
          <span className="truncate">{ultimatum}</span>
          <ChevronLeft size={18} aria-hidden="true" className="shrink-0" />
        </button>
      )}
      <Columns>
        <Column>
          {over ? (
            <SeasonSummary career={career} onBoard={toBoard} onNext={() => dispatch({ type: 'NEXT_SEASON', year })} onYouth={() => onGo('team', { teamView: 'youth' })} onSquad={() => onGo('team', { teamView: 'seniors' })} />
          ) : next ? (
            <NextMatch career={career} fixture={next} table={table} onPlay={onPlay} onSquad={() => onGo('team', { teamView: 'seniors' })} onClub={onClub} />
          ) : prep ? (
            <PrepWeek
              career={career}
              event={prep}
              stop={stop}
              onEnter={() => {
                dispatch({ type: 'START_PREP' })
                onGo('prep')
              }}
              onDetails={() => setWeek(prep.week)}
            />
          ) : (
            <IdleWeek career={career} stop={stop} onPrep={() => setWeek(weekOf(career))} onReport={() => onGo('prep')} onWeek={() => dispatch({ type: 'FINISH_DAY', date })} onEvent={() => dispatch({ type: 'NEXT_EVENT', date })} />
          )}

          {!over && board?.talk && (
            <button
              type="button"
              onClick={toBoard}
              className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border-s-4 border-buoy bg-surface px-3 py-1.5 text-start text-sm font-bold active:bg-raised"
            >
              ההנהלה מציעה חוזה חדש
              <ChevronLeft size={16} aria-hidden="true" className="shrink-0 text-mist" />
            </button>
          )}

          {jobOffers.map(({ clubId: id }) => {
            const { weeksLeft } = jobView(career, id)
            return (
              <button
                key={id}
                type="button"
                onClick={() => setDialog({ job: id })}
                className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border-s-4 border-buoy bg-surface px-3 py-1.5 text-start text-sm font-bold active:bg-raised"
              >
                <span className="min-w-0">
                  {clubs[id].name} רוצה אותך כמאמן
                  <span className="num block text-xs font-normal text-mist">{weeksLeft === 1 ? 'נשאר שבוע אחד' : `נשארו ${weeksLeft} שבועות`}</span>
                </span>
                <ChevronLeft size={16} aria-hidden="true" className="shrink-0 text-mist" />
              </button>
            )
          })}

          {offers > 0 && (
            <button
              type="button"
              onClick={() => onGo('market')}
              className="mt-2 flex min-h-11 w-full items-center justify-between rounded-2xl bg-buoy px-4 text-start font-bold text-deep"
            >
              {offers === 1 ? 'הצעת רכש אחת מחכה לתשובה' : `${offers} הצעות רכש מחכות לתשובה`}
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
          )}

          {loanOffers > 0 && (
            <button
              type="button"
              onClick={() => onGo('market', { marketView: 'loans' })}
              className="mt-2 flex min-h-11 w-full items-center justify-between rounded-2xl bg-buoy px-4 text-start font-bold text-deep"
            >
              {loanOffers === 1 ? 'הצעת השאלה אחת מחכה לתשובה' : `${loanOffers} הצעות השאלה מחכות לתשובה`}
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
          )}

          {vacant.length > 0 && (
            <button
              type="button"
              onClick={() => onGo('finance', { financeView: 'sponsors' })}
              className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border-s-4 border-buoy bg-surface px-3 py-1.5 text-start text-sm font-bold active:bg-raised"
            >
              {vacant.length === 2 ? 'ספונסר ראשי ומשני מחכים לבחירה' : `${SLOT_NAMES[vacant[0]]} מחכה לבחירה`} לפני מחזור 1
              <ChevronLeft size={16} aria-hidden="true" className="shrink-0 text-mist" />
            </button>
          )}

          {!over && career.market.approaches.length > 0 && (
            <button
              type="button"
              onClick={() => onGo('team', { teamView: 'seniors' })}
              className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl bg-doubt px-4 py-1.5 text-start text-sm font-bold text-deep"
            >
              קבוצות אחרות רוצות להחתים בחינם: {career.market.approaches.map((a) => career.players[a.playerId].name).join(', ')}. אפשר עוד לחדש
              <ChevronLeft size={20} aria-hidden="true" className="shrink-0" />
            </button>
          )}

          <button type="button" onClick={() => onGo('market')} className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-2xl bg-surface px-3 text-start text-sm active:bg-raised">
            <WindowStatus className="flex-1" />
            <ChevronLeft size={16} aria-hidden="true" className="shrink-0 text-mist" />
          </button>
          {career.market.pending.length > 0 && (
            <>
              <SectionTitle>העברות ממתינות</SectionTitle>
              <PendingList />
            </>
          )}

          <div className="mt-2 grid grid-cols-2 gap-2">
            {[
              ['finance', 'בקופה', formatMoney(club.budget), Landmark, club.budget < 0],
              ['history', 'תארים', Object.values(career.manager.trophies).reduce((s, n) => s + n, 0), Medal, false],
            ].map(([id, label, value, Icon, bad]) => (
              <button key={id} type="button" onClick={() => onGo(id)} className="rounded-2xl bg-surface px-3 py-2 text-start active:bg-raised">
                <span className="flex items-center gap-1.5 text-sm text-mist">
                  <Icon size={16} aria-hidden="true" />
                  {label}
                  <ChevronLeft size={16} aria-hidden="true" className="ms-auto" />
                </span>
                <span className={`num block text-lg leading-tight font-black ${bad ? 'text-rope' : ''}`}>{value}</span>
              </button>
            ))}
          </div>
        </Column>
        <Column>
          <SectionTitle
            action={
              <Button variant="ghost" className="px-2" onClick={() => onGo('competitions')}>
                לכל הטבלאות
              </Button>
            }
          >
            {table[position].played === 0 ? 'הליגה' : `מקום ${position + 1} בליגה`}
          </SectionTitle>
          <Card className="px-2 py-1">
            <StandingsTable rows={over ? table : table.slice(start, start + 3)} from={over ? 0 : start} clubs={clubs} userClubId={clubId} cut={PLAYOFF_TEAMS} onClub={onClub} />
          </Card>

          <LastResults career={career} leagueId={league.id} onClub={onClub} />
        </Column>
      </Columns>
      {dialog?.week !== undefined && <PrepSheet week={dialog.week} onClose={() => setDialog(null)} />}
      {dialog?.job && <JobSheet clubId={dialog.job} onClose={() => setDialog(null)} />}
    </div>
  )
}

// אמון ההנהלה ויעד הליגה, בגובה של כפתור כדי לא להגביה את הכותרת
function TrustChip({ career, onOpen }) {
  const { trust } = career.board
  const [bar, text] = TRUST_TONES[trustTone(trust)]
  const goal = leagueGoalText(career)
  return (
    <button type="button" onClick={onOpen} aria-label={`הנהלה: אמון ${Math.round(trust)}${goal && `, ${goal}`}`} className="flex min-h-11 shrink-0 flex-col justify-center gap-1 rounded-xl bg-surface px-2.5 active:bg-raised">
      <span className="flex items-center gap-1.5 text-xs leading-none">
        <span className="text-mist">אמון</span>
        <Meter value={trust} tone={bar} className="w-14" />
        <span className={`num text-sm font-black ${text}`}>{Math.round(trust)}</span>
      </span>
      {goal && <span className="text-xs leading-none text-mist">{goal}</span>}
    </button>
  )
}

// מעטפה בכותרת. התגית סופרת הודעות שלא נקראו, ונעלמת כשפותחים את החלונית.
function Inbox({ career, onRead }) {
  const [fresh, setFresh] = useState(null) // כמה הודעות היו חדשות בפתיחה. null = סגור
  const { inbox, unread } = career
  return (
    <>
      <button
        type="button"
        aria-label={unread ? `הודעות, ${unread} חדשות` : 'הודעות'}
        onClick={() => {
          setFresh(unread)
          onRead()
        }}
        className="relative grid size-11 shrink-0 place-items-center text-mist"
      >
        <Mail size={22} aria-hidden="true" />
        {unread > 0 && <span className="num absolute top-1 left-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-rope px-1 text-xs font-bold text-deep">{unread}</span>}
      </button>
      {fresh !== null && (
        <Sheet title="הודעות" onClose={() => setFresh(null)}>
          {inbox.length ? (
            <ul className="-my-2">
              {inbox.map((m, i) => (
                <li key={inbox.length - i} className="border-t border-line py-2 text-sm first:border-t-0">
                  <p className={i < fresh ? 'font-semibold' : ''}>{m.text}</p>
                  <p className="num text-xs text-mist">
                    {formatDay(m.date)}
                    {i < fresh && <span className="ms-2 rounded bg-buoy px-1 font-bold text-deep">חדש</span>}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-mist">אין הודעות עדיין.</p>
          )}
        </Sheet>
      )}
    </>
  )
}

function LastResults({ career, leagueId, onClub }) {
  const played = career.fixtures.filter((f) => f.result && (f.comp === 'euro' || f.leagueId === leagueId))
  if (!played.length) return null
  const date = played.reduce((last, f) => (f.date > last ? f.date : last), '')
  const fixtures = played.filter((f) => f.date === date)
  return (
    <>
      <SectionTitle>
        תוצאות {COMP_NAMES[fixtures[0].comp]}, {roundName(fixtures[0].comp, fixtures[0].round)} <span className="num text-sm font-normal text-mist">({formatDay(date)})</span>
      </SectionTitle>
      <Card flush>
        <FixtureList fixtures={fixtures} clubs={career.clubs} userClubId={career.clubId} onClub={onClub} />
      </Card>
    </>
  )
}

const EventLine = ({ career, children }) => (
  <p className="flex items-center justify-between gap-2 text-sm text-mist">
    <span className="num">{children}</span>
    <span className="num shrink-0">{formatDay(career.date)}</span>
  </p>
)

// למה אין לי משחק השבוע
function idleReason(career, view) {
  if (view.kind === 'preseason') return 'הסגל מתאמן לקראת פתיחת הליגה, וחלון ההעברות פתוח.'
  if (view.kind === 'winter') return 'אין משחקים עד פברואר. הרעננות חוזרת, כושר המשחק יורד קצת, וחלון ההעברות פתוח.'
  const type = view.others[0]?.type
  if (type === 'playoff') {
    const series = clubSeries(career, career.clubId)
    if (!series) return `רק ${PLAYOFF_TEAMS} הראשונות בעונה הסדירה עלו לפלייאוף. שאר הקבוצות משחקות.`
    return series.loser === career.clubId ? 'סיימתם את הפלייאוף. שאר הקבוצות משחקות.' : 'אין לך משחק פלייאוף השבוע.'
  }
  if (type === 'league') return 'אין לך משחק ליגה בסוף השבוע הזה. הסגל מתאמן כרגיל.'
  if (type === 'cup' || type === 'euro') {
    const run = cupRun(career.fixtures, type, career.clubId)
    if (run) return `${COMP_NAMES[type]}: הגעתם עד ${run}. שאר הקבוצות משחקות.`
    return type === 'euro' ? 'הקבוצה שלך לא משתתפת העונה באירופה. האלופה והפיינליסטית עולות לשם בעונה הבאה.' : 'הקבוצה שלך לא משחקת השבוע בגביע.'
  }
  return 'אין השבוע משחקים. הסגל מתאמן כרגיל.'
}

// שבוע שבו הקבוצה של המשתמש לא משחקת. stop = למה נעצר הדילוג לאירוע הבא.
function IdleWeek({ career, stop, onPrep, onReport, onWeek, onEvent }) {
  const done = prepNow(career)
  const bookable = !weekBlock(career, weekOf(career))
  const view = useMemo(() => weekView(career, weekOf(career)), [career])
  const { clubId, clubs } = career
  const next = career.fixtures.filter((f) => f.date > career.date && [f.home, f.away].includes(clubId)).sort((a, b) => a.date.localeCompare(b.date))[0]
  return (
    <Card>
      <EventLine career={career}>{view.others.length ? view.others.map(eventName).join(' + ') : weekName(view.kind)}</EventLine>
      <StopNote stop={stop} />
      <h2 className="mt-1.5 text-lg font-black">{view.kind === 'free' ? 'שבוע פנוי' : TYPE_NAMES[view.kind]}</h2>
      {!stop && !done && !bookable && <p className="mt-1 text-sm text-mist">{idleReason(career, view)}</p>}
      {done && (
        <button type="button" onClick={onReport} className="mt-1 block min-h-9 w-full truncate rounded-lg bg-deep px-2.5 py-1 text-start text-sm">
          <b>{PREP_NAMES[done.type]}:</b> {done.note}
        </button>
      )}
      {next && (
        <p className="num mt-1 text-sm">
          המשחק הבא שלך: <b>{clubs[next.home === clubId ? next.away : next.home].short}</b>, {COMP_NAMES[next.comp]}, {formatDay(next.date)}
        </p>
      )}
      <div className="mt-2.5 flex gap-2">
        <Button variant="primary" className="flex-1 px-2 whitespace-nowrap" onClick={onWeek}>
          המשך לשבוע הבא
        </Button>
        <Button className="flex-1 px-2 whitespace-nowrap" onClick={onEvent}>
          המשך לאירוע הבא
        </Button>
      </div>
      {bookable && (
        <Button className="mt-2 w-full bg-deep text-sm" onClick={onPrep}>
          <Plus size={16} aria-hidden="true" className="text-buoy" />
          {breakOf(career, weekOf(career)) ? 'משחק אימון, מחנה או טורניר' : 'קביעת משחק אימון'}
        </Button>
      )}
    </Card>
  )
}

const StopNote = ({ stop }) =>
  stop && (
    <p role="status" className="mt-1.5 rounded-xl bg-doubt px-3 py-1.5 text-sm font-semibold text-deep">
      עצרנו כאן: {STOPS[stop]}.
    </p>
  )

// אירוע הכנה שמחכה השבוע, לפני שהתחיל או באמצע
function PrepWeek({ career, event, stop, onEnter, onDetails }) {
  const rivals = event.type === 'tournament' ? event.tournament.clubs : event.games.map((g) => g.away)
  return (
    <Card>
      <EventLine career={career}>{PREP_NAMES[event.type]}</EventLine>
      <StopNote stop={stop} />
      <h2 className="mt-1.5 text-lg leading-tight font-black">{prepTitle(career, event)}</h2>
      {event.type !== 'friendly' && rivals.length > 0 && <p className="mt-1 text-sm text-mist">{rivals.map((id) => sideClub(career, id).short).join(', ')}</p>}
      <div className="mt-2.5 flex gap-2">
        <Button variant="primary" className="flex-1 px-2 whitespace-nowrap" onClick={onEnter}>
          {event.started ? 'המשך האירוע' : event.type === 'camp' ? 'יציאה למחנה' : event.type === 'tournament' ? 'לטורניר' : 'למשחק האימון'}
        </Button>
        {canCancel(event) && (
          <Button className="px-3 whitespace-nowrap" onClick={onDetails}>
            פרטים וביטול
          </Button>
        )}
      </div>
    </Card>
  )
}

function NextMatch({ career, fixture, table, onPlay, onSquad, onClub }) {
  const { clubs, clubId } = career
  const isHome = fixture.home === clubId
  const rivalId = isHome ? fixture.away : fixture.home
  const mySquad = squadOf(career, clubId)
  const rivals = squadOf(career, rivalId)
  const missing = emptySlots(career.lineup).length
  const noCaptain = captainOf(career) === null
  const [choosing, setChoosing] = useState(false) // אין קפטן: בוחרים, ונכנסים ישר למשחק
  const mine = teamStrength(mySquad, fullLineup(career.lineup, mySquad))
  const theirs = teamStrength(rivals, autoLineup(rivals))
  const rivalPos = table.findIndex((r) => r.clubId === rivalId)
  const ranked = rivalPos >= 0 && table[rivalPos].played > 0
  const starters = mySquad.filter((p) => Object.values(career.lineup.starters).includes(p.id))
  const series = fixture.comp === 'playoff' ? seriesOfFixture(career.fixtures, fixture) : null
  const status = series && seriesStatus(series, clubId)
  const condition = [
    ['רעננות', average(starters.map((p) => p.stamina))],
    ['כושר משחק', average(starters.map((p) => p.sharpness))],
  ]

  return (
    <Card>
      <EventLine career={career}>
        {COMP_NAMES[fixture.comp]}, {roundName(fixture.comp, fixture.round)}
        {series && `, ${gameName(fixture)}`}
      </EventLine>
      <ClubLink club={clubs[rivalId]} onClub={onClub} className="mt-1.5 flex w-full items-center gap-3">
        <ClubBadge club={clubs[rivalId]} size={52} />
        <span className="min-w-0">
          <span className="block truncate text-lg leading-tight font-black">{clubs[rivalId].name}</span>
          <span className="block text-sm text-mist">
            {fixture.neutral ? 'מגרש ניטרלי' : isHome ? 'משחק בית' : 'משחק חוץ'}
            {ranked ? `, היריבה במקום ${rivalPos + 1}` : rivalPos < 0 && `, ${LEAGUE_BY_ID[clubs[rivalId].leagueId].country}`}
          </span>
        </span>
        {status ? (
          <span className="num ms-auto shrink-0 rounded-lg bg-raised px-2 py-1 text-sm font-bold">{status}</span>
        ) : (
          ranked && (
            <span className="ms-auto shrink-0">
              <FormDots form={table[rivalPos].form} />
            </span>
          )
        )}
      </ClubLink>
      {missing > 0 && (
        <p role="status" className="mt-2 rounded-xl bg-rope px-3 py-1.5 text-sm font-semibold text-deep">
          {missing === 1 ? 'חסרה עמדה אחת בהרכב' : `חסרות ${missing} עמדות בהרכב`}. צריך למלא את ההרכב לפני המשחק.
        </p>
      )}
      {noCaptain && (
        <p role="status" className="mt-2 rounded-xl bg-doubt px-3 py-1.5 text-sm font-semibold text-deep">
          אין לקבוצה קפטן. צריך לבחור אחד לפני המשחק.
        </p>
      )}
      {choosing && <CaptainPicker intro="הקפטן הקודם עזב. אחרי הבחירה המשחק מתחיל." onPicked={onPlay} onClose={() => setChoosing(false)} />}
      <div className="mt-2 flex gap-2">
        <Button variant="primary" className="flex-1" disabled={missing > 0} onClick={noCaptain ? () => setChoosing(true) : onPlay}>
          למשחק
        </Button>
        <Button className="flex-1 px-2 text-sm whitespace-nowrap" onClick={() => onClub(rivalId)}>
          דוח יריבה
        </Button>
        <Button className="flex-1 px-2 text-sm whitespace-nowrap" onClick={onSquad}>
          הרכב וטקטיקה
        </Button>
      </div>
      <dl className="mt-2 space-y-0.5">
        {[
          ['התקפה', mine.attack, theirs.attack],
          ['הגנה', mine.defense, theirs.defense],
          ['שוער', mine.keeper, theirs.keeper],
        ].map(([label, a, b]) => (
          <div key={label} className="grid grid-cols-[2rem_1fr_2rem] items-center gap-2">
            <dd className="num text-center font-bold">{Math.round(a)}</dd>
            <dt className="flex items-center gap-2 text-sm text-mist">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-deep">
                <span className="ms-auto block h-full rounded-full bg-buoy" style={{ width: `${a}%` }} />
              </span>
              <span className="w-14 text-center">{label}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-deep">
                <span className="block h-full rounded-full bg-aqua" style={{ width: `${b}%` }} />
              </span>
            </dt>
            <dd className="num text-center font-bold">{Math.round(b)}</dd>
          </div>
        ))}
      </dl>
      <p className="flex justify-between text-xs text-mist">
        <span>הקבוצה שלך</span>
        <span>{clubs[rivalId].short}</span>
      </p>
      {starters.length > 0 && (
        <div className="mt-2.5 grid grid-cols-2 gap-3 text-sm">
          {condition.map(([label, value]) => (
            <span key={label} className="flex items-center gap-2">
              <span className="shrink-0 text-mist">{label}</span>
              <StaminaBar value={value} label={`${label} של ההרכב`} className="flex-1" />
              <span className="num font-bold">{Math.round(value)}</span>
            </span>
          ))}
        </div>
      )}
    </Card>
  )
}

function SeasonSummary({ career, ...actions }) {
  const h = career.history.at(-1)
  // חתמת בפגרה: אין עדיין רשומה של המועדון החדש
  if (!h || h.year !== career.year || h.clubId !== career.clubId || h.partial) {
    return (
      <Card>
        <h2 className="text-2xl leading-tight font-black">הצטרפת ל{career.clubs[career.clubId].name}</h2>
        <p className="mt-1 text-mist">התקציבים והיעדים ייקבעו עם פתיחת העונה הבאה.</p>
        <SeasonActions career={career} {...actions} />
      </Card>
    )
  }
  const goals = boardRuns(career) ? goalViews(career) : []
  const champion = career.clubs[h.champions.league]
  const euro = career.clubs[h.champions.euro]
  return (
    <Card>
      <h2 className="flex items-center gap-2 text-2xl font-black">
        <span className="min-w-0 flex-1">{h.titles.includes('league') ? 'אלופים!' : `מקום ${h.position} בעונה הסדירה`}</span>
        {h.titles.map((key) => (
          <Trophy key={key} type={key} className="size-10" />
        ))}
      </h2>
      <p className="num mt-1 text-mist">
        {h.won} ניצחונות, {h.drawn} תיקו ו-{h.lost} הפסדים, {h.points} נקודות
      </p>
      <dl className="mt-2 space-y-1 text-sm">
        {[
          ['אלופת הליגה', champion.name],
          ...(h.playoff === undefined ? [] : [[COMP_NAMES.playoff, h.playoff === 'זוכה' ? 'זכיתם!' : (h.playoff ?? 'לא העפלתם')]]),
          [COMP_NAMES.cup, h.cup === 'זוכה' ? 'זכיתם!' : (h.cup ?? 'לא שיחקתם')],
          [COMP_NAMES.euro, h.euro === 'זוכה' ? 'זכיתם!' : (h.euro ?? 'לא השתתפתם')],
          ['אלופת אירופה', euro.name],
          // עם הפרסים הוא מופיע למטה, ובשמירה שהומרה אחרי סוף העונה יש רק אותו
          ...(h.awards ? [] : [['מלך השערים', h.scorer ? `${h.scorer.name} (${h.scorer.goals})` : 'אין']]),
          ['מענקים העונה', formatMoney(h.prizes)],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="shrink-0 text-mist">{label}</dt>
            <dd className={`num truncate font-semibold ${value === 'זכיתם!' ? 'text-buoy' : ''}`}>{value}</dd>
          </div>
        ))}
      </dl>
      {goals.length > 0 && (
        <section className="mt-3 rounded-xl bg-raised px-3 py-2 text-sm">
          <h3 className="mb-1 font-bold">יעדי ההנהלה</h3>
          <ul className="space-y-1">
            {goals.map((g) => (
              <li key={g.id} className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="text-mist">{g.title}:</span> {g.text}
                </span>
                <span className={`shrink-0 font-bold ${g.state === 'done' ? 'text-kelp' : g.state === 'skip' ? 'text-mist' : 'text-rope'}`}>{g.state === 'done' ? 'הושג' : g.state === 'skip' ? 'לא נמדד' : 'לא הושג'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {h.awards?.length > 0 && (
        <section className="mt-3 rounded-2xl bg-linear-to-b from-buoy/20 to-transparent p-2 ring-1 ring-buoy/40">
          <h3 className="mb-1.5 text-center font-black text-buoy">פרסי העונה</h3>
          <AwardList awards={h.awards} />
        </section>
      )}
      <SeasonActions career={career} {...actions} />
    </Card>
  )
}

// מה שנשאר לעשות לפני העונה הבאה, והכפתור אליה
function SeasonActions({ career, onBoard, onNext, onYouth, onSquad }) {
  const waiting = graduates(career).length
  const ending = expiring(career)
  return (
    <>
      {ending.length > 0 && (
        <div className="mt-3 rounded-xl bg-raised px-3 py-2 text-sm">
          <p>
            <b className="text-doubt">{ending.length === 1 ? 'שחקן אחד מסיים חוזה' : `${ending.length} שחקנים מסיימים חוזה`}</b> ויעזבו אם לא יחדשו עכשיו: {ending.map((p) => p.name).join(', ')}.
          </p>
          <Button className="mt-1.5 w-full bg-surface text-sm" onClick={onSquad}>
            לחידוש חוזים
          </Button>
        </div>
      )}
      {waiting > 0 ? (
        <>
          <p className="mt-3 text-sm text-mist">{waiting === 1 ? 'שחקן נוער אחד מגיע' : `${waiting} שחקני נוער מגיעים`} לגיל 19. לפני העונה הבאה צריך להחליט: החתמה לבוגרים או שחרור.</p>
          <Button variant="primary" className="mt-2 w-full" onClick={onYouth}>
            להחלטות על הנוער ({waiting})
          </Button>
        </>
      ) : awaitingCoach(career) ? (
        <Button variant="primary" className="mt-3 w-full" onClick={onBoard}>
          להחלטה על החוזה
        </Button>
      ) : (
        <Button variant="primary" className="mt-3 w-full" onClick={onNext}>
          לעונת {seasonLabel(career.year + 1)}
        </Button>
      )}
    </>
  )
}
