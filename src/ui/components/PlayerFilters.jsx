import { POSITION_LABELS } from '../../data/labels.js'
import { LEAGUES } from '../../data/leagues.js'
import { Select } from './bits.jsx'

const ALL = ['', 'הכול']
const FIELDS = [
  ['leagueId', 'ליגה', [ALL, ...LEAGUES.map((l) => [l.id, l.country])]],
  ['position', 'עמדה', [ALL, ...Object.entries(POSITION_LABELS)]],
  ['maxAge', 'גיל', [ALL, ...[20, 23, 26, 30].map((v) => [v, `עד ${v}`])]],
  ['minOverall', 'דירוג', [ALL, ...[55, 60, 65, 70, 75, 80, 85].map((v) => [v, `${v} ומעלה`])]],
  ['maxValue', 'מחיר', [ALL, [50000, 'עד 50 אלף €'], [100000, 'עד 100 אלף €'], [200000, 'עד 200 אלף €'], [400000, 'עד 400 אלף €'], [800000, 'עד 800 אלף €']]],
  ['sort', 'מיון', [['overall', 'דירוג'], ['potential', 'פוטנציאל'], ['value', 'מחיר נמוך'], ['age', 'גיל צעיר']]],
]

export default function PlayerFilters({ value, onChange }) {
  const set = (key, v) => onChange({ ...value, [key]: v })
  return (
    <div>
      <div className="grid grid-cols-3 gap-1.5">
        {FIELDS.map(([key, label, options]) => (
          <Select key={key} label={label} value={value[key]} options={options} onChange={(v) => set(key, v)} />
        ))}
      </div>
      <label className="mt-1 flex min-h-10 text-sm items-center gap-3">
        <input type="checkbox" checked={value.onlyInterested} onChange={(e) => set('onlyInterested', e.target.checked)} className="size-5 accent-buoy" />
        רק שחקנים שמוכנים לבוא אליך
      </label>
    </div>
  )
}
