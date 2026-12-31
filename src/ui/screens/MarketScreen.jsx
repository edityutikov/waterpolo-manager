import { useGame } from '../../state/useGame.js'
import { committedWages, spendable } from '../../world/finance.js'
import { SQUAD_MAX, futureSquadOf } from '../../world/squads.js'
import { Columns, Page, Segmented } from '../components/bits.jsx'
import { ForeignCount, WindowStatus } from '../components/transferBits.jsx'
import { formatMoney } from '../format.js'
import BuyView from './market/BuyView.jsx'
import LoansView from './market/LoansView.jsx'
import PendingView from './market/PendingView.jsx'
import SellView from './market/SellView.jsx'
import WatchView from './market/WatchView.jsx'

const VIEWS = { buy: BuyView, sell: SellView, loans: LoansView, watch: WatchView, pending: PendingView }

// playerId (אופציונלי): שחקן שהגענו להגיש עליו הצעה, והכרטיס שלו פתוח מההתחלה
export default function MarketScreen({ playerId = null, view, onView }) {
  const { career } = useGame()
  const { offers, loanOffers, pending } = career.market
  const size = futureSquadOf(career, career.clubId).length
  const View = VIEWS[view]
  const tab = (id, name, count = 0) => ({ id, name: count ? `${name} (${count})` : name })

  return (
    <Page
      title="העברות"
      tabs={
        <Segmented
          compact
          label="העברות"
          value={view}
          onChange={onView}
          options={[
            tab('buy', 'קנייה'),
            tab('sell', 'מכירה', offers.length),
            tab('loans', 'השאלות', loanOffers.length),
            tab('watch', 'מעקב', Object.keys(career.shortlist).length),
            tab('pending', 'ממתינות', pending.length),
          ]}
        />
      }
      actions={
        <p className="min-w-0 flex-1 text-sm text-mist">
          <WindowStatus short />
        </p>
      }
    >
      <p className="flex shrink-0 flex-wrap items-center gap-x-4 text-sm text-mist">
        <span className="num whitespace-nowrap">
          להעברות: <b className="text-foam">{formatMoney(spendable(career))}</b>
        </span>
        <span className="num whitespace-nowrap">
          שכר: <b className="text-foam">{formatMoney(committedWages(career))}</b> מתוך {formatMoney(career.finance.wageCap)}
        </span>
        <span className="num whitespace-nowrap">
          סגל: <b className="text-foam">{`\u2066${size}/${SQUAD_MAX}\u2069`}</b>
        </span>
        <ForeignCount />
      </p>
      <Columns className="grid-cols-[1.15fr_1fr]">
        <View playerId={playerId} />
      </Columns>
    </Page>
  )
}
