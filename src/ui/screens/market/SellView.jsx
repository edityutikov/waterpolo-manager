import { useState } from 'react'
import { useGame } from '../../../state/useGame.js'
import { isWindowOpen } from '../../../world/calendar.js'
import { loanOutBlock } from '../../../world/loans.js'
import { MIN_FIELD, MIN_KEEPERS, squadOf } from '../../../world/squads.js'
import { buyerBlock, marketValue, pendingDeal, sellBlock } from '../../../world/transfers.js'
import { Button, Card, Column, Empty } from '../../components/bits.jsx'
import ClubBadge from '../../components/ClubBadge.jsx'
import { CaptainWarning } from '../../components/ContractCard.jsx'
import PlayerCard from '../../components/PlayerCard.jsx'
import PlayerRow from '../../components/PlayerRow.jsx'
import { formatMoney } from '../../format.js'

const Toggle = ({ on, disabled, label, onClick, children }) => (
  <button
    type="button"
    disabled={disabled}
    aria-pressed={on}
    aria-label={label}
    onClick={onClick}
    className={`min-h-11 w-14 shrink-0 rounded-xl text-sm font-semibold disabled:opacity-45 ${on ? 'bg-buoy text-deep' : 'bg-raised'}`}
  >
    {children}
  </button>
)

export default function SellView() {
  const { career, dispatch } = useGame()
  const [openId, setOpenId] = useState(null)
  const { offers, listed, loanListed } = career.market
  // מי שאצלי בהשאלה לא שלי, ולכן לא מופיע כאן
  const squad = squadOf(career, career.clubId)
    .filter((p) => !p.loan)
    .sort((a, b) => marketValue(career, b) - marketValue(career, a))
  const details = squad.find((p) => p.id === openId)
  const loanBlocked = details && loanOutBlock(career, details)

  return (
    <>
      <Column>
        <p className="mb-2 text-xs text-mist">
          הצעות מגיעות בסוף כל שבוע, על מי שסימנת למכירה או להשאלה. בסגל חייבים להישאר {MIN_KEEPERS} שוערים ו-{MIN_FIELD} שחקני שדה.
          {!isWindowOpen(career) && ' החלון סגור: שחקן שתמכור יישאר עד החלון הבא, והכסף ייכנס כשיעזוב.'}
        </p>
        <Card flush>
          <ul>
            {squad.map((p) => {
              const on = listed.includes(p.id)
              const lent = loanListed.includes(p.id)
              const sold = Boolean(pendingDeal(career, p.id))
              const noLoan = lent ? null : loanOutBlock(career, p)
              return (
                <PlayerRow
                  key={p.id}
                  player={p}
                  badge={<span className="num shrink-0 text-xs font-semibold">{sold ? 'סוכם' : formatMoney(marketValue(career, p))}</span>}
                  selected={openId === p.id}
                  onClick={() => setOpenId(p.id)}
                  action={
                    <span className="me-2 flex shrink-0 gap-1">
                      <Toggle
                        on={on}
                        disabled={sold}
                        label={`${on ? 'הסרה מרשימת המכירה' : 'הוספה לרשימת המכירה'}: ${p.name}`}
                        onClick={() => dispatch({ type: 'TOGGLE_LISTED', playerId: p.id })}
                      >
                        מכירה
                      </Toggle>
                      <Toggle
                        on={lent}
                        disabled={sold || Boolean(noLoan)}
                        label={`${lent ? 'הסרה מרשימת ההשאלה' : 'הוספה לרשימת ההשאלה'}: ${p.name}${noLoan ? `. ${noLoan}` : ''}`}
                        onClick={() => dispatch({ type: 'TOGGLE_LOAN_LISTED', playerId: p.id })}
                      >
                        השאלה
                      </Toggle>
                    </span>
                  }
                />
              )
            })}
          </ul>
        </Card>
      </Column>
      <Column>
        {offers.length > 0 && (
          <ul className="mb-3 space-y-2">
            {offers.map((o) => {
              const p = career.players[o.playerId]
              const buyer = career.clubs[o.clubId]
              const short = sellBlock(career, p)
              const blocked = short ? `${short}. צרף מחליף כדי לקבל את ההצעה` : buyerBlock(career, o)
              return (
                <li key={o.id} className="rounded-2xl bg-surface p-3 ring-1 ring-buoy">
                  <p className="flex items-center gap-2">
                    <ClubBadge club={buyer} size={28} />
                    <span className="min-w-0">
                      <b>{buyer.name}</b> רוצה את <b>{p.name}</b>
                    </span>
                  </p>
                  <p className="num mt-2">
                    <b className="text-xl text-buoy">{formatMoney(o.amount)}</b> <span className="text-sm text-mist">השווי: {formatMoney(marketValue(career, p))}</span>
                  </p>
                  {blocked && <p className="mt-2 text-sm text-rope">{blocked}.</p>}
                  <CaptainWarning player={p} />
                  <div className="mt-2 flex gap-2">
                    <Button
                      variant="primary"
                      className="flex-1"
                      disabled={Boolean(blocked)}
                      onClick={() => dispatch({ type: 'ANSWER_OFFER', offerId: o.id, accept: true })}
                    >
                      למכור
                    </Button>
                    <Button className="flex-1" onClick={() => dispatch({ type: 'ANSWER_OFFER', offerId: o.id, accept: false })}>
                      לדחות
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {details ? (
          <>
            {loanBlocked && <p className="mb-2 rounded-xl bg-raised px-3 py-1.5 text-sm text-mist">להשאלה: {loanBlocked}.</p>}
            <PlayerCard key={details.id} player={details} />
          </>
        ) : (
          offers.length === 0 && <Empty>אין הצעות כרגע. סמן שחקנים למכירה, או בחר שחקן כדי לראות את הכרטיס שלו.</Empty>
        )}
      </Column>
    </>
  )
}
