import { ArrowRight } from 'lucide-react'
import { Fragment } from 'react'
import { staminaTone } from '../format.js'

const BUTTONS = {
  primary: 'bg-buoy text-deep active:bg-[#e8bb24]',
  secondary: 'bg-raised text-foam active:bg-line',
  ghost: 'text-aqua active:bg-raised',
  danger: 'bg-rope text-deep active:bg-[#e6544c]',
}

export function Button({ variant = 'secondary', className = '', ...props }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold transition-colors disabled:opacity-45 ${BUTTONS[variant]} ${className}`}
      {...props}
    />
  )
}

// flush: בלי ריפוד, לרשימות שנוגעות בשולי הכרטיס
export const Card = ({ className = '', flush = false, ...props }) => (
  <section className={`rounded-2xl bg-surface ${flush ? 'overflow-hidden' : 'p-3'} ${className}`} {...props} />
)

export const SectionTitle = ({ children, action }) => (
  <div className="mt-4 mb-1.5 flex min-h-8 items-center first:mt-0 justify-between gap-2">
    <h2 className="font-bold">{children}</h2>
    {action}
  </div>
)

export function StaminaBar({ value, label = 'רעננות', className = '' }) {
  return (
    <span className={`block h-1.5 overflow-hidden rounded-full bg-deep ${className}`} role="img" aria-label={`${label} ${Math.round(value)}`}>
      <span className={`block h-full rounded-full ${staminaTone(value)}`} style={{ width: `${value}%` }} />
    </span>
  )
}

// רעננות וכושר משחק זה מתחת לזה, עם אות ומספר, לשורות ברשימה. המקרא: ConditionKey.
export function Condition({ player, className = '' }) {
  return (
    <span className={`grid grid-cols-[auto_1fr_auto] items-center gap-x-1 text-xs leading-none ${className}`}>
      {[['ר', 'רעננות', player.stamina], ['כ', 'כושר משחק', player.sharpness]].map(([letter, label, value]) => (
        <Fragment key={letter}>
          <span aria-hidden="true" className="text-mist">{letter}</span>
          <StaminaBar value={value} label={label} />
          <span aria-hidden="true" className="num w-[1.4rem] text-end">{Math.round(value)}</span>
        </Fragment>
      ))}
    </span>
  )
}
export const ConditionKey = ({ className = '' }) => <span className={`text-xs text-mist ${className}`}>ר = רעננות, כ = כושר משחק</span>

// בחירה אחת מתוך כמה אפשרויות
// note: שורה קטנה שנייה בכפתור, עם המצב הנוכחי של האפשרות
export function Segmented({ options, value, onChange, label, compact = false }) {
  return (
    <div role="group" aria-label={label} className={`flex shrink-0 gap-1 rounded-xl bg-deep ${compact ? 'p-0.5' : 'p-1'}`}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`min-h-10 flex-1 rounded-lg ${compact ? 'px-1' : 'px-2'} ${o.note ? 'text-xs leading-tight' : 'text-sm'} font-semibold whitespace-nowrap ${value === o.id ? 'bg-raised text-buoy' : 'text-mist'}`}
        >
          {o.name}
          {o.note && <span className="num block font-normal">{o.note}</span>}
        </button>
      ))}
    </div>
  )
}

const FORM = { W: ['נ', 'bg-kelp text-deep', 'ניצחון'], D: ['ת', 'bg-mist text-deep', 'תיקו'], L: ['ה', 'bg-rope text-deep', 'הפסד'] }

// small: בטבלה המלאה, כדי ששם הקבוצה יישאר קריא גם ברוחב טלפון
export const FormDots = ({ form, small = false }) => (
  <span className={`inline-flex ${small ? 'gap-0.5' : 'gap-1'}`}>
    {form.slice(-5).map((r, i) => (
      <span key={i} title={FORM[r][2]} className={`grid place-items-center font-bold ${small ? 'size-4 rounded text-[0.6875rem]' : 'size-5 rounded-md text-xs'} ${FORM[r][1]}`}>
        {FORM[r][0]}
      </span>
    ))}
  </span>
)

export function Select({ label, value, onChange, options }) {
  return (
    <label className="block min-w-0">
      <span className="mb-0.5 block text-xs text-mist">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="min-h-11 w-full rounded-xl border border-line bg-surface px-2 text-base text-foam">
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}

export const Meter = ({ value, tone = 'bg-aqua', className = '' }) => (
  <span aria-hidden="true" className={`block h-2 overflow-hidden rounded-full bg-deep ${className}`}>
    <span className={`block h-full rounded-full ${tone}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
  </span>
)

// שלד של מסך ניהול לרוחב: שורת כותרת דקה, ומתחתיה עמודות שנגללות בנפרד.
// tabs = תתי-לשוניות שמופיעות במקום הכותרת
export const Page = ({ title, tabs, onBack, actions, children }) => (
  <div className="mx-auto flex h-full max-w-6xl flex-col gap-2">
    <header className="flex min-h-11 shrink-0 items-center gap-3">
      {onBack && (
        <button type="button" onClick={onBack} aria-label="חזרה" className="-me-2 grid size-11 shrink-0 place-items-center">
          <ArrowRight size={22} />
        </button>
      )}
      <h1 className={tabs ? 'sr-only' : 'shrink-0 text-xl font-black'}>{title}</h1>
      {tabs}
      {actions}
    </header>
    {children}
  </div>
)

export const Columns = ({ className = 'grid-cols-2', children }) => <div className={`grid min-h-0 flex-1 gap-3 ${className}`}>{children}</div>

// הריפוד הקטן משאיר מקום לטבעות בחירה ומיקוד שלא ייחתכו בגלילה
export const Column = ({ className = '', ...props }) => <div className={`scroll-thin min-h-0 min-w-0 overflow-y-auto p-0.5 pb-4 ${className}`} {...props} />

export const Empty = ({ children }) => <p className="grid h-full min-h-24 place-items-center rounded-2xl border border-dashed border-line p-4 text-center text-mist">{children}</p>
