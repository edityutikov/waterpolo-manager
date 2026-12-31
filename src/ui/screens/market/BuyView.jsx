import { useMemo, useState } from 'react'
import { useGame } from '../../../state/useGame.js'
import { bosmanDate, isBosmanOpen, isWindowOpen } from '../../../world/calendar.js'
import { askingTerms } from '../../../world/contracts.js'
import { loanAsk, loanAvailable } from '../../../world/loans.js'
import { marketValue, searchPlayers } from '../../../world/transfers.js'
import { Button, Card, Column, Empty, Segmented } from '../../components/bits.jsx'
import OfferCard from '../../components/OfferCard.jsx'
import PlayerFilters from '../../components/PlayerFilters.jsx'
import PlayerRow from '../../components/PlayerRow.jsx'
import { Tag } from '../../components/transferBits.jsx'
import { formatDay, formatMoney } from '../../format.js'

const PAGE = 30
const NO_FILTERS = { pool: '', leagueId: '', position: '', maxAge: '', minOverall: '', maxValue: '', sort: 'overall', onlyInterested: true }
const Price = ({ children }) => <span className="num block text-xs text-mist">{children}</span>

function poolText(career, pool) {
  if (pool === 'free') return 'שחקנים בלי קבוצה. מצטרפים מיד, גם כשהחלון סגור. ככל שהם מחכים הדרישה יורדת, וגם כושר המשחק. ״ליגה״ כאן היא לפי הלאום.'
  if (pool === 'loan') {
    return isWindowOpen(career) ? 'אפשר לקחת אותם בהשאלה עד סוף העונה. המחיר הוא דמי ההשאלה כשכל השכר עליך.' : 'החלון סגור, ואין השאלות עד שייפתח.'
  }
  return isBosmanOpen(career)
    ? 'שחקנים בעונתם האחרונה: אפשר לסכם איתם עכשיו קדם-חוזה, והם יצטרפו בחינם בקיץ.'
    : `שחקנים בעונתם האחרונה. עכשיו הם נמכרים בהנחה, ומ-${formatDay(bosmanDate(career.calendar))} אפשר להחתים אותם בחינם לעונה הבאה.`
}

export default function BuyView({ playerId }) {
  const { career } = useGame()
  const [filters, setFilters] = useState(NO_FILTERS)
  const [shown, setShown] = useState(PAGE)
  const [openId, setOpenId] = useState(playerId)
  const list = useMemo(() => searchPlayers(career, filters), [career, filters])
  const { pool } = filters
  const rows = useMemo(() => list.slice(0, shown), [list, shown])
  // תג "להשאלה" במאגרים האחרים. מחושב רק לשורות שמוצגות.
  const loanable = useMemo(() => new Set(pool === '' || pool === 'bosman' ? rows.filter((p) => loanAvailable(career, p)).map((p) => p.id) : []), [career, rows, pool])
  // בשוק החופשיים אין מחיר, ולכן מוצג השכר שהשחקן מבקש
  const price = (p) => {
    if (!p.clubId) {
      const { years, salaryFor } = askingTerms(career, p)
      return `${formatMoney(salaryFor(years))} לשבוע`
    }
    if (pool === 'loan') {
      const fee = loanAsk(career, p, 100)
      return fee ? formatMoney(fee) : 'חינם'
    }
    return pool === 'bosman' && isBosmanOpen(career) ? 'חינם בקיץ' : formatMoney(marketValue(career, p))
  }

  return (
    <>
      <Column>
        <div className="mb-1.5">
          <Segmented
            compact
            label="מאגר"
            value={pool}
            onChange={(id) => {
              setFilters({ ...filters, pool: id })
              setShown(PAGE)
              setOpenId(null)
            }}
            options={[
              { id: '', name: 'כל הקבוצות' },
              { id: 'bosman', name: 'מסיימי חוזה' },
              { id: 'free', name: `חופשיים (${Object.keys(career.freeAgents).length})` },
              { id: 'loan', name: 'להשאלה' },
            ]}
          />
        </div>
        {pool && <p className="mb-1.5 text-xs text-mist">{poolText(career, pool)}</p>}
        <PlayerFilters
          value={filters}
          onChange={(next) => {
            setFilters(next)
            setShown(PAGE)
          }}
        />
        <p className="num mb-1.5 text-sm text-mist">{list.length === 0 ? 'אין שחקנים שמתאימים לסינון. נסה להרחיב אותו.' : `נמצאו ${list.length} שחקנים`}</p>
        {list.length > 0 && (
          <Card flush>
            <ul>
              {rows.map((p) => (
                <PlayerRow
                  key={p.id}
                  player={p}
                  club={career.clubs[p.clubId]}
                  detail={career.clubs[p.clubId]?.short}
                  badge={loanable.has(p.id) && <Tag tone="bg-deep text-aqua px-1! text-[0.6875rem]!">להשאלה</Tag>}
                  selected={openId === p.id}
                  onClick={() => setOpenId(p.id)}
                  side={<Price>{price(p)}</Price>}
                />
              ))}
            </ul>
          </Card>
        )}
        {list.length > shown && (
          <Button className="mt-3 w-full" onClick={() => setShown(shown + PAGE)}>
            עוד שחקנים
          </Button>
        )}
      </Column>
      <Column key={openId}>
        {openId ? <OfferCard playerId={openId} way={pool === 'loan' ? 'loan' : undefined} /> : <Empty>בחר שחקן מהרשימה כדי לראות את הכרטיס שלו ולהגיש הצעה</Empty>}
      </Column>
    </>
  )
}
