import { LEDGER_LABELS } from '../../data/labels.js'
import { useGame } from '../../state/useGame.js'
import { totalsByType, wageBill, weeklySponsor } from '../../world/finance.js'
import { squadOf } from '../../world/squads.js'
import { Card, Column, Columns, Page, SectionTitle } from '../components/bits.jsx'
import { formatDay, formatMoney } from '../format.js'

const Amount = ({ value, className = '' }) => (
  <span className={`num font-bold ${value < 0 ? 'text-rope' : value > 0 ? 'text-kelp' : 'text-mist'} ${className}`}>{formatMoney(value, { plus: true })}</span>
)

export default function FinanceScreen() {
  const { career } = useGame()
  const { opening, ledger } = career.finance
  const club = career.clubs[career.clubId]
  const totals = totalsByType(ledger)
  const sponsor = weeklySponsor(club)
  const wages = wageBill(squadOf(career, club.id))

  return (
    <Page title="כספים">
      <Columns>
        <Column>
          <Card>
            <p className="text-mist">בקופה</p>
            <p className={`num text-3xl leading-tight font-black ${club.budget < 0 ? 'text-rope' : 'text-buoy'}`}>{formatMoney(club.budget)}</p>
            {club.budget < 0 && <p className="mt-2 text-rope">הקופה במינוס. אי אפשר לקנות שחקנים עד שהיא תחזור לפלוס.</p>}
            <p className="num mt-1 text-sm text-mist">בפתיחת העונה: {formatMoney(opening)}</p>
          </Card>

          <SectionTitle>בכל שבוע</SectionTitle>
          <Card>
            <dl className="space-y-1">
              {[
                ['חסויות', sponsor],
                ['משכורות', -wages],
                ['מאזן קבוע', sponsor - wages],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between">
                  <dt>{label}</dt>
                  <dd>
                    <Amount value={value} />
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-mist">משחקי בית ומענקים מתווספים לזה.</p>
          </Card>

          <SectionTitle>סיכום העונה</SectionTitle>
          <Card>
            <dl className="space-y-1">
              {Object.entries(LEDGER_LABELS).map(([type, label]) => (
                <div key={type} className="flex justify-between">
                  <dt>{label}</dt>
                  <dd>
                    <Amount value={totals[type] ?? 0} />
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        </Column>
        <Column>
          <SectionTitle>תנועות אחרונות</SectionTitle>
          {ledger.length === 0 ? (
            <p className="text-mist">עוד אין תנועות העונה.</p>
          ) : (
            <Card flush>
              <ul>
                {ledger
                  .slice(-25)
                  .reverse()
                  .map((e, i) => (
                    <li key={ledger.length - i} className="flex min-h-11 items-center gap-3 border-t border-line px-3 py-1 first:border-t-0">
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{LEDGER_LABELS[e.type]}</span>
                        <span className="num block truncate text-sm text-mist">
                          {formatDay(career.year, e.day)}
                          {e.note && `, ${e.note}`}
                        </span>
                      </span>
                      <Amount value={e.amount} />
                    </li>
                  ))}
              </ul>
            </Card>
          )}
        </Column>
      </Columns>
    </Page>
  )
}
