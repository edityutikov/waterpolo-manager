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
  <section className={`rounded-2xl bg-surface ${flush ? 'overflow-hidden' : 'p-4'} ${className}`} {...props} />
)

export const SectionTitle = ({ children, action }) => (
  <div className="mt-6 mb-2 flex min-h-8 items-center justify-between gap-2">
    <h2 className="text-lg font-bold">{children}</h2>
    {action}
  </div>
)

export function StaminaBar({ value, className = '' }) {
  return (
    <span className={`block h-1.5 overflow-hidden rounded-full bg-deep ${className}`} role="img" aria-label={`כושר ${Math.round(value)}`}>
      <span className={`block h-full rounded-full ${staminaTone(value)}`} style={{ width: `${value}%` }} />
    </span>
  )
}

// בחירה אחת מתוך כמה אפשרויות
export function Segmented({ options, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-xl bg-deep p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`min-h-11 flex-1 rounded-lg px-2 text-sm font-semibold ${value === o.id ? 'bg-raised text-buoy' : 'text-mist'}`}
        >
          {o.name}
        </button>
      ))}
    </div>
  )
}

export const FlagStripe = ({ colors }) => (
  <span aria-hidden="true" className="inline-flex h-3.5 w-5 shrink-0 overflow-hidden rounded-[3px] ring-1 ring-line">
    {colors.map((c, i) => (
      <span key={i} className="flex-1" style={{ background: c }} />
    ))}
  </span>
)

const FORM = { W: ['נ', 'bg-kelp text-deep', 'ניצחון'], D: ['ת', 'bg-mist text-deep', 'תיקו'], L: ['ה', 'bg-rope text-deep', 'הפסד'] }

export const FormDots = ({ form }) => (
  <span className="inline-flex gap-1">
    {form.slice(-5).map((r, i) => (
      <span key={i} title={FORM[r][2]} className={`grid size-5 place-items-center rounded-md text-xs font-bold ${FORM[r][1]}`}>
        {FORM[r][0]}
      </span>
    ))}
  </span>
)
