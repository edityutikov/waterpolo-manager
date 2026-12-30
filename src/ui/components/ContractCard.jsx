import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { useGame } from '../../state/useGame.js'
import { seasonLabel } from '../../world/calendar.js'
import { isCaptain, leaveBlow } from '../../world/captain.js'
import { MAX_ROUNDS, askingTerms, kindOf, releaseBlock, signingBonus, talkBlock, termsBlock, yearsRange } from '../../world/contracts.js'
import { releaseCost } from '../../world/freeAgents.js'
import { needsContract } from '../../world/youth.js'
import { formatDay, formatMoney } from '../format.js'
import { Button, Segmented } from './bits.jsx'

const INTRO = {
  renew: 'האורך כולל את העונה הנוכחית, והשכר החדש מתחיל מיד.',
  first: 'חוזה בוגרים ראשון. האורך כולל את העונה הנוכחית, והשכר מתחיל מיד, גם בנוער.',
  bosman: 'קדם-חוזה בלי דמי העברה. הוא יצטרף בפתיחת העונה הבאה.',
  free: 'שחקן חופשי: מצטרף מיד, בלי דמי העברה, גם כשהחלון סגור.',
}
const yearsText = (n) => (n === 1 ? 'עונה' : `${n} עונות`)
const stepOf = (salary) => (salary >= 3000 ? 100 : salary >= 800 ? 50 : 10)

// משא ומתן על שכר ואורך חוזה: חידוש, חוזה ראשון, קדם-חוזה או שחקן חופשי
export default function ContractCard({ player }) {
  const { career } = useGame()
  const blocked = talkBlock(career, player)
  if (blocked) return <p className="mt-2 rounded-xl bg-raised px-3 py-2 text-sm">{blocked}.</p>
  return <Talk key={career.market.contracts[player.id]?.rounds ?? 0} player={player} />
}

function Talk({ player: p }) {
  const { career, dispatch } = useGame()
  const kind = kindOf(career, p)
  const { years: wanted, salaryFor } = askingTerms(career, p)
  const saved = career.market.contracts[p.id]
  const talk = saved?.closedUntil ? null : saved
  const [years, setYears] = useState(talk?.lastYears ?? wanted)
  const [salary, setSalary] = useState(talk?.lastOffer ?? salaryFor(talk?.lastYears ?? wanted))
  const [min, max] = yearsRange(career, p)
  const ask = salaryFor(years)
  const step = stepOf(ask)
  const issue = termsBlock(career, p, salary, years)
  const bonus = signingBonus(career, p, salary)
  const left = MAX_ROUNDS - (talk?.rounds ?? 0)
  const offer = (value) => dispatch({ type: 'OFFER_CONTRACT', playerId: p.id, salary: value, years })
  const pickYears = (n) => {
    if (salary === ask) setSalary(salaryFor(n)) // מי שלא שינה את השכר רואה את הדרישה לאורך החדש
    setYears(n)
  }

  return (
    <section aria-live="polite" className="mt-2 rounded-xl bg-deep/50 p-2.5">
      <p className="text-xs text-mist">{needsContract(career, p) ? 'חוזה בוגרים ראשון. עם החתימה הוא עולה לבוגרים.' : INTRO[kind]}</p>
      <p className="num mt-1.5 text-sm">
        {talk && <>{formatMoney(talk.lastOffer)} לשבוע לא הספיקו לו. </>}
        {talk ? 'עכשיו הוא מבקש' : 'הוא מבקש'} <b className="text-buoy">{formatMoney(salaryFor(wanted))}</b> לשבוע, ומעדיף {yearsText(wanted)}.{' '}
        <span className="text-mist">{left === 1 ? 'סיבוב אחרון.' : `נשארו ${left} סיבובים.`}</span>
      </p>
      <div className="mt-2">
        <Segmented
          compact
          label="אורך החוזה"
          value={years}
          onChange={pickYears}
          options={Array.from({ length: max - min + 1 }, (_, i) => ({ id: min + i, name: yearsText(min + i) }))}
        />
      </div>
      <p className="num mt-1 text-xs text-mist">
        עד סוף עונת {seasonLabel(career.year + years - (kind === 'bosman' ? 0 : 1))}
        {years !== wanted && `. לאורך הזה הוא מבקש ${formatMoney(ask)}`}
      </p>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" aria-label="הורדת השכר" onClick={() => setSalary(Math.max(step, salary - step))} className="grid size-11 place-items-center rounded-xl bg-raised">
          <Minus size={20} />
        </button>
        <output className="num flex-1 text-center text-xl font-black">
          {formatMoney(salary)} <span className="text-sm font-semibold text-mist">לשבוע</span>
        </output>
        <button type="button" aria-label="העלאת השכר" onClick={() => setSalary(salary + step)} className="grid size-11 place-items-center rounded-xl bg-raised">
          <Plus size={20} />
        </button>
      </div>
      {bonus > 0 && <p className="num mt-1.5 text-sm">מענק חתימה חד-פעמי מהקופה: {formatMoney(bonus)}</p>}
      {issue && <p className="mt-1.5 text-sm text-rope">{issue}.</p>}
      <div className="mt-2 flex gap-2">
        <Button variant="primary" className="flex-1 text-sm" disabled={issue !== null} onClick={() => offer(salary)}>
          {salary >= ask ? 'להחתים' : 'להציע'}
        </Button>
        {salary < ask && (
          <Button className="num flex-1 px-2 text-sm" disabled={termsBlock(career, p, ask, years) !== null} onClick={() => offer(ask)}>
            לקבל {formatMoney(ask)}
          </Button>
        )}
      </div>
    </section>
  )
}

// החוזה של שחקן בוגרים שלי: חידוש והתרה. שני החלקים סגורים עד שלוחצים עליהם.
export function ContractActions({ player: p }) {
  const { career } = useGame()
  const [open, setOpen] = useState(null)
  const toggle = (id) => setOpen(open === id ? null : id)
  const approach = career.market.approaches.find((a) => a.playerId === p.id)
  return (
    <div className="mt-2">
      {approach && (
        <p className="mb-2 rounded-xl bg-doubt px-3 py-1.5 text-sm font-semibold text-deep">
          {career.clubs[approach.clubId].name} רוצה להחתים אותו בחינם. חדש לו לפני {formatDay(approach.until)}, אחרת הוא יעזוב בקיץ.
        </p>
      )}
      <div className="flex gap-2">
        <Button variant={open === 'talk' ? 'primary' : 'secondary'} className="flex-1 px-2 text-sm" aria-expanded={open === 'talk'} onClick={() => toggle('talk')}>
          {p.contract ? 'חידוש חוזה' : 'חוזה ראשון'}
        </Button>
        <Button variant={open === 'release' ? 'primary' : 'secondary'} className="flex-1 px-2 text-sm" aria-expanded={open === 'release'} onClick={() => toggle('release')}>
          {p.contract ? 'התרת חוזה' : 'שחרור'}
        </Button>
      </div>
      {open === 'talk' && <ContractCard player={p} />}
      {open === 'release' && <Release player={p} />}
    </div>
  )
}

// לפני מכירה או שחרור של הקפטן
export function CaptainWarning({ player }) {
  const { career } = useGame()
  if (!isCaptain(career, player)) return null
  return <p className="num mt-2 rounded-xl bg-doubt px-3 py-1.5 text-sm font-semibold text-deep">הוא הקפטן. ביום שהוא יעזוב, המורל של כל הסגל ירד ב-{leaveBlow(player)} נקודות, ותצטרך לבחור קפטן חדש.</p>
}

function Release({ player: p }) {
  const { career, dispatch } = useGame()
  const blocked = releaseBlock(career, p)
  if (blocked) return <p className="mt-2 rounded-xl bg-raised px-3 py-2 text-sm">{blocked}.</p>
  const cost = releaseCost(career, p)
  return (
    <section className="mt-2 rounded-xl bg-deep/50 p-2.5">
      <p className="num text-sm">
        {cost > 0 ? (
          <>
            פיצוי של <b className="text-rope">{formatMoney(cost)}</b> מהקופה הכללית: השכר עד סוף העונה, וחצי מהשכר של העונות הבאות.
          </>
        ) : (
          'השחרור בחינם.'
        )}{' '}
        הוא יעבור מיד לשוק החופשיים, ואי אפשר לבטל.
      </p>
      <CaptainWarning player={p} />
      <Button variant="danger" className="mt-2 w-full text-sm" onClick={() => dispatch({ type: 'RELEASE_PLAYER', playerId: p.id })}>
        לשחרר את {p.name}
      </Button>
    </section>
  )
}
