import { useState } from 'react'
import { useGame } from '../../../state/useGame.js'
import { LOAN_MAX, loanEnd, loanOfferBlock, loanStats } from '../../../world/loans.js'
import { hostWage, loanedIn, loanedOut, parentWage } from '../../../world/squads.js'
import { Button, Card, Column, Empty, SectionTitle } from '../../components/bits.jsx'
import ClubBadge from '../../components/ClubBadge.jsx'
import { CaptainWarning } from '../../components/ContractCard.jsx'
import OfferCard from '../../components/OfferCard.jsx'
import PlayerCard from '../../components/PlayerCard.jsx'
import PlayerRow from '../../components/PlayerRow.jsx'
import { formatDay, formatMoney } from '../../format.js'

const ROLE_NAMES = { starter: 'פותח', rotation: 'רוטציה' }

const statsText = (p, { apps, goals, saves }) => `${apps === 1 ? 'הופעה אחת' : `${apps} הופעות`}, ${p.position === 'GK' ? `${saves} הצלות` : `${goals} שערים`}`

const Change = ({ value }) => (
  <bdi dir="ltr" aria-label={`שינוי בדירוג: ${value}`} className={`num block text-sm font-bold ${value > 0 ? 'text-kelp' : value < 0 ? 'text-rope' : 'text-mist'}`}>
    {value > 0 ? `+${value}` : value}
  </bdi>
)

const None = ({ children }) => <p className="rounded-2xl border border-dashed border-line p-3 text-sm text-mist">{children}</p>

export default function LoansView() {
  const { career, dispatch } = useGame()
  const [openId, setOpenId] = useState(null)
  const offers = career.market.loanOffers
  const out = loanedOut(career)
  const here = loanedIn(career)
  const open = career.players[openId]

  const row = (p, detail, note, stats) => (
    <PlayerRow key={p.id} player={p} detail={detail} note={note} selected={openId === p.id} onClick={() => setOpenId(p.id)} side={<Change value={stats.change} />} />
  )

  return (
    <>
      <Column>
        <SectionTitle>הצעות להשאלה ({offers.length})</SectionTitle>
        {offers.length === 0 ? (
          <None>אין הצעות כרגע. כדי לקבל הצעות, סמן שחקנים להשאלה בלשונית "מכירה".</None>
        ) : (
          <ul className="space-y-2">
            {offers.map((o) => {
              const p = career.players[o.playerId]
              const host = career.clubs[o.clubId]
              const blocked = loanOfferBlock(career, o)
              return (
                <li key={o.id} className="rounded-2xl bg-surface p-3 ring-1 ring-buoy">
                  <button type="button" aria-pressed={openId === p.id} onClick={() => setOpenId(p.id)} className="flex min-h-11 w-full items-center gap-2 text-start">
                    <ClubBadge club={host} size={28} />
                    <span className="min-w-0">
                      <b>{host.name}</b> רוצה לקחת את <b className="underline">{p.name}</b>
                    </span>
                  </button>
                  <p className="num mt-1 text-sm">
                    מעמד: <b className="text-buoy">{ROLE_NAMES[o.role]}</b>. עד {formatDay(loanEnd(career))}.
                  </p>
                  <p className="num text-sm text-mist">
                    שכר לשבוע: הם משלמים <b className="text-foam">{formatMoney(hostWage(p, o.share))}</b>, אתה משלם <b className="text-foam">{formatMoney(p.salary - hostWage(p, o.share))}</b>
                  </p>
                  {blocked && <p className="mt-2 text-sm text-rope">{blocked}.</p>}
                  <CaptainWarning player={p} />
                  <div className="mt-2 flex gap-2">
                    <Button variant="primary" className="flex-1" disabled={Boolean(blocked)} onClick={() => dispatch({ type: 'ANSWER_LOAN', offerId: o.id, accept: true })}>
                      להשאיל
                    </Button>
                    <Button className="flex-1" onClick={() => dispatch({ type: 'ANSWER_LOAN', offerId: o.id, accept: false })}>
                      לדחות
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <SectionTitle>בחוץ ({`\u2066${out.length}/${LOAN_MAX}\u2069`})</SectionTitle>
        {out.length === 0 ? (
          <None>אין אצלך שחקנים מושאלים בחוץ.</None>
        ) : (
          <Card flush>
            <ul>
              {out.map((p) => {
                const stats = loanStats(career, p)
                return row(p, career.clubs[p.clubId].short, statsText(p, stats), stats)
              })}
            </ul>
          </Card>
        )}

        <SectionTitle>אצלי ({`\u2066${here.length}/${LOAN_MAX}\u2069`})</SectionTitle>
        {here.length === 0 ? (
          <None>אין מושאלים אצלך. אפשר למצוא כאלה בלשונית "קנייה", במאגר "להשאלה".</None>
        ) : (
          <Card flush>
            <ul>
              {here.map((p) => {
                const stats = loanStats(career, p)
                return row(p, career.clubs[p.loan.from].short, `${statsText(p, stats)}, עליך ${formatMoney(hostWage(p))} מתוך ${formatMoney(hostWage(p) + parentWage(p))}`, stats)
              })}
            </ul>
          </Card>
        )}
      </Column>
      <Column key={openId}>
        {!open ? (
          <Empty>בחר שחקן כדי לראות את הכרטיס שלו. ממושאל אצלך אפשר גם להגיש הצעת רכישה.</Empty>
        ) : open.loan && open.clubId === career.clubId ? (
          <OfferCard playerId={openId} />
        ) : (
          <PlayerCard player={open} />
        )}
      </Column>
    </>
  )
}
