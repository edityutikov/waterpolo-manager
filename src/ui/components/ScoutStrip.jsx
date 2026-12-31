import { ChevronDown, Star } from 'lucide-react'
import { useState } from 'react'
import { useGame } from '../../state/useGame.js'
import { jobOf, reportOf, scoutBlock, scoutSummary } from '../../world/scoutReports.js'
import { formatMoney, reportState } from '../format.js'
import { Button } from './bits.jsx'

const ROLES = { starter: 'פותח', rotation: 'רוטציה', depth: 'עומק' }
const FITS = { high: 'גבוהה', medium: 'בינונית', low: 'נמוכה' }

const money = ([lo, hi]) => (lo === hi ? formatMoney(lo) : `${formatMoney(lo)} עד ${formatMoney(hi)}`)

const Item = ({ label, children }) => (
  <div>
    <dt className="text-xs text-mist">{label}</dt>
    <dd className="num text-sm font-semibold">{children}</dd>
  </div>
)

// פס סקאוטינג של שחקן שלא שלי: סגור עד שלוחצים, ונפתח לשליחה, להתקדמות או לסיכום הדוח
export default function ScoutStrip({ player: p, defaultOpen = false }) {
  const { career, dispatch } = useGame()
  const [open, setOpen] = useState(defaultOpen)
  const ready = Boolean(reportOf(career, p.id))
  // הסיכום כבד (הרכב והשוואה לעולם), ולכן מחושב רק כשהפס פתוח
  const report = open && ready ? scoutSummary(career, p) : null
  const job = jobOf(career, p.id)
  const blocked = ready || job ? null : scoutBlock(career, p)

  return (
    <section className="mt-2 rounded-xl bg-raised px-3" aria-label="סקאוטינג">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between gap-2 text-start text-sm">
        <span className="font-bold">סקאוטינג</span>
        <span className={`ms-auto ${ready ? 'font-semibold text-kelp' : 'text-mist'}`}>{reportState(job, ready)}</span>
        <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-mist ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="pb-2">
          {report ? (
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
              <Item label="פוטנציאל">
                {report.potential}{' '}
                <span role="img" aria-label={`${report.stars} מתוך 5 כוכבים`} className="inline-flex align-middle">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} size={12} className={n <= report.stars ? 'fill-buoy text-buoy' : 'text-line'} />
                  ))}
                </span>
              </Item>
              <Item label="מקום אצלך">{ROLES[report.role]}</Item>
              <Item label="התאמה לטקטיקה">{FITS[report.fit]}</Item>
              <Item label="נכונות לעבור">{report.interested ? 'מעוניין' : 'לא מעוניין'}</Item>
              <Item label="מחיר הוגן">{report.price ? money(report.price) : 'חופשי, בלי דמים'}</Item>
              <Item label="דרישת שכר לשבוע">{money(report.wage)}</Item>
              <Item label="זמין להשאלה">{report.loan ? 'כן' : 'לא'}</Item>
            </dl>
          ) : job ? (
            <p className="num text-sm text-mist">הסקאוט בדרך. הדוח יגיע כשהבדיקה תסתיים.</p>
          ) : (
            <>
              <Button className="w-full bg-deep text-sm" disabled={blocked !== null} onClick={() => dispatch({ type: 'SEND_SCOUT', playerId: p.id })}>
                שלח סקאוט
              </Button>
              <p className="mt-1 text-xs text-mist">{blocked ? `${blocked}.` : 'הדוח יראה פוטנציאל מדויק, התאמה, מחיר ושכר.'}</p>
            </>
          )}
        </div>
      )}
    </section>
  )
}
