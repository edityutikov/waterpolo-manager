import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { useGame } from '../../state/useGame.js'
import { BOSMAN_DAY, isWindowOpen } from '../../world/calendar.js'
import { committedWages, spendable } from '../../world/finance.js'
import { isLastSeason } from '../../world/players.js'
import { MAX_ATTEMPTS, askingEstimate, marketValue, moveTerms, offerBlock, pendingDeal } from '../../world/transfers.js'
import { formatMoney } from '../format.js'
import { Button, Segmented } from './bits.jsx'
import ContractCard from './ContractCard.jsx'
import PlayerCard from './PlayerCard.jsx'

const stepOf = (value) => (value >= 200000 ? 10000 : value >= 50000 ? 5000 : 1000)

// שחקן חופשי, או שחקן של קבוצה אחרת: הכרטיס שלו ומשא ומתן עליו
export default function OfferCard({ playerId }) {
  const { career } = useGame()
  const free = career.freeAgents[playerId]
  if (free) {
    return (
      <PlayerCard player={free}>
        <ContractCard player={free} />
      </PlayerCard>
    )
  }
  return career.players[playerId] ? <Purchase playerId={playerId} /> : null
}

// בעונה האחרונה יש שתי דרכים: רכישה מהקבוצה שלו עכשיו, או קדם-חוזה בחינם לעונה הבאה
const WAYS = [
  { id: 'buy', name: 'רכישה עכשיו' },
  { id: 'free', name: 'חינם בקיץ' },
]

function Purchase({ playerId }) {
  const { career, dispatch } = useGame()
  const player = career.players[playerId]
  const value = marketValue(career, player)
  const [way, setWay] = useState(isLastSeason(player) && career.day >= BOSMAN_DAY ? 'free' : 'buy')
  const club = career.clubs[player.clubId]
  const budget = spendable(career)
  const wageRoom = career.finance.wageCap - committedWages(career)
  const open = isWindowOpen(career.day)
  const talk = career.market.talks[playerId]
  const active = talk && !talk.closedUntil ? talk : null
  const [amount, setAmount] = useState(active?.counter ?? value)
  const signed = player.clubId === career.clubId
  const deal = pendingDeal(career, playerId)
  const agreed = deal?.to === career.clubId
  const terms = moveTerms(player)
  const blocked = offerBlock(career, player)
  const step = stepOf(value)
  const estimate = askingEstimate(career, player)
  const change = (delta) => setAmount(Math.max(step, amount + delta))
  const offer = (value) => dispatch({ type: 'MAKE_OFFER', playerId, amount: value })

  return (
    <PlayerCard player={player}>
      <section aria-live="polite" className="mt-3 border-t border-line pt-3">
        {signed ? (
          <>
            <p className="text-lg font-bold text-kelp">{player.name} חתם אצלך!</p>
            <p className="mt-1 text-mist">הוא מחכה מחוץ לטופס המשחק. אפשר לשבץ אותו בלשונית "קבוצה".</p>
          </>
        ) : agreed ? (
          <>
            <p className="text-lg font-bold text-kelp">העסקה סוכמה!</p>
            <p className="mt-1 text-mist">
              {player.name} {deal.free ? 'יצטרף בפתיחת העונה הבאה, בלי דמי העברה.' : 'יצטרף בחלון ההעברות הבא. דמי ההעברה כבר ירדו מהתקציב.'}
            </p>
          </>
        ) : isLastSeason(player) && way === 'free' ? (
          <>
            <Segmented compact label="דרך ההחתמה" value={way} onChange={setWay} options={WAYS} />
            <ContractCard player={player} />
          </>
        ) : (
          <>
            {isLastSeason(player) && (
              <div className="mb-2">
                <Segmented compact label="דרך ההחתמה" value={way} onChange={setWay} options={WAYS} />
              </div>
            )}
            <p className="mb-2 flex flex-wrap justify-between gap-x-2 text-sm text-mist">
              <span>{club.name}</span>
              <span className="num">זמין להעברות: {formatMoney(budget)}</span>
              <span className="num w-full">
                שכר שבועי {formatMoney(terms.salary)}, פנוי בתקרה {formatMoney(Math.max(0, wageRoom))}
              </span>
              {player.contract < terms.contract && <span className="w-full">בהעברה הוא חותם עד סוף העונה הבאה.</span>}
            </p>
            {blocked ? (
              <p className="rounded-xl bg-raised px-3 py-2">{blocked}.</p>
            ) : (
              <>
                <p className="num mb-2 text-sm text-mist">
                  {estimate ? (
                    <>
                      הערכת האנליסט: ידרשו <b className="text-foam">{formatMoney(estimate[0])}</b> עד <b className="text-foam">{formatMoney(estimate[1])}</b>
                    </>
                  ) : (
                    'אין אנליסט בצוות, ולכן אין הערכה של מה שהמוכרת תדרוש.'
                  )}
                </p>
                {active && (
                  <p className="mb-2 rounded-xl bg-raised px-3 py-2">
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
                {!open && <p className="mb-2 text-sm text-mist">החלון סגור: אם תסגרו עסקה, השחקן יצטרף בחלון הבא ודמי ההעברה ירדו מיד.</p>}
                <div className="flex items-center gap-2">
                  <button type="button" aria-label="הורדת הסכום" onClick={() => change(-step)} className="grid size-11 place-items-center rounded-xl bg-raised">
                    <Minus size={20} />
                  </button>
                  <output className="num flex-1 text-center text-2xl font-black">{formatMoney(amount)}</output>
                  <button type="button" aria-label="העלאת הסכום" onClick={() => change(step)} className="grid size-11 place-items-center rounded-xl bg-raised">
                    <Plus size={20} />
                  </button>
                </div>
                <Button variant="primary" className="mt-2 w-full" disabled={amount > budget} onClick={() => offer(amount)}>
                  {amount > budget ? 'אין מספיק תקציב' : 'הגשת הצעה'}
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
    </PlayerCard>
  )
}
