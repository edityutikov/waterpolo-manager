import { useState } from 'react'
import { useGame } from '../../state/useGame.js'
import { seasonLabel } from '../../world/calendar.js'
import { COMP_NAMES } from '../../world/cups.js'
import { clubRecords, leagueRecords } from '../../world/records.js'
import AwardList from '../components/AwardList.jsx'
import { Card, Column, Columns, Empty, Page, SectionTitle, Segmented } from '../components/bits.jsx'
import Trophy from '../components/Trophy.jsx'
import { formatMoney, isolate } from '../format.js'

const TITLES = { league: 'אליפות', cup: 'גביע המדינה', euro: 'ליגת האלופות' }
const VIEWS = [
  { id: 'cabinet', name: 'ארון תארים' },
  { id: 'records', name: 'שיאים' },
  { id: 'awards', name: 'פרסים' },
]

export default function HistoryScreen({ onBack }) {
  const { career } = useGame()
  const [view, setView] = useState('cabinet')
  return (
    <Page title="היסטוריה ותארים" onBack={onBack} tabs={<Segmented compact label="היסטוריה" options={VIEWS} value={view} onChange={setView} />}>
      {view === 'cabinet' && <Cabinet career={career} />}
      {view === 'records' && <Records career={career} />}
      {view === 'awards' && <Awards career={career} />}
    </Page>
  )
}

function Cabinet({ career }) {
  const { history, clubs } = career
  return (
    <Columns className="grid-cols-[1fr_1.7fr]">
      <Column>
        <ul className="space-y-2">
          {Object.entries(TITLES).map(([key, name]) => {
            const years = history.filter((h) => h.titles.includes(key)).map((h) => seasonLabel(h.year))
            return (
              <li key={key} className="flex items-center gap-3 rounded-2xl bg-surface px-3 py-2">
                <Trophy type={key} won={years.length > 0} />
                <div className="min-w-0 flex-1">
                  <h2 className="flex items-baseline justify-between gap-2 leading-tight font-bold">
                    {name}
                    <span className={`num text-3xl font-black ${years.length ? 'text-buoy' : 'text-mist'}`}>{years.length}</span>
                  </h2>
                  <p className="num text-xs text-mist">{years.length ? years.join(', ') : 'עוד לא זכיתם'}</p>
                </div>
              </li>
            )
          })}
        </ul>
      </Column>
      <Column>
        {history.length === 0 ? (
          <Empty>העונות שלך יירשמו כאן. הראשונה תופיע בסיום העונה הנוכחית.</Empty>
        ) : (
          <ul className="space-y-2">
            {[...history].reverse().map((h) => (
              <li key={h.year}>
                <Card>
                  <h2 className="num flex items-center justify-between gap-2 text-lg leading-tight font-bold">
                    {seasonLabel(h.year)}
                    <span className={`flex items-center gap-1 ${h.titles.includes('league') ? 'text-buoy' : ''}`}>
                      {h.titles.map((key) => (
                        <Trophy key={key} type={key} className="size-6" />
                      ))}
                      {h.titles.includes('league') ? 'אלופה, ' : ''}מקום {h.position} בעונה הסדירה
                    </span>
                  </h2>
                  <p className="num text-sm text-mist">
                    {h.won} ניצחונות, {h.drawn} תיקו, {h.lost} הפסדים, {h.points} נקודות
                  </p>
                  <dl className="mt-1.5 grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                    {[
                      // בעונות מגרסה 7 ומטה לא היה פלייאוף
                      ...(h.playoff === undefined ? [] : [[COMP_NAMES.playoff, h.playoff ?? 'לא העפילה']]),
                      [COMP_NAMES.cup, h.cup ?? 'לא שיחקה'],
                      [COMP_NAMES.euro, h.euro ?? 'לא השתתפה'],
                      ['אלופת הליגה', clubs[h.champions.league].short],
                      ['אלופת אירופה', clubs[h.champions.euro].short],
                      ['מענקים', formatMoney(h.prizes)],
                    ].map(([label, value]) => (
                      <div key={label} className="flex justify-between gap-3">
                        <dt className="shrink-0 text-mist">{label}</dt>
                        <dd className={`num truncate font-semibold ${value === 'זוכה' ? 'text-buoy' : ''}`}>{value}</dd>
                      </div>
                    ))}
                  </dl>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </Column>
    </Columns>
  )
}

// שיא אחד: מה, מי והמספר. ריק = עוד לא נקבע.
const Record = ({ label, value, name, note }) => (
  <li className="flex items-center gap-3 border-t border-line px-3 py-1.5 first:border-t-0">
    <div className="min-w-0 flex-1 leading-tight">
      <h3 className="text-xs font-bold text-aqua">{label}</h3>
      <p className={`truncate text-sm ${value ? 'font-bold' : 'text-mist'}`}>{value ? name : 'עוד לא נקבע'}</p>
      {value && note && <p className="num truncate text-xs text-mist">{note}</p>}
    </div>
    {value && <span className="num shrink-0 text-2xl font-black text-buoy">{value}</span>}
  </li>
)

const score = (w) => w && `\u2066${w.gf}\u2013${w.ga}\u2069`

function Records({ career }) {
  const { clubs, legends } = career
  const short = (id) => isolate(clubs[id].short)
  const club = clubRecords(career)
  const league = leagueRecords(career)
  const where = (w) => w && `${COMP_NAMES[w.comp]}, ${seasonLabel(w.year)}`
  const { champions } = league
  return (
    <Columns>
      <Column>
        <SectionTitle>שיאי המועדון</SectionTitle>
        <Card flush>
          <ul>
            <Record label="מלך השערים בכל הזמנים" value={club.scorer?.goals} name={club.scorer?.name} note={club.scorer && `${club.scorer.apps} הופעות`} />
            <Record label="הכי הרבה הופעות" value={club.apps?.apps} name={club.apps?.name} />
            <Record label="הכי הרבה שערים בעונה" value={club.goals?.goals} name={club.goals?.name} note={club.goals && seasonLabel(club.goals.year)} />
            <Record label="הניצחון הגדול ביותר" value={score(club.win)} name={club.win && `מול ${isolate(clubs[club.win.loser].name)}`} note={where(club.win)} />
            <Record label="רצף הניצחונות הארוך ביותר" value={club.streak.best} name={club.streak.best === 1 ? 'ניצחון אחד' : `${club.streak.best} ניצחונות ברצף`} note={club.streak.year && seasonLabel(club.streak.year)} />
          </ul>
        </Card>
        {Object.keys(legends).length > 0 && <p className="mt-1.5 text-xs text-mist">רק משחקים רשמיים של הבוגרים, מאז תחילת הרישום.</p>}
      </Column>
      <Column>
        <SectionTitle>שיאי הליגה</SectionTitle>
        <Card flush>
          <ul>
            <Record label="הכי הרבה אליפויות" value={champions?.count} name={champions?.clubIds.map(short).join(', ')} />
            <Record label="הכי הרבה שערים בעונה" value={league.goals?.goals} name={league.goals?.name} note={league.goals && `${short(league.goals.clubId)}, ${seasonLabel(league.goals.year)}`} />
            <Record label="הניצחון הגדול ביותר" value={score(league.leagueWin)} name={league.leagueWin && `${short(league.leagueWin.winner)} מול ${short(league.leagueWin.loser)}`} note={where(league.leagueWin)} />
          </ul>
        </Card>
      </Column>
    </Columns>
  )
}

function Awards({ career }) {
  const seasons = [...career.history].reverse()
  if (!seasons.length) return <Empty>הפרסים מחולקים בסיום כל עונה: שחקן העונה, שוער העונה, תגלית העונה ומלך השערים.</Empty>
  return (
    <Column className="flex-1">
      <ul className="space-y-3">
        {seasons.map((h) => (
          <li key={h.year}>
            <h2 className="num mb-1.5 font-bold">{seasonLabel(h.year)}</h2>
            {h.awards?.length ? (
              <AwardList awards={h.awards} className="grid-cols-3" />
            ) : (
              // עונות מלפני גרסה 1.7: נשמר רק מלך השערים
              <p className="num rounded-xl bg-surface px-3 py-2 text-sm text-mist">
                מלך השערים: {h.scorer ? `${h.scorer.name}, ${isolate(career.clubs[h.scorer.clubId].short)}, ${h.scorer.goals} שערים` : 'אין'}. שאר הפרסים עוד לא חולקו בעונה הזאת.
              </p>
            )}
          </li>
        ))}
      </ul>
    </Column>
  )
}
