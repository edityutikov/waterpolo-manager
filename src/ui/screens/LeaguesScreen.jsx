import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { LEAGUE_BY_ID } from '../../data/leagues.js'
import { useGame } from '../../state/useGame.js'
import { leagueClubIds } from '../../world/generateWorld.js'
import { ROUNDS } from '../../world/schedule.js'
import { computeStandings, topScorers } from '../../world/standings.js'
import { Card, Segmented } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import FixtureList from '../components/FixtureList.jsx'
import LeagueChips from '../components/LeagueChips.jsx'
import StandingsTable from '../components/StandingsTable.jsx'
import { formatRoundDate } from '../format.js'

const VIEWS = [
  { id: 'table', name: 'טבלה' },
  { id: 'fixtures', name: 'מחזורים' },
  { id: 'scorers', name: 'כובשים' },
]

export default function LeaguesScreen() {
  const { career } = useGame()
  const [leagueId, setLeagueId] = useState(career.clubs[career.clubId].leagueId)
  const [view, setView] = useState('table')
  const [round, setRound] = useState(Math.min(career.round, ROUNDS - 1))

  const { ids, fixtures, table, scorers } = useMemo(() => {
    const clubIds = leagueClubIds(career, leagueId)
    const list = career.fixtures.filter((f) => f.leagueId === leagueId)
    return { ids: clubIds, fixtures: list, table: computeStandings(clubIds, list), scorers: topScorers(career.players, clubIds) }
  }, [career, leagueId])

  return (
    <>
      <h1 className="mb-3 text-2xl font-black">ליגות</h1>
      <LeagueChips value={leagueId} onChange={setLeagueId} />
      <p className="mt-2 mb-3 text-mist">
        <bdi>{LEAGUE_BY_ID[leagueId].name}</bdi>, <span className="num">{ids.length}</span> קבוצות
      </p>
      <Segmented label="תצוגה" options={VIEWS} value={view} onChange={setView} />

      <div className="mt-4">
        {view === 'table' && (
          <Card className="px-2 py-1">
            <StandingsTable rows={table} clubs={career.clubs} userClubId={career.clubId} showForm />
          </Card>
        )}

        {view === 'fixtures' && (
          <Card flush>
            <div className="flex items-center justify-between border-b border-line">
              <button type="button" aria-label="המחזור הקודם" disabled={round === 0} onClick={() => setRound(round - 1)} className="grid size-12 place-items-center disabled:opacity-30">
                <ChevronRight size={22} />
              </button>
              <p className="text-center">
                <span className="num block font-bold">מחזור {round + 1}</span>
                <span className="num block text-sm text-mist">{formatRoundDate(round)}</span>
              </p>
              <button type="button" aria-label="המחזור הבא" disabled={round === ROUNDS - 1} onClick={() => setRound(round + 1)} className="grid size-12 place-items-center disabled:opacity-30">
                <ChevronLeft size={22} />
              </button>
            </div>
            <FixtureList fixtures={fixtures.filter((f) => f.round === round)} clubs={career.clubs} userClubId={career.clubId} />
          </Card>
        )}

        {view === 'scorers' &&
          (scorers.length === 0 ? (
            <p className="py-8 text-center text-mist">עוד לא שוחק מחזור. הכובשים יופיעו אחרי המשחק הראשון.</p>
          ) : (
            <Card flush>
              <ol>
                {scorers.map((p, i) => (
                  <li key={p.id} className={`flex min-h-12 items-center gap-3 border-t border-line px-3 first:border-t-0 ${p.clubId === career.clubId ? 'bg-raised' : ''}`}>
                    <span className="num w-6 text-center text-sm text-mist">{i + 1}</span>
                    <ClubBadge club={career.clubs[p.clubId]} size={24} />
                    <span className="min-w-0 flex-1 truncate">
                      <b>{p.name}</b> <span className="text-sm text-mist">{career.clubs[p.clubId].short}</span>
                    </span>
                    <span className="num text-sm text-mist">{p.season.apps} מש׳</span>
                    <span className="num w-8 text-center text-lg font-black">{p.season.goals}</span>
                  </li>
                ))}
              </ol>
            </Card>
          ))}
      </div>
    </>
  )
}
