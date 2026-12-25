import { LogOut } from 'lucide-react'
import { useMemo } from 'react'
import { LEAGUE_BY_ID } from '../../data/leagues.js'
import { useGame } from '../../state/useGame.js'
import { leagueClubIds, squadOf, userFixture } from '../../world/generateWorld.js'
import { autoLineup, teamStrength } from '../../world/lineup.js'
import { ROUNDS } from '../../world/schedule.js'
import { computeStandings, topScorers } from '../../world/standings.js'
import { Button, Card, FormDots, SectionTitle, StaminaBar } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import FixtureList from '../components/FixtureList.jsx'
import StandingsTable from '../components/StandingsTable.jsx'
import { average, formatRoundDate } from '../format.js'

export default function HomeScreen({ onPlay, onGo, onLeave }) {
  const { career, dispatch } = useGame()
  const { clubs, clubId } = career
  const club = clubs[clubId]
  const league = LEAGUE_BY_ID[club.leagueId]
  const { ids, fixtures, table } = useMemo(() => {
    const clubIds = leagueClubIds(career, league.id)
    const list = career.fixtures.filter((f) => f.leagueId === league.id)
    return { ids: clubIds, fixtures: list, table: computeStandings(clubIds, list) }
  }, [career, league.id])
  const position = table.findIndex((r) => r.clubId === clubId)
  const next = userFixture(career)
  const last = fixtures.filter((f) => f.round === career.round - 1)
  const start = Math.min(Math.max(0, position - 1), table.length - 3)

  return (
    <>
      <header className="flex items-center gap-3">
        <ClubBadge club={club} size={48} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl leading-tight font-black">{club.name}</h1>
          <p className="truncate text-sm text-mist">
            {career.managerName}, <bdi>{league.name}</bdi> <span className="num">{career.season}</span>
          </p>
        </div>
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
      <div className="lane-rope my-4" />

      {next ? (
        <NextMatch career={career} fixture={next} table={table} onPlay={onPlay} onSquad={() => onGo('squad')} />
      ) : (
        <SeasonSummary career={career} table={table} ids={ids} position={position} />
      )}

      <SectionTitle action={<Button variant="ghost" className="px-2" onClick={() => onGo('leagues')}>לטבלה המלאה</Button>}>
        {career.round === 0 ? 'הליגה' : `מקום ${position + 1} בליגה`}
      </SectionTitle>
      <Card className="px-2 py-1">
        <StandingsTable rows={next ? table.slice(start, start + 3) : table} from={next ? start : 0} clubs={clubs} userClubId={clubId} />
      </Card>

      {last.length > 0 && (
        <>
          <SectionTitle>תוצאות מחזור {career.round}</SectionTitle>
          <Card flush>
            <FixtureList fixtures={last} clubs={clubs} userClubId={clubId} />
          </Card>
        </>
      )}
    </>
  )
}

function NextMatch({ career, fixture, table, onPlay, onSquad }) {
  const { clubs, clubId } = career
  const isHome = fixture.home === clubId
  const rivalId = isHome ? fixture.away : fixture.home
  const mySquad = squadOf(career, clubId)
  const rivals = squadOf(career, rivalId)
  const mine = teamStrength(mySquad, career.lineup)
  const theirs = teamStrength(rivals, autoLineup(rivals))
  const rivalPos = table.findIndex((r) => r.clubId === rivalId)
  const starters = mySquad.filter((p) => Object.values(career.lineup.starters).includes(p.id))
  const stamina = average(starters.map((p) => p.stamina))

  return (
    <Card>
      <p className="flex items-center justify-between text-sm text-mist">
        <span className="num">מחזור {fixture.round + 1} מתוך {ROUNDS}</span>
        <span className="num">{formatRoundDate(fixture.round)}</span>
      </p>
      <div className="mt-3 flex items-center gap-3">
        <ClubBadge club={clubs[rivalId]} size={56} />
        <div className="min-w-0">
          <h2 className="truncate text-xl font-black">{clubs[rivalId].name}</h2>
          <p className="text-mist">
            {isHome ? 'משחק בית' : 'משחק חוץ'}
            {career.round > 0 && `, היריבה במקום ${rivalPos + 1}`}
          </p>
          {career.round > 0 && <div className="mt-1"><FormDots form={table[rivalPos].form} /></div>}
        </div>
      </div>
      <dl className="mt-4 space-y-2">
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
      <p className="mt-1 flex justify-between text-xs text-mist">
        <span>הקבוצה שלך</span>
        <span>{clubs[rivalId].short}</span>
      </p>
      <div className="mt-4 flex items-center gap-3 text-sm">
        <span className="text-mist">כושר ההרכב</span>
        <StaminaBar value={stamina} className="flex-1" />
        <span className="num font-bold">{Math.round(stamina)}</span>
      </div>
      <div className="mt-4 flex gap-2">
        <Button variant="primary" className="flex-1" onClick={onPlay}>
          למשחק
        </Button>
        <Button className="flex-1" onClick={onSquad}>
          הרכב וטקטיקה
        </Button>
      </div>
    </Card>
  )
}

function SeasonSummary({ career, table, ids, position }) {
  const champion = career.clubs[table[0].clubId]
  const scorer = topScorers(career.players, ids, 1)[0]
  const row = table[position]
  return (
    <Card>
      <h2 className="text-xl font-black">{position === 0 ? 'אלופים!' : `סיימתם במקום ${position + 1}`}</h2>
      <p className="mt-2 text-mist">
        {row.won} ניצחונות, {row.drawn} תיקו ו-{row.lost} הפסדים, <span className="num">{row.points}</span> נקודות.
      </p>
      <p className="mt-3 flex items-center gap-2">
        <ClubBadge club={champion} size={28} />
        האלופה: <b>{champion.name}</b>
      </p>
      {scorer && (
        <p className="mt-2">
          מלך השערים: <b>{scorer.name}</b> ({career.clubs[scorer.clubId].short}), <span className="num">{scorer.season.goals}</span> שערים
        </p>
      )}
      <p className="mt-4 text-sm text-mist">העונה הסתיימה. כדי לשחק שוב, חזור לתפריט ופתח קריירה חדשה.</p>
    </Card>
  )
}
