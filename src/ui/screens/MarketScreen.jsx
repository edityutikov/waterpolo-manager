import { useMemo, useState } from 'react'
import { useGame } from '../../state/useGame.js'
import { bosmanDate, isBosmanOpen, isWindowOpen } from '../../world/calendar.js'
import { askingTerms } from '../../world/contracts.js'
import { committedWages, spendable } from '../../world/finance.js'
import { MIN_FIELD, MIN_KEEPERS, SQUAD_MAX, futureSquadOf, squadOf } from '../../world/squads.js'
import { buyerBlock, marketValue, pendingDeal, searchPlayers, sellBlock } from '../../world/transfers.js'
import { Button, Card, Column, Columns, Empty, Page, Segmented } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import { CaptainWarning } from '../components/ContractCard.jsx'
import OfferCard from '../components/OfferCard.jsx'
import PendingList from '../components/PendingList.jsx'
import PlayerCard from '../components/PlayerCard.jsx'
import PlayerFilters from '../components/PlayerFilters.jsx'
import PlayerRow from '../components/PlayerRow.jsx'
import { ForeignCount, WindowStatus } from '../components/transferBits.jsx'
import { formatDay, formatMoney } from '../format.js'

const PAGE = 30
const NO_FILTERS = { pool: '', leagueId: '', position: '', maxAge: '', minOverall: '', maxValue: '', sort: 'overall', onlyInterested: true }
const Price = ({ children }) => <span className="num block text-xs text-mist">{children}</span>

// playerId (אופציונלי): שחקן שהגענו להגיש עליו הצעה, והכרטיס שלו פתוח מההתחלה
export default function MarketScreen({ playerId = null }) {
  const { career, dispatch } = useGame()
  const { offers, pending } = career.market
  const [view, setView] = useState(offers.length && !playerId ? 'sell' : 'buy')
  const size = futureSquadOf(career, career.clubId).length

  return (
    <Page
      title="העברות"
      actions={
        <>
          <p className="min-w-0 flex-1 text-sm text-mist">
            <WindowStatus />
          </p>
          <Segmented
            compact
            label="תצוגה"
            value={view}
            onChange={setView}
            options={[
              { id: 'buy', name: 'קנייה' },
              { id: 'sell', name: offers.length ? `מכירה (${offers.length})` : 'מכירה' },
              { id: 'pending', name: pending.length ? `ממתינות (${pending.length})` : 'ממתינות' },
            ]}
          />
        </>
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
        {view === 'buy' && <Buy career={career} playerId={playerId} />}
        {view === 'pending' && <Pending career={career} />}
        {view === 'sell' && <Sell career={career} dispatch={dispatch} />}
      </Columns>
    </Page>
  )
}

function Buy({ career, playerId }) {
  const [filters, setFilters] = useState(NO_FILTERS)
  const [shown, setShown] = useState(PAGE)
  const [openId, setOpenId] = useState(playerId)
  const list = useMemo(() => searchPlayers(career, filters), [career, filters])
  const { pool } = filters
  // בשוק החופשיים אין מחיר, ולכן מוצג השכר שהשחקן מבקש
  const price = (p) => {
    if (!p.clubId) {
      const { years, salaryFor } = askingTerms(career, p)
      return `${formatMoney(salaryFor(years))} לשבוע`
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
            ]}
          />
        </div>
        {pool && (
          <p className="mb-1.5 text-xs text-mist">
            {pool === 'free'
              ? 'שחקנים בלי קבוצה. מצטרפים מיד, גם כשהחלון סגור. ככל שהם מחכים הדרישה יורדת, וגם כושר המשחק. ״ליגה״ כאן היא לפי הלאום.'
              : isBosmanOpen(career)
                ? 'שחקנים בעונתם האחרונה: אפשר לסכם איתם עכשיו קדם-חוזה, והם יצטרפו בחינם בקיץ.'
                : `שחקנים בעונתם האחרונה. עכשיו הם נמכרים בהנחה, ומ-${formatDay(bosmanDate(career.calendar))} אפשר להחתים אותם בחינם לעונה הבאה.`}
          </p>
        )}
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
              {list.slice(0, shown).map((p) => (
                <PlayerRow
                  key={p.id}
                  player={p}
                  club={career.clubs[p.clubId]}
                  detail={career.clubs[p.clubId]?.short}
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
      <Column key={openId}>{openId ? <OfferCard playerId={openId} /> : <Empty>בחר שחקן מהרשימה כדי לראות את הכרטיס שלו ולהגיש הצעה</Empty>}</Column>
    </>
  )
}

function Pending({ career }) {
  const [openId, setOpenId] = useState(null)
  const open = career.market.pending.some((d) => d.playerId === openId)
  return (
    <>
      <Column>
        <p className="mb-2 text-xs text-mist">עסקאות שסוכמו כשהחלון היה סגור מתבצעות כשהחלון הבא נפתח, וקדם-חוזים בפתיחת העונה הבאה. אי אפשר לבטל אותם.</p>
        {career.market.pending.length > 0 ? <PendingList onSelect={setOpenId} selectedId={openId} /> : <Empty>אין העברות ממתינות</Empty>}
      </Column>
      <Column key={openId}>{open ? <PlayerCard player={career.players[openId]} /> : <Empty>בחר עסקה כדי לראות את הכרטיס של השחקן</Empty>}</Column>
    </>
  )
}

function Sell({ career, dispatch }) {
  const [details, setDetails] = useState(null)
  const { offers, listed } = career.market
  const squad = squadOf(career, career.clubId).sort((a, b) => marketValue(career, b) - marketValue(career, a))

  return (
    <>
      <Column>
        <p className="mb-2 text-xs text-mist">
          הצעות על שחקנים ברשימת המכירה מגיעות בסוף כל שבוע. בסגל חייבים להישאר {MIN_KEEPERS} שוערים ו-{MIN_FIELD} שחקני שדה.
          {!isWindowOpen(career) && ' החלון סגור: שחקן שתמכור יישאר עד החלון הבא, והכסף ייכנס כשיעזוב.'}
        </p>
        <Card flush>
          <ul>
            {squad.map((p) => {
              const on = listed.includes(p.id)
              const sold = Boolean(pendingDeal(career, p.id))
              return (
                <PlayerRow
                  key={p.id}
                  player={p}
                  detail={formatMoney(marketValue(career, p))}
                  selected={details?.id === p.id}
                  onClick={() => setDetails(p)}
                  action={
                    <button
                      type="button"
                      disabled={sold}
                      aria-pressed={on}
                      aria-label={`${on ? 'הסרה מרשימת המכירה' : 'הוספה לרשימת המכירה'}: ${p.name}`}
                      onClick={() => dispatch({ type: 'TOGGLE_LISTED', playerId: p.id })}
                      className={`me-3 min-h-11 w-20 shrink-0 rounded-xl text-sm font-semibold disabled:opacity-45 ${on ? 'bg-buoy text-deep' : 'bg-raised'}`}
                    >
                      {sold ? 'סוכם' : on ? 'למכירה' : 'לא למכירה'}
                    </button>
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
        {details && career.players[details.id]?.clubId === career.clubId ? (
          <PlayerCard player={details} />
        ) : (
          offers.length === 0 && <Empty>אין הצעות כרגע. סמן שחקנים למכירה, או בחר שחקן כדי לראות את הכרטיס שלו.</Empty>
        )}
      </Column>
    </>
  )
}
