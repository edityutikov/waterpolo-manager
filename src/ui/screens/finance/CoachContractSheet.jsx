import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { COACH, COACH_GOALS } from '../../../data/board.js'
import { useGame } from '../../../state/useGame.js'
import { awaitingCoach, coachTalkBlock } from '../../../world/boardDeals.js'
import { Button, Segmented } from '../../components/bits.jsx'
import Sheet from '../../components/Sheet.jsx'
import { forYears, yearsText } from './shared.jsx'

const LENGTHS = Array.from({ length: COACH.maxYears }, (_, i) => ({ id: i + 1, name: yearsText(i + 1) }))
const termsText = (t) => `${forYears(t.years)}, יעד ${COACH_GOALS[t.goal].name}, בונוס ${t.bonus}%`

// הכול חייב להיכנס ב-844x330 בלי גלילה, ולכן שני טורים (כמו SponsorSheet)
export default function CoachContractSheet({ onClose }) {
  const { career } = useGame()
  const { talk, contract } = career.board
  return (
    <Sheet wide bodyClass="p-3" title="חוזה המאמן" onClose={onClose}>
      {talk && !contract.next ? (
        <Talk talk={talk} />
      ) : (
        <div role="status">
          <p className="num">{contract.next ? `נחתם: ${termsText(contract.next)}.` : 'אין כרגע הצעה לחוזה.'}</p>
          <Button variant="primary" className="mt-3 w-full" onClick={onClose}>
            סגירה
          </Button>
        </div>
      )}
    </Sheet>
  )
}

function Talk({ talk }) {
  const { career, dispatch } = useGame()
  const [draft, setDraft] = useState(null) // דרישה שעוד לא נשלחה. null = ההצעה שלהם
  const [sent, setSent] = useState(false)
  const [ending, setEnding] = useState(false)
  const last = talk.rounds >= COACH.maxRounds
  const offer = { years: talk.years, goal: talk.goal, bonus: talk.bonus }
  const terms = last || !draft ? offer : draft
  const changed = terms.years !== offer.years || terms.goal !== offer.goal || terms.bonus !== offer.bonus
  const blocked = coachTalkBlock(career, terms)
  const set = (key) => (value) => setDraft({ ...terms, [key]: value })

  const send = () => {
    dispatch({ type: 'NEGOTIATE_COACH', ...terms })
    setSent(changed)
    setDraft(null) // אחרי דחייה רואים את ההצעה החדשה שלהם
  }

  const note = blocked
    ? `${blocked}.`
    : changed
      ? 'אם ההנהלה תקבל את הדרישה, החוזה נחתם מיד.'
      : last
        ? 'נגמרו הסיבובים. אפשר רק לחתום.'
        : sent
          ? 'הדרישה נדחתה. זו ההצעה החדשה.'
          : 'אפשר לבקש תנאים אחרים, או לחתום על ההצעה.'

  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="flex min-w-0 flex-col gap-2">
        <Row label="אורך">
          <Segmented compact label="אורך החוזה" value={terms.years} onChange={last ? () => {} : set('years')} options={LENGTHS} />
        </Row>
        <Row label="יעד">
          <Segmented compact label="רמת היעד" value={terms.goal} onChange={last ? () => {} : set('goal')} options={COACH_GOALS} />
        </Row>
        <Row label="בונוס">
          <div className="flex items-center gap-2">
            <Step label="הורדת הבונוס" disabled={last || terms.bonus <= 0} onClick={() => set('bonus')(terms.bonus - COACH.step)}>
              <Minus size={20} />
            </Step>
            <output aria-label="בונוס לתקציב ההעברות" className="num flex-1 text-center text-xl font-black">
              {terms.bonus}%
            </output>
            <Step label="העלאת הבונוס" disabled={last || terms.bonus >= COACH.maxBonus} onClick={() => set('bonus')(terms.bonus + COACH.step)}>
              <Plus size={20} />
            </Step>
          </div>
        </Row>
        <p className="num text-xs text-mist">
          הבונוס מתווסף לתקציב ההעברות של העונה הבאה. {last ? 'אין עוד סיבובים.' : `סיבובים שנוצלו: ${talk.rounds} מתוך ${COACH.maxRounds}.`}
        </p>
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <div className="num rounded-xl bg-deep/50 px-2.5 py-1.5 text-sm leading-tight">
          <p className="text-mist">ההצעה של ההנהלה</p>
          <p className="font-bold">{termsText(offer)}</p>
        </div>
        <p role="status" className={`num text-xs leading-4 ${blocked ? 'text-rope' : 'text-mist'}`}>
          {note}
        </p>
        <Button variant="primary" className="mt-auto w-full px-2 text-sm" disabled={blocked !== null} onClick={send}>
          {changed ? 'לשלוח את הדרישה' : 'לחתום'}
        </Button>
        {awaitingCoach(career) &&
          (ending ? (
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 text-xs">לעזוב את המועדון?</span>
              <Button variant="danger" className="px-3 text-sm" onClick={() => dispatch({ type: 'END_TENURE' })}>
                אישור
              </Button>
              <Button className="px-3 text-sm" onClick={() => setEnding(false)}>
                ביטול
              </Button>
            </div>
          ) : (
            <Button className="w-full text-sm" onClick={() => setEnding(true)}>
              סיום הקדנציה
            </Button>
          ))}
      </div>
    </div>
  )
}

const Step = ({ label, ...props }) => <button type="button" aria-label={label} className="grid size-11 shrink-0 place-items-center rounded-xl bg-raised disabled:opacity-45" {...props} />

const Row = ({ label, children }) => (
  <div className="flex items-center gap-2">
    <span className="w-11 shrink-0 text-sm text-mist">{label}</span>
    <div className="min-w-0 flex-1">{children}</div>
  </div>
)
