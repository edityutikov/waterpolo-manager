import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { LEAGUE_BY_ID } from '../../data/leagues.js'
import { useGame } from '../../state/useGame.js'
import { firstCupStage, groupTables } from '../../world/cups.js'
import { leagueRounds } from '../../world/schedule.js'
import { leagueClubIds } from '../../world/squads.js'
import { computeStandings, topScorers } from '../../world/standings.js'
import { Card, Segmented } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import CupBracket from '../components/CupBracket.jsx'
import FixtureList from '../components/FixtureList.jsx'
import GroupTable from '../components/GroupTable.jsx'
import LeagueChips from '../components/LeagueChips.jsx'
import StandingsTable from '../components/StandingsTable.jsx'
import { formatDay } from '../format.js'

const COMPS = [
  { id: 'league', name: 'ליגות' },
  { id: 'cup', name: 'גביעי מדינה' },
  { id: 'euro', name: 'ליגת האלופות' },
]
const VIEWS = [
  { id: 'table', name: 'טבלה' },
  { id: 'fixtures', name: 'מחזורים' },
  { id: 'scorers', name: 'כובשים' },
]

export default function CompetitionsScreen() {
  const { career } = useGame()
  const [comp, setComp] = useState('league')
  const [leagueId, setLeagueId] = useState(career.clubs[career.clubId].leagueId)

  return (
    <>
      <h1 className="mb-3 text-2xl font-black">תחרויות</h1>
      <Segmented label="מפעל" options={COMPS} value={comp} onChange={setComp} />
      {comp !== 'euro' && (
        <div className="mt-3">
          <LeagueChips value={leagueId} onChange={setLeagueId} />
        </div>
      )}
      <div className="mt-3">
        {comp === 'league' && <LeagueView key={leagueId} career={career} leagueId={leagueId} />}
        {comp === 'cup' && (
          <CupBracket career={career} comp="cup" leagueId={leagueId} stages={[0, 1, 2, 3].slice(firstCupStage(career.seeds[leagueId].length))} />
        )}
        {comp === 'euro' && <EuroView career={career} />}
      </div>
    </>
  )
}

function LeagueView({ career, leagueId }) {
  const [view, setView] = useState('table')
  const { ids, fixtures, table, scorers } = useMemo(() => {
    const clubIds = leagueClubIds(career, leagueId)
    const list = career.fixtures.filter((f) => f.comp === 'league' && f.leagueId === leagueId)
    return { ids: clubIds, fixtures: list, table: computeStandings(clubIds, list), scorers: topScorers(career.players, clubIds) }
  }, [career, leagueId])
  const rounds = leagueRounds(ids.length)
  const [round, setRound] = useState(() => fixtures.find((f) => !f.result)?.round ?? rounds - 1)
  const games = fixtures.filter((f) => f.round === round)

  return (
    <>
      <p className="mb-3 text-mist">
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
                <span className="num block font-bold">
                  מחזור {round + 1} מתוך {rounds}
                </span>
                <span className="num block text-sm text-mist">{formatDay(career.year, games[0].day)}</span>
              </p>
              <button type="button" aria-label="המחזור הבא" disabled={round === rounds - 1} onClick={() => setRound(round + 1)} className="grid size-12 place-items-center disabled:opacity-30">
                <ChevronLeft size={22} />
              </button>
            </div>
            <FixtureList fixtures={games} clubs={career.clubs} userClubId={career.clubId} />
          </Card>
        )}

        {view === 'scorers' &&
          (scorers.length === 0 ? (
            <p className="py-8 text-center text-mist">עוד לא שוחק מחזור. הכובשים יופיעו אחרי המשחק הראשון.</p>
          ) : (
            <>
              <p className="mb-2 text-sm text-mist">שערים בכל המפעלים העונה</p>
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
            </>
          ))}
      </div>
    </>
  )
}

function EuroView({ career }) {
  const tables = useMemo(() => groupTables(career.fixtures), [career.fixtures])
  const [part, setPart] = useState(career.fixtures.some((f) => f.comp === 'euro' && f.round === 3) ? 'knockout' : 'groups')
  return (
    <>
      <p className="mb-3 text-mist">16 קבוצות, שתי הבכירות מכל ליגה. שתיים עולות מכל בית לרבע הגמר, ומשם לפיינל-פור.</p>
      <Segmented
        label="שלב"
        value={part}
        onChange={setPart}
        options={[
          { id: 'groups', name: 'בתים' },
          { id: 'games', name: 'משחקי הבתים' },
          { id: 'knockout', name: 'נוקאאוט' },
        ]}
      />
      <div className="mt-4 space-y-4">
        {part === 'groups' && tables.map((rows, i) => <GroupTable key={i} index={i} rows={rows} clubs={career.clubs} userClubId={career.clubId} />)}
        {part === 'games' && <CupBracket career={career} comp="euro" stages={[0, 1, 2]} />}
        {part === 'knockout' && <CupBracket career={career} comp="euro" stages={[3, 4, 5]} />}
      </div>
    </>
  )
}
