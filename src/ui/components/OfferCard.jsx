import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { useGame } from '../../state/useGame.js'
import { isBosmanOpen, isWindowOpen } from '../../world/calendar.js'
import { committedWages, spendable } from '../../world/finance.js'
import { lineupIds } from '../../world/lineup.js'
import { loanAvailable } from '../../world/loans.js'
import { isLastSeason } from '../../world/players.js'
import { wageEstimate } from '../../world/scoutReports.js'
import { hostWage, ownerOf } from '../../world/squads.js'
import { MAX_ATTEMPTS, askingEstimate, marketValue, moveTerms, offerBlock, pendingDeal } from '../../world/transfers.js'
import { formatMoney } from '../format.js'
import { Button, Segmented } from './bits.jsx'
import ContractCard from './ContractCard.jsx'
import LoanCard from './LoanCard.jsx'
import PlayerCard from './PlayerCard.jsx'

const stepOf = (value) => (value >= 200000 ? 10000 : value >= 50000 ? 5000 : 1000)

// שחקן חופשי, או שחקן של קבוצה אחרת: הכרטיס שלו ומשא ומתן עליו
// way: 'loan' כשמגיעים ממאגר ההשאלה. scoutOpen: פס הסקאוטינג פתוח.
export default function OfferCard({ playerId, way, scoutOpen }) {
  const { career } = useGame()
  const free = career.freeAgents[playerId]
  if (free) {
    return (
      <PlayerCard player={free} scoutOpen={scoutOpen}>
        <ContractCard player={free} />
      </PlayerCard>
    )
  }
  return career.players[playerId] ? <Purchase playerId={playerId} initialWay={way} scoutOpen={scoutOpen} /> : null
}

// הדרכים: רכישה מהקבוצה שלו עכשיו, קדם-חוזה בחינם לעונה הבאה (בעונה האחרונה), או השאלה
const WAY_NAMES = { buy: 'רכישה', free: 'חינם בקיץ', loan: 'השאלה' }

function Purchase({ playerId, initialWay, scoutOpen }) {
  const { career, dispatch } = useGame()
  const player = career.players[playerId]
  const value = marketValue(career, player)
  const canLoan = loanAvailable(career, player) || Boolean(career.market.loanTalks[playerId])
  const [way, setWay] = useState(() => {
    if (canLoan && (initialWay === 'loan' || offerBlock(career, player))) return 'loan'
    return isLastSeason(player) && isBosmanOpen(career) ? 'free' : 'buy'
  })
  const club = career.clubs[ownerOf(player)] // המוכרת, גם כשהוא מושאל אצלי
  const here = player.clubId === career.clubId // מושאל אצלי, או כבר בסגל שלי
  const budget = spendable(career)
  const wageRoom = career.finance.wageCap - committedWages(career)
  const open = isWindowOpen(career)
  const talk = career.market.talks[playerId]
  const active = talk && !talk.closedUntil ? talk : null
  const [amount, setAmount] = useState(active?.counter ?? value)
  const signed = ownerOf(player) === career.clubId && here
  // אחרי השאלה מוצלחת: הוא כאן, ועדיין לא שלי
  const borrowed = !signed && here && way === 'loan'
  const ways = ['buy', isLastSeason(player) && 'free', canLoan && 'loan'].filter(Boolean)
  const current = ways.includes(way) ? way : 'buy'
  const tabs = ways.length > 1 && (
    <div className="mb-2">
      <Segmented compact label="דרך ההחתמה" value={current} onChange={setWay} options={ways.map((id) => ({ id, name: WAY_NAMES[id] }))} />
    </div>
  )
  const wage = wageEstimate(career, player)
  const registered = lineupIds(career.lineup).includes(playerId)
  const deal = pendingDeal(career, playerId)
  const agreed = deal?.to === career.clubId
  const terms = moveTerms(player)
  const blocked = offerBlock(career, player)
  const step = stepOf(value)
  const estimate = askingEstimate(career, player)
  const change = (delta) => setAmount(Math.max(step, amount + delta))
  const offer = (value) => dispatch({ type: 'MAKE_OFFER', playerId, amount: value })

  return (
    <PlayerCard player={player} scoutOpen={scoutOpen}>
      <section aria-live="polite" className="mt-3 border-t border-line pt-3">
        {signed ? (
          <>
            <p className="text-lg font-bold text-kelp">{player.name} חתם אצלך!</p>
            <p className="mt-1 text-mist">{!registered && 'הוא מחכה מחוץ לטופס המשחק. '}אפשר לשבץ אותו בלשונית "קבוצה".</p>
          </>
        ) : agreed ? (
          <>
            <p className="text-lg font-bold text-kelp">העסקה סוכמה!</p>
            <p className="mt-1 text-mist">
              {player.name}{' '}
              {here
                ? `נשאר אצלך, ויהיה שלך ${deal.free ? 'בפתיחת העונה הבאה' : 'מחלון ההעברות הבא. דמי ההעברה כבר ירדו מהתקציב'}.`
                : deal.free ? 'יצטרף בפתיחת העונה הבאה, בלי דמי העברה.' : 'יצטרף בחלון ההעברות הבא. דמי ההעברה כבר ירדו מהתקציב.'}
            </p>
          </>
        ) : borrowed ? (
          <>
            <p className="text-lg font-bold text-kelp">{player.name} הושאל אליך!</p>
            <p className="mt-1 text-mist">
              {!registered && 'הוא מחכה מחוץ לטופס המשחק. '}אפשר לשבץ אותו בלשונית "קבוצה". בסוף העונה הוא חוזר ל{career.clubs[ownerOf(player)].short}.
            </p>
          </>
        ) : current === 'free' ? (
          <>
            {tabs}
            <ContractCard player={player} />
          </>
        ) : current === 'loan' ? (
          <>
            {tabs}
            <LoanCard player={player} />
          </>
        ) : (
          <>
            {tabs}
            {here && <p className="mb-2 rounded-xl bg-raised px-3 py-1.5 text-sm">הוא אצלך בהשאלה. רכישה תהפוך אותו לשחקן שלך.</p>}
            <p className="mb-2 flex flex-wrap justify-between gap-x-2 text-sm text-mist">
              <span>{club.name}</span>
              <span className="num">זמין להעברות: {formatMoney(budget)}</span>
              <span className="num w-full">
                שכר שבועי{' '}
                {!wage ? `לפחות ${formatMoney(player.salary)}` : wage[0] === wage[1] ? formatMoney(wage[0]) : `${formatMoney(wage[0])} עד ${formatMoney(wage[1])}`}, פנוי בתקרה{' '}
                {formatMoney(Math.max(0, wageRoom + (here ? hostWage(player) : 0)))}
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
