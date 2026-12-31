import { useGame } from '../../state/useGame.js'
import { formatMoney } from '../format.js'
import { Card } from './bits.jsx'
import { MoveTag } from './transferBits.jsx'

// ההעברות שסוכמו ומחכות לחלון הבא, וקדם-חוזים שמחכים לעונה הבאה. onSelect אופציונלי: לחיצה פותחת כרטיס שחקן.
export default function PendingList({ onSelect, selectedId }) {
  const { career } = useGame()
  const Row = onSelect ? 'button' : 'div'
  return (
    <Card flush>
      <ul>
        {career.market.pending.map((deal) => {
          const incoming = deal.to === career.clubId
          const other = career.clubs[incoming ? deal.from : deal.to]
          const p = career.players[deal.playerId]
          const here = incoming && p.loan && p.clubId === career.clubId
          return (
            <li key={deal.playerId} className={`border-t border-line first:border-t-0 ${selectedId === deal.playerId ? 'bg-raised' : ''}`}>
              <Row {...(onSelect && { type: 'button', onClick: () => onSelect(deal.playerId) })} className="flex min-h-12 w-full items-center gap-2 px-3 py-1 text-start">
                <span className="min-w-0 flex-1">
                  <span className="block truncate leading-tight font-bold">{p.name}</span>
                  <span className="num block truncate text-xs text-mist">
                    {incoming ? 'מ' : 'ל'}
                    {other.short}, {deal.free ? `בחינם, ${formatMoney(deal.salary)} לשבוע` : formatMoney(deal.fee)}
                    {here && ', כבר אצלך בהשאלה'}
                  </span>
                </span>
                <MoveTag playerId={deal.playerId} />
              </Row>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
