import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { useGame } from '../../state/useGame.js'
import { MAX_ATTEMPTS, offerBlock } from '../../world/transfers.js'
import { formatMoney } from '../format.js'
import { Button } from './bits.jsx'
import PlayerSheet from './PlayerSheet.jsx'

const stepOf = (value) => (value >= 200000 ? 10000 : value >= 50000 ? 5000 : 1000)

// פרטי שחקן של קבוצה אחרת ומשא ומתן עליו
export default function OfferSheet({ playerId, onClose }) {
  const { career, dispatch } = useGame()
  const player = career.players[playerId]
  const club = career.clubs[player.clubId]
  const { budget } = career.clubs[career.clubId]
  const talk = career.market.talks[playerId]
  const active = talk && !talk.closedUntil ? talk : null
  const [amount, setAmount] = useState(active?.counter ?? player.value)
  const signed = player.clubId === career.clubId
  const blocked = offerBlock(career, player)
  const step = stepOf(player.value)
  const change = (delta) => setAmount(Math.max(step, amount + delta))
  const offer = (value) => dispatch({ type: 'MAKE_OFFER', playerId, amount: value })

  return (
    <PlayerSheet player={player} onClose={onClose}>
      <section aria-live="polite" className="mt-5 border-t border-line pt-4">
        {signed ? (
          <>
            <p className="text-lg font-bold text-kelp">{player.name} חתם אצלך!</p>
            <p className="mt-1 text-mist">הוא מחכה מחוץ ל-13. אפשר לשבץ אותו במסך הסגל.</p>
            <Button className="mt-3 w-full" onClick={onClose}>
              סגירה
            </Button>
          </>
        ) : (
          <>
            <p className="mb-3 flex justify-between gap-2 text-sm text-mist">
              <span>{club.name}</span>
              <span className="num">בקופה: {formatMoney(budget)}</span>
            </p>
            {blocked ? (
              <p className="rounded-xl bg-raised px-4 py-3">{blocked}.</p>
            ) : (
              <>
                {active && (
                  <p className="mb-3 rounded-xl bg-raised px-4 py-3">
                    {active.counter ? (
                      <>
                        {club.short} דורשת <b className="num text-buoy">{formatMoney(active.counter)}</b>.
                      </>
                    ) : (
                      <>ההצעה על {formatMoney(active.lastOffer)} נדחתה, היא נמוכה מדי.</>
                    )}{' '}
                    {active.attempts === MAX_ATTEMPTS - 1 ? 'נשאר ניסיון אחרון.' : `נשארו ${MAX_ATTEMPTS - active.attempts} ניסיונות.`}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <button type="button" aria-label="הורדת הסכום" onClick={() => change(-step)} className="grid size-12 place-items-center rounded-xl bg-raised">
                    <Minus size={20} />
                  </button>
                  <output className="num flex-1 text-center text-2xl font-black">{formatMoney(amount)}</output>
                  <button type="button" aria-label="העלאת הסכום" onClick={() => change(step)} className="grid size-12 place-items-center rounded-xl bg-raised">
                    <Plus size={20} />
                  </button>
                </div>
                <Button variant="primary" className="mt-3 w-full" disabled={amount > budget} onClick={() => offer(amount)}>
                  {amount > budget ? 'אין מספיק כסף בקופה' : 'הגשת הצעה'}
                </Button>
                {active?.counter && active.counter <= budget && active.counter !== amount && (
                  <Button className="mt-2 w-full" onClick={() => offer(active.counter)}>
                    לקבל את הדרישה: {formatMoney(active.counter)}
                  </Button>
                )}
              </>
            )}
          </>
        )}
      </section>
    </PlayerSheet>
  )
}
