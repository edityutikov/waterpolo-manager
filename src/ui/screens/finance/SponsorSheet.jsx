import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { GOALS, MAX_ROUNDS, SLOT_NAMES } from '../../../data/sponsors.js'
import { useGame } from '../../../state/useGame.js'
import { findOffer, offerTerms, openOffers, perkText, sponsorsOf, talkBlock, yearsRange } from '../../../world/sponsors.js'
import { Button, Meter, Segmented } from '../../components/bits.jsx'
import Sheet from '../../components/Sheet.jsx'
import { formatMoney, isolate } from '../../format.js'
import { bonusList, forYears, seasonAmount, yearsText } from './shared.jsx'

const round10 = (v) => Math.round(v / 10) * 10
const TOP = 1.5 // אין טעם לדרוש יותר מפי 1.5 מההצעה

// opened: ההצעה כפי שהייתה כשהחלון נפתח. המצב העדכני נקרא מהקריירה בכל ציור.
// הכול חייב להיכנס ב-844x330 בלי גלילה, ולכן שני טורים ושורות צפופות.
export default function SponsorSheet({ offer: opened, onClose }) {
  const { career } = useGame()
  const { id, slot, company } = opened
  const signed = sponsorsOf(career)[slot]
  const offer = signed ? null : (findOffer(career, id) ?? openOffers(career, slot).find((o) => o.id === id))

  return (
    <Sheet wide bodyClass="p-3" title={`${isolate(company)}, ${SLOT_NAMES[slot]}`} onClose={onClose}>
      {offer && !offer.closed ? (
        <Talk offer={offer} />
      ) : (
        <div role="status">
          <p className="num">
            {signed?.company === company
              ? `נחתם: ${formatMoney(signed.base)} לשבוע, ${forYears(signed.years)}.`
              : signed
                ? 'כבר נחתם חוזה אחר למקום הזה.'
                : 'החברה פרשה מהמו"מ.'}
          </p>
          <Button variant="primary" className="mt-3 w-full" onClick={onClose}>
            סגירה
          </Button>
        </div>
      )}
    </Sheet>
  )
}

function Talk({ offer }) {
  const { career, dispatch } = useGame()
  const [years, setYears] = useState(offer.years)
  const [goal, setGoal] = useState(offer.goal)
  const [ratio, setRatio] = useState(1) // הדרישה ביחס להצעה, כדי שתישמר כשמשנים אורך או יעד
  const [sent, setSent] = useState(null) // הדרישה האחרונה שנשלחה

  const basic = offer.profile === 'basic'
  const last = offer.rounds >= MAX_ROUNDS
  const terms = offerTerms(offer, years, goal)
  const top = Math.floor((terms.base * TOP) / 10) * 10 // כלפי מטה: מעל פי 1.5 המו"מ חסום
  const base = basic || last || ratio === 1 ? terms.base : Math.min(top, Math.max(terms.base, round10(terms.base * ratio)))
  const step = Math.max(10, round10(terms.base * 0.02))
  const raised = base > terms.base
  const [min, max] = yearsRange(offer)
  const blocked = basic ? null : talkBlock(career, offer.id, { base, years, goal })
  const bonuses = bonusList(terms.bonuses)
  const bonusTotal = bonuses.reduce((s, b) => s + b.amount, 0)
  const ask = (value) => setRatio(value <= terms.base ? 1 : Math.min(top, value) / terms.base)

  const send = () => {
    if (basic) return dispatch({ type: 'SIGN_SPONSOR', offerId: offer.id })
    setSent(raised ? base : null)
    setRatio(1) // אחרי דחייה רואים את ההצעה החדשה שלהם
    dispatch({ type: 'NEGOTIATE_SPONSOR', offerId: offer.id, base, years, goal })
  }

  const note = blocked
    ? `${blocked}.`
    : raised
      ? `ההצעה שלהם: ${formatMoney(terms.base)}. אם יקבלו את הדרישה, החוזה נחתם מיד.`
      : basic
        ? 'הצעה קבועה, בלי משא ומתן.'
        : sent !== null
          ? `הדרישה של ${formatMoney(sent)} נדחתה. ההצעה שלהם עכשיו: ${formatMoney(terms.base)}.`
          : last
            ? 'נגמרו הסיבובים. אפשר רק לחתום.'
            : 'אפשר לבקש יותר, או לחתום על ההצעה.'

  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex items-center gap-2">
          {!basic && !last && (
            <button type="button" aria-label="הורדת הבסיס" disabled={!raised} onClick={() => ask(base - step)} className="grid size-11 shrink-0 place-items-center rounded-xl bg-raised disabled:opacity-45">
              <Minus size={20} />
            </button>
          )}
          <output aria-label="בסיס לשבוע" className="num flex min-h-11 flex-1 items-center justify-center gap-1.5 text-xl font-black">
            {formatMoney(base)} <span className="text-sm font-semibold text-mist">לשבוע</span>
          </output>
          {!basic && !last && (
            <button type="button" aria-label="העלאת הבסיס" disabled={base >= top} onClick={() => ask(base + step)} className="grid size-11 shrink-0 place-items-center rounded-xl bg-raised disabled:opacity-45">
              <Plus size={20} />
            </button>
          )}
        </div>
        <Row label="אורך">
          <Segmented compact label="אורך החוזה" value={years} onChange={setYears} options={Array.from({ length: max - min + 1 }, (_, i) => ({ id: min + i, name: yearsText(min + i) }))} />
        </Row>
        {offer.slot === 'main' && !basic && (
          <Row label="יעד">
            <Segmented compact label="רמת היעד" value={goal} onChange={setGoal} options={GOALS} />
          </Row>
        )}
        {!basic && (
          <div className="flex items-center gap-2 text-xs text-mist">
            <span>סבלנות</span>
            <Meter value={offer.patience} tone={offer.patience > 40 ? 'bg-aqua' : 'bg-rope'} className="flex-1" />
            <span className="num">{last ? 'אין עוד סיבובים' : `סיבוב ${offer.rounds + 1} מתוך ${MAX_ROUNDS}`}</span>
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <div className="num rounded-xl bg-deep/50 px-2.5 py-1.5 text-sm leading-tight">
          {(terms.place !== null || terms.floor !== null) && (
            <p className="mb-1">
              {terms.place !== null && `יעד: עד מקום ${terms.place}. `}
              {terms.floor !== null && <span className="text-doubt">מתחת למקום {terms.floor} הבסיס מקוצץ.</span>}
            </p>
          )}
          {bonuses.length > 0 && (
            <ul aria-label="בונוסים" className="mb-1 grid grid-cols-2 gap-x-2 text-xs leading-4">
              {bonuses.map((b) => (
                <li key={b.key}>
                  {b.name} <b>{formatMoney(b.amount)}</b>
                </li>
              ))}
            </ul>
          )}
          {offer.perk && <p className="mb-1 text-aqua">{perkText(offer.perk)}</p>}
          <p>
            בעונה: <b>{formatMoney(seasonAmount(base))}</b>
            {bonusTotal > 0 && <span className="text-mist">, ועוד עד {formatMoney(bonusTotal)} בבונוסים</span>}
          </p>
        </div>
        <p aria-live="polite" className={`num text-xs leading-4 ${blocked ? 'text-rope' : 'text-mist'}`}>
          {note}
        </p>
        <Button variant="primary" className="mt-auto w-full px-2 text-sm" disabled={blocked !== null} onClick={send}>
          {raised ? 'לשלוח את הדרישה' : 'לחתום עכשיו'}
        </Button>
      </div>
    </div>
  )
}

const Row = ({ label, children }) => (
  <div className="flex items-center gap-2">
    <span className="w-9 shrink-0 text-sm text-mist">{label}</span>
    <div className="min-w-0 flex-1">{children}</div>
  </div>
)
