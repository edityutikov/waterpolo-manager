import { Lock } from 'lucide-react'
import { LEDGER_LABELS } from '../../../data/labels.js'
import { useGame } from '../../../state/useGame.js'
import { facilityBill } from '../../../world/facilities.js'
import { WAGE_RATE, committedWages, nextWages, payroll, spendable, totalsByType, wageCapRange } from '../../../world/finance.js'
import { boardRuns } from '../../../world/manager.js'
import { sponsorsOf } from '../../../world/sponsors.js'
import { staffBill } from '../../../world/staff.js'
import { Button, Card, Column, Columns, Meter, SectionTitle } from '../../components/bits.jsx'
import ManagerCard from '../../components/ManagerCard.jsx'
import { formatDay, formatMoney } from '../../format.js'

const Amount = ({ value, className = '' }) => (
  <span className={`num font-bold ${value < 0 ? 'text-rope' : value > 0 ? 'text-kelp' : 'text-mist'} ${className}`}>{formatMoney(value, { plus: true })}</span>
)

export default function BudgetView({ onView }) {
  const { career, dispatch } = useGame()
  const manager = boardRuns(career)
  const { opening, ledger, transferBudget, wageCap } = career.finance
  const club = career.clubs[career.clubId]
  const totals = totalsByType(ledger)
  const sponsors = sponsorsOf(career)
  const main = sponsors.main?.base ?? 0
  const kit = sponsors.kit?.base ?? 0
  const wages = payroll(career)
  const committed = committedWages(career)
  const staff = staffBill(career)
  const upkeep = facilityBill(career)
  const available = spendable(career)
  const range = wageCapRange(career)

  return (
    <Columns>
      <Column>
        <Card>
          <p className="text-mist">קופה כללית (יתרת המועדון)</p>
          <p className={`num text-3xl leading-tight font-black ${club.budget < 0 ? 'text-rope' : 'text-buoy'}`}>{formatMoney(club.budget)}</p>
          {club.budget < 0 && <p className="mt-2 text-rope">הקופה במינוס. אי אפשר לקנות שחקנים עד שהיא תחזור לפלוס.</p>}
          <p className="num mt-1 text-sm text-mist">בפתיחת העונה: {formatMoney(opening)}</p>
        </Card>

        <div className="mt-2 grid grid-cols-2 gap-2">
          <Card>
            <p className="text-sm text-mist">תקציב העברות</p>
            <p className="num text-xl leading-tight font-black">{formatMoney(transferBudget)}</p>
            {available < transferBudget && <p className="num text-xs text-buoy">זמין עכשיו לפי הקופה: {formatMoney(available)}</p>}
          </Card>
          <Card>
            <p className="text-sm text-mist">תקציב משכורות (לשבוע)</p>
            <p className="num text-xl leading-tight font-black">{formatMoney(wages)}</p>
            <p className="num text-xs text-mist">מתוך תקרה של {formatMoney(wageCap)}</p>
            <Meter value={(100 * committed) / Math.max(1, wageCap)} tone={committed > wageCap ? 'bg-rope' : 'bg-aqua'} className="mt-1" />
            {committed !== wages && <p className="num mt-1 text-xs text-mist">אחרי ההעברות הממתינות: {formatMoney(committed)}</p>}
            <p className="num mt-1 text-xs text-mist">חתום לעונה הבאה: {formatMoney(nextWages(career))}</p>
          </Card>
        </div>

        {manager ? (
          <Card className="mt-2">
            <p className="flex items-center gap-2 font-bold">
              <Lock size={16} aria-hidden="true" />
              <span className="num">
                להעברות {formatMoney(transferBudget)}, תקרת שכר {formatMoney(wageCap)}
              </span>
            </p>
            <p className="text-sm text-mist">את שני התקציבים קובעת ההנהלה.</p>
            <Button className="mt-2 w-full text-sm" onClick={() => onView('board')}>
              לבקשות להנהלה
            </Button>
          </Card>
        ) : (
          <>
            <SectionTitle>המרה בין התקציבים</SectionTitle>
            <Card>
              <label htmlFor="wage-cap" className="flex justify-between gap-2 text-sm">
                <span className="num">להעברות: {formatMoney(transferBudget)}</span>
                <span className="num">תקרת שכר: {formatMoney(wageCap)}</span>
              </label>
              {/* RTL: גרירה שמאלה מגדילה את תקרת השכר, לכיוון הכיתוב שלה */}
              <input
                id="wage-cap"
                type="range"
                min={range.min}
                max={range.max}
                step={10}
                value={wageCap}
                disabled={range.min >= range.max}
                onChange={(e) => dispatch({ type: 'SET_WAGE_CAP', wageCap: Number(e.target.value) })}
                className="mt-2 h-11 w-full accent-buoy disabled:opacity-45"
              />
              <p className="num text-xs text-mist">
                1 לשבוע בתקרה שווה {WAGE_RATE} בתקציב ההעברות (שכר של עונה). אי אפשר לרדת מתחת לשכר שכבר התחייבת אליו, ולא לעבור את מה שהקופה מכסה.
              </p>
            </Card>
          </>
        )}

        <SectionTitle>בכל שבוע</SectionTitle>
        <Card>
          <dl className="space-y-1">
            {[
              ['ספונסר ראשי', main],
              ['ספונסר משני', kit],
              ['משכורות שחקנים', -wages],
              ['שכר צוות', -staff],
              ['אחזקת מתקנים', -upkeep],
              ['מאזן קבוע', main + kit - wages - staff - upkeep],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between">
                <dt>{label}</dt>
                <dd>
                  <Amount value={value} />
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm text-mist">משחקי בית ומענקים מתווספים לזה. שכר הצוות ואחזקת המתקנים יורדים מהקופה הכללית, ולא נספרים בתקרת השכר של השחקנים.</p>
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

        {!manager && (
          <div className="mt-3">
            <ManagerCard />
          </div>
        )}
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
                        {formatDay(e.date)}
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
  )
}
