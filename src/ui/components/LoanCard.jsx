import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { useGame } from '../../state/useGame.js'
import { spendable } from '../../world/finance.js'
import { LOAN_SHARES, loanAsk, loanEnd, loanInBlock, loanTermsBlock } from '../../world/loans.js'
import { hostWage } from '../../world/squads.js'
import { MAX_ATTEMPTS } from '../../world/transfers.js'
import { formatDay, formatMoney } from '../format.js'
import { Button, Segmented } from './bits.jsx'

const stepOf = (value) => (value >= 50000 ? 5000 : value >= 10000 ? 1000 : 500)

// מו"מ על השאלה אליי: כמה מהשכר עליי, ודמי ההשאלה
export default function LoanCard({ player: p }) {
  const { career, dispatch } = useGame()
  const talk = career.market.loanTalks[p.id]
  const active = talk && !talk.closedUntil ? talk : null
  const [share, setShare] = useState(active?.share ?? 100)
  const [picked, setPicked] = useState(null) // null = לפי הדרישה
  const club = career.clubs[p.clubId]
  const blocked = loanInBlock(career, p)
  if (blocked) return <p className="rounded-xl bg-raised px-3 py-2">{blocked}.</p>

  const ask = loanAsk(career, p, share)
  const fee = picked ?? ask
  const step = stepOf(Math.max(ask, fee))
  const issue = loanTermsBlock(career, p, share, fee)
  const offer = (value) => dispatch({ type: 'REQUEST_LOAN', playerId: p.id, share, fee: value })

  return (
    <>
      <p className="mb-1.5 text-sm text-mist">כמה מהשכר עליך (לשבוע):</p>
      <Segmented
        compact
        label="חלקך בשכר"
        value={share}
        onChange={(id) => {
          setShare(id)
          setPicked(null)
        }}
        options={LOAN_SHARES.map((s) => ({ id: s, name: `${s}%`, note: formatMoney(hostWage(p, s)) }))}
      />
      <p className="num mt-1.5 flex flex-wrap justify-between gap-x-2 text-sm text-mist">
        <span>עד {formatDay(loanEnd(career))}</span>
        <span>זמין להעברות: {formatMoney(spendable(career))}</span>
      </p>
      {active && (
        <p className="mt-2 rounded-xl bg-raised px-3 py-2">
          {club.short} דורשת <b className="num text-buoy">{formatMoney(loanAsk(career, p, share))}</b>.{' '}
          {active.attempts === MAX_ATTEMPTS - 1 ? 'נשאר ניסיון אחרון.' : `נשארו ${MAX_ATTEMPTS - active.attempts} ניסיונות.`}
        </p>
      )}
      <p className="mt-2 text-xs text-mist">דמי השאלה</p>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="הורדת דמי ההשאלה" onClick={() => setPicked(Math.max(0, fee - step))} className="grid size-11 place-items-center rounded-xl bg-raised">
          <Minus size={20} />
        </button>
        <output className="num flex-1 text-center text-2xl font-black">{formatMoney(fee)}</output>
        <button type="button" aria-label="העלאת דמי ההשאלה" onClick={() => setPicked(fee + step)} className="grid size-11 place-items-center rounded-xl bg-raised">
          <Plus size={20} />
        </button>
      </div>
      {issue && <p className="mt-1.5 text-sm text-rope">{issue}.</p>}
      <Button variant="primary" className="mt-2 w-full" disabled={Boolean(issue)} onClick={() => offer(fee)}>
        הצעת השאלה
      </Button>
      {active && ask !== fee && (
        <Button className="mt-2 w-full" disabled={Boolean(loanTermsBlock(career, p, share, ask))} onClick={() => offer(ask)}>
          לקבל את הדרישה: {formatMoney(ask)}
        </Button>
      )}
    </>
  )
}
