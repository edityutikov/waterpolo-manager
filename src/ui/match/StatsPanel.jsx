import { X } from 'lucide-react'
import { useState } from 'react'
import { POSITION_LABELS } from '../../data/labels.js'
import { liveRating } from '../../world/rating.js'
import { Segmented } from '../components/bits.jsx'
import FoulDots from './FoulDots.jsx'

const ltr = (text) => `\u2066${text}\u2069`
const ratio = (part, all) => ltr(`${part}/${all}`)
const percent = (part, all) => (all ? `${Math.round((100 * part) / all)}%` : '')

const ratingTone = (r) => (r === null ? 'text-mist' : r >= 7 ? 'bg-kelp text-deep' : r >= 5.5 ? 'bg-buoy text-deep' : 'bg-rope text-deep')
export const Rating = ({ value, className = 'min-w-9' }) => (
  <span title="ציון המשחק" className={`num inline-block rounded-md px-0.5 text-center font-black ${ratingTone(value)} ${className}`}>
    {value === null ? '—' : value.toFixed(1)}
  </span>
)

// שורות הטבלה הקבוצתית: [תווית, ערך, פירוט באחוזים]
const TEAM_ROWS = [
  ['אחד יותר (שערים/ניסיונות)', (s) => ratio(s.powerGoals, s.powerPlays), (s) => percent(s.powerGoals, s.powerPlays)],
  ['שערים/זריקות', (s) => ratio(s.goals, s.shots), (s) => percent(s.goals, s.shots)],
  ['מתפרצות (שערים/ניסיונות)', (s) => ratio(s.counterGoals, s.counters), (s) => percent(s.counterGoals, s.counters)],
  ['פנדלים 5 מ׳', (s) => ratio(s.penaltyGoals, s.penalties), (s) => percent(s.penaltyGoals, s.penalties)],
  ['עצירות שוערים', (s) => ratio(s.saves, s.saves + s.conceded), (s) => percent(s.saves, s.saves + s.conceded)],
  ['חטיפות', (s) => s.steals],
  ['חסימות', (s) => s.blocks],
  ['איבודי כדור', (s) => s.turnovers],
  ['עבירות אישיות', (s) => s.fouls],
]

function Value({ stats, row: [, value, detail], end }) {
  const extra = detail?.(stats)
  return (
    <dd className={`num flex items-baseline gap-2 ${end ? 'justify-end' : ''}`}>
      <b>{value(stats)}</b>
      {extra && <span className="text-xs text-mist">{extra}</span>}
    </dd>
  )
}

// רבע ראשון מימין
const Quarters = ({ list }) => (
  <b className="num flex gap-3">
    {list.map((goals, i) => (
      <span key={i}>{goals}</span>
    ))}
  </b>
)

function TeamStats({ mine, rival }) {
  return (
    <dl className="text-sm">
      <div className="sticky top-0 grid grid-cols-[1fr_auto_1fr] gap-2 bg-surface px-2 pb-1 font-bold">
        <span className="truncate text-buoy">{mine.club.short}</span>
        <span className="num">{ltr(`${rival.score} : ${mine.score}`)}</span>
        <span className="truncate text-end">{rival.club.short}</span>
      </div>
      <Row label="לפי רבעים" mine={<Quarters list={mine.quarters} />} rival={<Quarters list={rival.quarters} />} />
      {TEAM_ROWS.map((row) => (
        <Row key={row[0]} label={row[0]} mine={<Value stats={mine.stats} row={row} />} rival={<Value stats={rival.stats} row={row} end />} />
      ))}
    </dl>
  )
}

const Row = ({ label, mine, rival }) => (
  <div className="grid min-h-7 grid-cols-[1fr_auto_1fr] items-center gap-2 border-t border-line px-2">
    {mine}
    <dt className="text-center text-xs text-mist">{label}</dt>
    <span className="flex justify-end">{rival}</span>
  </div>
)

const COLUMNS = [
  ['ביש׳', 'בישולים', 'assists'],
  ['סחט', 'סחיטת הרחקות ופנדלים', 'drawn'],
  ['חט׳', 'חטיפות', 'steals'],
  ['חס׳', 'חסימות', 'blocks'],
  ['איב׳', 'איבודי כדור', 'turnovers'],
]

// שוערים למעלה, ואחריהם שחקני השדה לפי הציון. מי שלא נכנס למים בסוף.
function PlayerStats({ team, margin }) {
  const rows = team.roster.map((p) => ({ p, rating: liveRating(p, margin) })).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.p.overall - a.p.overall)
  const groups = [
    [ltr('עצ׳/מסגרת'), 'עצירות מתוך זריקות למסגרת', rows.filter(({ p }) => p.position === 'GK')],
    ['שע׳/זר׳', 'שערים מתוך זריקות', rows.filter(({ p }) => p.position !== 'GK')],
  ]
  return (
    <table className="w-full border-separate border-spacing-0 text-sm">
      {groups.map(([main, title, list], i) => (
        <tbody key={title}>
          <tr className="text-xs text-mist">
            <th scope="col" className="sticky top-0 z-10 bg-surface px-1 py-1 text-start font-semibold">
              {i ? 'שחקני שדה' : 'שוערים'}
            </th>
            {[['ציון', 'ציון משחק'], [i ? main : 'עצירות', title], ...COLUMNS, ['עביר׳', 'עבירות אישיות']].map(([short, full]) => (
              <th key={full} scope="col" title={full} className="sticky top-0 z-10 bg-surface px-0.5 py-1 text-center font-semibold whitespace-nowrap">
                {short}
              </th>
            ))}
          </tr>
          {list.map(({ p, rating }) => (
            <tr key={p.id} className={rating === null ? 'opacity-50' : ''}>
              <th scope="row" className="h-8 max-w-0 border-t border-line px-1 text-start font-semibold">
                <span className="flex items-baseline gap-1.5">
                  <span className="num w-5 shrink-0 text-center text-xs text-mist">{p.number}</span>
                  <span className="truncate">{p.name}</span>
                  <span className="shrink-0 text-xs font-normal text-mist">{p.position !== 'GK' && POSITION_LABELS[p.position]}</span>
                </span>
              </th>
              <td className="w-11 border-t border-line text-center">
                <Rating value={rating} />
              </td>
              <td className={`num border-t border-line text-center font-bold whitespace-nowrap ${i ? 'w-14' : 'w-24'}`}>
                {i ? ratio(p.stat.goals, p.stat.shots) : <Saves stat={p.stat} />}
              </td>
              {COLUMNS.map(([, , key]) => (
                <td key={key} className={`num w-9 border-t border-line text-center ${p.stat[key] ? '' : 'text-mist'}`}>
                  {p.stat[key]}
                </td>
              ))}
              <td className="w-11 border-t border-line text-center">
                <FoulDots fouls={p.fouls} />
              </td>
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  )
}

function Saves({ stat: { saves, conceded } }) {
  const all = saves + conceded
  return (
    <>
      {ratio(saves, all)} {all > 0 && <span className="text-xs font-normal text-mist">({percent(saves, all)})</span>}
    </>
  )
}

const TABS = [
  { id: 'team', name: 'קבוצתי' },
  { id: 'mine', name: 'הקבוצה שלי' },
  { id: 'rival', name: 'יריבה' },
]

// הסטטיסטיקה המלאה של שתי הקבוצות, חיה ובסיום המשחק. teams = snapshot().teams
export default function StatsPanel({ teams, userTeam, onClose }) {
  const [tab, setTab] = useState('team')
  const mine = teams[userTeam]
  const rival = teams[1 - userTeam]
  const margin = mine.score - rival.score
  return (
    <>
      <div className="mb-1.5 flex shrink-0 items-center gap-2">
        <div className="min-w-0 flex-1">
          <Segmented compact label="סטטיסטיקה" options={TABS} value={tab} onChange={setTab} />
        </div>
        {onClose && (
          <button type="button" aria-label="סגירת הסטטיסטיקה" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-xl bg-raised text-foam">
            <X size={20} aria-hidden="true" />
          </button>
        )}
      </div>
      <div key={tab} className="scroll-thin min-h-0 flex-1 overflow-y-auto pb-3">
        {tab === 'team' ? <TeamStats mine={mine} rival={rival} /> : <PlayerStats team={tab === 'mine' ? mine : rival} margin={tab === 'mine' ? margin : -margin} />}
      </div>
    </>
  )
}
