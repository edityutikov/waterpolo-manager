import { ATTR_LABELS, POSITION_LABELS } from '../../data/labels.js'
import { LEAGUE_BY_ID } from '../../data/leagues.js'
import { ATTRS } from '../../data/positions.js'
import { average, formatMoney } from '../format.js'
import { FlagStripe, StaminaBar } from './bits.jsx'
import Sheet from './Sheet.jsx'

const Fact = ({ label, children }) => (
  <div>
    <dt className="text-sm text-mist">{label}</dt>
    <dd className="num font-semibold">{children}</dd>
  </div>
)

export default function PlayerSheet({ player: p, onClose, children }) {
  const form = average(p.ratings)
  const nation = LEAGUE_BY_ID[p.nationality]
  return (
    <Sheet title={p.name} onClose={onClose}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="flex flex-wrap items-center gap-2 text-mist">
          <FlagStripe colors={nation.flag} />
          {nation.country}, גיל {p.age}, {POSITION_LABELS[p.position]}
        </p>
        <p className="num text-3xl font-black text-buoy" aria-label={`דירוג כללי ${p.overall}`}>
          {p.overall}
        </p>
      </div>
      <ul className="space-y-3">
        {ATTRS.map((key) => (
          <li key={key} className="grid grid-cols-[1fr_7rem_2rem] items-center gap-3">
            <span>{p.position === 'GK' && key === 'def' ? 'הצלות והגנה' : ATTR_LABELS[key]}</span>
            <span className="h-2 overflow-hidden rounded-full bg-deep">
              <span className="block h-full rounded-full bg-aqua" style={{ width: `${p.attrs[key]}%` }} />
            </span>
            <span className="num text-end font-bold">{Math.round(p.attrs[key])}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-5 grid grid-cols-3 gap-4 border-t border-line pt-4">
        <Fact label="כושר">
          {p.stamina}
          <StaminaBar value={p.stamina} className="mt-1 w-16" />
        </Fact>
        <Fact label="מורל">{p.morale}</Fact>
        <Fact label="יכולת אחרונה">{form ? form.toFixed(1) : 'אין'}</Fact>
        <Fact label="פוטנציאל">{p.potential}</Fact>
        <Fact label="שווי">{formatMoney(p.value)}</Fact>
        <Fact label="שכר שבועי">{formatMoney(p.salary)}</Fact>
        <Fact label="הופעות">{p.season.apps}</Fact>
        <Fact label={p.position === 'GK' ? 'הצלות' : 'שערים'}>{p.position === 'GK' ? p.season.saves : p.season.goals}</Fact>
        <Fact label="הרחקות">{p.season.exclusions}</Fact>
      </dl>
      {children}
    </Sheet>
  )
}
