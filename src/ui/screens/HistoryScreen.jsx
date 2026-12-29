import { useGame } from '../../state/useGame.js'
import { seasonLabel } from '../../world/calendar.js'
import { COMP_NAMES } from '../../world/cups.js'
import { Card, Column, Columns, Empty, Page } from '../components/bits.jsx'
import { formatMoney } from '../format.js'

const TITLES = { league: 'אליפות', cup: 'גביע המדינה', euro: 'ליגת האלופות' }

export default function HistoryScreen({ onBack }) {
  const { career } = useGame()
  const { history, clubs } = career
  const won = (key) => history.filter((h) => h.titles.includes(key)).length

  return (
    <Page title="היסטוריה ותארים" onBack={onBack}>
      <Columns className="grid-cols-[1fr_2.4fr]">
        <Column>
          <ul className="space-y-2">
            {Object.entries(TITLES).map(([key, name]) => (
              <li key={key} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-2">
                <span className={`num w-8 text-center text-4xl font-black ${won(key) ? 'text-buoy' : 'text-mist'}`}>{won(key)}</span>
                <span className="text-mist">{name}</span>
              </li>
            ))}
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
                    <h2 className="num flex items-baseline justify-between text-lg font-bold">
                      {seasonLabel(h.year)}
                      <span className={h.titles.includes('league') ? 'text-buoy' : ''}>{h.titles.includes('league') ? 'אלופה, ' : ''}מקום {h.position} בעונה הסדירה</span>
                    </h2>
                    <p className="num text-sm text-mist">
                      {h.won} ניצחונות, {h.drawn} תיקו, {h.lost} הפסדים, {h.points} נקודות
                    </p>
                    <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                      {[
                        // בעונות מגרסה 7 ומטה לא היה פלייאוף
                        ...(h.playoff === undefined ? [] : [[COMP_NAMES.playoff, h.playoff ?? 'לא העפילה']]),
                        [COMP_NAMES.cup, h.cup ?? 'לא שיחקה'],
                        [COMP_NAMES.euro, h.euro ?? 'לא השתתפה'],
                        ['אלופת הליגה', clubs[h.champions.league].short],
                        ['אלופת אירופה', clubs[h.champions.euro].short],
                        ['מלך השערים', h.scorer ? `${h.scorer.name} (${h.scorer.goals})` : 'אין'],
                        ['מענקים', formatMoney(h.prizes)],
                      ].map(([label, value]) => (
                        <div key={label} className="flex justify-between gap-3">
                          <dt className="text-mist">{label}</dt>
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
    </Page>
  )
}
