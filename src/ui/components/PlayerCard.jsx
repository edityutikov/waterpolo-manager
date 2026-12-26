import { HAND_LABELS, POSITION_LABELS, attrGroups, attrLabel } from '../../data/labels.js'
import { LEAGUE_BY_ID } from '../../data/leagues.js'
import { bodyOf } from '../../data/physique.js'
import { useGame } from '../../state/useGame.js'
import { average, formatMoney } from '../format.js'
import { injuryText } from '../../world/injuries.js'
import { StaminaBar } from './bits.jsx'
import Flag from './Flag.jsx'
import { InjuryTag } from './playerTags.jsx'
import PlayerAvatar from './PlayerAvatar.jsx'
import { ForeignTag, MoveTag } from './transferBits.jsx'

const Fact = ({ label, children }) => (
  <div>
    <dt className="text-xs text-mist">{label}</dt>
    <dd className="num text-sm font-semibold">{children}</dd>
  </div>
)

// כרטיס שחקן מלא. children (למשל מו"מ) מופיע מיד מתחת לכותרת, לפני הנתונים.
// club = המועדון שביחס אליו נקבע מי זר (ברירת מחדל: שלי)
export default function PlayerCard({ player: p, club, children }) {
  const { career } = useGame()
  const form = average(p.ratings)
  const body = bodyOf(p)
  return (
    <article className="rounded-2xl bg-surface p-3">
      <header className="flex items-center gap-3">
        <PlayerAvatar player={p} colors={career.clubs[p.clubId].colors} size={72} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg leading-tight font-black">{p.name}</h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-mist">
            <Flag nation={p.nationality} />
            {LEAGUE_BY_ID[p.nationality].country}, גיל {p.age}
          </p>
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
            {POSITION_LABELS[p.position]}
            <ForeignTag player={p} club={club} />
            <InjuryTag injury={p.injury} />
            <MoveTag playerId={p.id} />
          </p>
        </div>
        <p className="num rounded-xl bg-deep px-3 py-1 text-3xl font-black text-buoy" aria-label={`דירוג כללי ${p.overall}`}>
          {p.overall}
        </p>
      </header>
      {children}
      {p.injury && <p className="mt-2 rounded-xl bg-raised px-3 py-1.5 text-sm font-semibold text-rope">{injuryText(p.injury)}</p>}
      <dl className="mt-3 grid grid-cols-3 gap-x-3 border-t border-line pt-2.5">
        <Fact label="יד חזקה">
          <span className={p.hand === 'left' ? 'rounded bg-buoy px-1.5 text-deep' : ''}>{HAND_LABELS[p.hand]}</span>
        </Fact>
        <Fact label="גובה">{body.height} ס״מ</Fact>
        <Fact label="משקל">{body.weight} ק״ג</Fact>
      </dl>
      <div className="mt-2.5 space-y-2 border-t border-line pt-2.5">
        {attrGroups(p.position).map(({ title, keys }) => (
          <section key={title}>
            <h3 className="mb-0.5 text-xs font-bold text-aqua">{title}</h3>
            <ul className="space-y-1">
              {keys.map((key) => (
                <li key={key} className="grid grid-cols-[1fr_38%_1.75rem] items-center gap-2 text-sm">
                  <span>{attrLabel(key, p.position)}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-deep">
                    <span className="block h-full rounded-full bg-aqua" style={{ width: `${p.attrs[key]}%` }} />
                  </span>
                  <span className="num text-end font-bold">{Math.round(p.attrs[key])}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-2 border-t border-line pt-3">
        <Fact label="כושר">
          {p.stamina}
          <StaminaBar value={p.stamina} className="mt-0.5 w-14" />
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
    </article>
  )
}
