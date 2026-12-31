import { AWARD_NAMES, AWARD_TYPES } from '../../data/awards.js'
import { HAND_LABELS, POSITION_LABELS, attrGroups, attrLabel } from '../../data/labels.js'
import { LEAGUE_BY_ID } from '../../data/leagues.js'
import { bodyOf } from '../../data/physique.js'
import { useGame } from '../../state/useGame.js'
import { isCaptain } from '../../world/captain.js'
import { average, formatMoney } from '../format.js'
import { INJURIES, returnText } from '../../world/injuries.js'
import { seasonLabel } from '../../world/calendar.js'
import { careerStats, isLastSeason, isUnsigned } from '../../world/players.js'
import { DOUBT_DAYS, isDoubtful } from '../../world/squads.js'
import { StaminaBar } from './bits.jsx'
import Flag from './Flag.jsx'
import { InjuryTag, Stars, Trend } from './playerTags.jsx'
import PlayerAvatar from './PlayerAvatar.jsx'
import { marketValue } from '../../world/transfers.js'
import { ContractTag, ForeignTag, MoveTag, Tag } from './transferBits.jsx'

const Fact = ({ label, children }) => (
  <div>
    <dt className="text-xs text-mist">{label}</dt>
    <dd className="num text-sm font-semibold">{children}</dd>
  </div>
)

// "עד 2028/29": העונה האחרונה בחוזה
const contractText = (career, p) => (isUnsigned(p) ? 'בלי חוזה' : <span className={isLastSeason(p) ? 'text-doubt' : ''}>עד {seasonLabel(career.year + p.contract - 1)}</span>)

// שורה אחת: הקריירה בבוגרים, כולל העונה, ומתחתיה תג לכל פרס עם העונות שבהן זכה
function Career({ player: p }) {
  const { apps, goals, saves } = careerStats(p)
  const awards = AWARD_TYPES.map((type) => [type, (p.awards ?? []).filter((a) => a.type === type).map((a) => seasonLabel(a.year))]).filter(([, years]) => years.length)
  if (!apps && !awards.length) return null
  return (
    <section className="mt-2 rounded-xl bg-raised px-3 py-1.5" aria-label="קריירה">
      <p className="num text-sm">
        <span className="text-mist">קריירה: </span>
        <b>{apps === 1 ? 'הופעה אחת' : `${apps} הופעות`}</b>, <b>{p.position === 'GK' ? `${saves} הצלות` : `${goals} שערים`}</b>
      </p>
      {awards.length > 0 && (
        <ul className="mt-1 flex flex-wrap gap-1">
          {awards.map(([type, years]) => (
            <li key={type} className="num rounded bg-buoy px-1.5 text-xs leading-5 font-bold text-deep">
              {AWARD_NAMES[type]} {years.join(', ')}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

// כרטיס שחקן מלא. children (למשל מו"מ) מופיע מיד מתחת לכותרת, לפני הנתונים.
// club = המועדון שביחס אליו נקבע מי זר (ברירת מחדל: שלי). youth = שחקן נוער: כוכבים במקום פוטנציאל מדויק, בלי שווי ושכר.
export default function PlayerCard({ player: p, club, youth = false, children }) {
  const { career } = useGame()
  const form = average(p.ratings)
  const body = bodyOf(p)
  return (
    <article className="rounded-2xl bg-surface p-3">
      <header className="flex items-center gap-3">
        <PlayerAvatar player={p} size={88} />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-black">{p.name}</h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-mist">
            <Flag nation={p.nationality} />
            {LEAGUE_BY_ID[p.nationality].country}, גיל {p.age}
          </p>
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
            {POSITION_LABELS[p.position]}
            {isCaptain(career, p) && <Tag tone="bg-buoy text-deep">קפטן</Tag>}
            <ForeignTag player={p} club={club} />
            <InjuryTag player={p} />
            <ContractTag player={p} quiet />
            <MoveTag playerId={p.id} />
          </p>
        </div>
        <p className="num rounded-xl bg-deep px-3 py-1 text-3xl font-black text-buoy" aria-label={`דירוג כללי ${p.overall}`}>
          {p.overall}
        </p>
      </header>
      {children}
      {p.injury && (
        <p className={`mt-2 rounded-xl bg-raised px-3 py-1.5 text-sm font-semibold ${isDoubtful(p) ? 'text-doubt' : 'text-rope'}`}>
          {INJURIES[p.injury.type].name}. {isDoubtful(p) ? `בספק: במשחק יתפקד 10% פחות והפציעה עלולה להחמיר. יחלים לגמרי בתוך ${DOUBT_DAYS} ימים.` : `חזרה בעוד ${returnText(career, p)}.`}
        </p>
      )}
      <Career player={p} />
      <dl className="mt-3 grid grid-cols-3 gap-x-3 border-t border-line pt-2.5">
        <Fact label="יד חזקה">
          <span className={p.hand === 'left' ? 'text-buoy' : ''}>{HAND_LABELS[p.hand]}</span>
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
        {youth ? (
          <>
            <Fact label="פוטנציאל">
              <Stars player={p} />
            </Fact>
            <Fact label="העונה">
              <Trend player={p} />
            </Fact>
            <Fact label="יכולת אחרונה">{form ? form.toFixed(1) : 'אין'}</Fact>
            <Fact label="רעננות">{Math.round(p.stamina)}%</Fact>
            <Fact label="כושר משחק">{Math.round(p.sharpness)}%</Fact>
            <Fact label="שכר שבועי">{isUnsigned(p) ? 'בלי חוזה' : formatMoney(p.salary)}</Fact>
            {!isUnsigned(p) && <Fact label="חוזה">{contractText(career, p)}</Fact>}
          </>
        ) : (
          <>
            <Fact label="רעננות">
              {Math.round(p.stamina)}%
              <StaminaBar value={p.stamina} className="mt-0.5 w-14" />
            </Fact>
            <Fact label="כושר משחק">
              {Math.round(p.sharpness)}%
              <StaminaBar value={p.sharpness} label="כושר משחק" className="mt-0.5 w-14" />
            </Fact>
            <Fact label="מורל">{p.morale}</Fact>
            <Fact label="יכולת אחרונה">{form ? form.toFixed(1) : 'אין'}</Fact>
            <Fact label="פוטנציאל">{p.potential}</Fact>
            {p.clubId ? (
              <>
                <Fact label="שווי">{formatMoney(marketValue(career, p))}</Fact>
                <Fact label="שכר שבועי">{isUnsigned(p) ? 'בלי שכר' : formatMoney(p.salary)}</Fact>
                <Fact label="חוזה">{contractText(career, p)}</Fact>
              </>
            ) : (
              <Fact label="בלי קבוצה">{p.idle === 0 ? 'מהשבוע' : p.idle === 1 ? 'שבוע' : `${p.idle} שבועות`}</Fact>
            )}
          </>
        )}
        <Fact label="ניסיון">{Math.round(p.experience)}</Fact>
        <Fact label="מנהיגות">{p.leadership}</Fact>
        <Fact label="הופעות">{p.season.apps}</Fact>
        <Fact label={p.position === 'GK' ? 'הצלות' : 'שערים'}>{p.position === 'GK' ? p.season.saves : p.season.goals}</Fact>
        <Fact label="הרחקות">{p.season.exclusions}</Fact>
      </dl>
      {p.elsewhere?.season.apps > 0 && (
        <p className="num mt-2 text-xs text-mist">
          העונה {youth ? 'בבוגרים' : 'בנוער'}: {p.elsewhere.season.apps} הופעות, {p.position === 'GK' ? `${p.elsewhere.season.saves} הצלות` : `${p.elsewhere.season.goals} שערים`}
        </p>
      )}
    </article>
  )
}
