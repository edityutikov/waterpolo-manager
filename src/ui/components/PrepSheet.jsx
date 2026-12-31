import { useMemo, useState } from 'react'
import { CAMP_DRILLS, CAMP_FOCUSES, CAMP_LEVELS, FORMATS, PREP_NAMES, YOUTH_SIDE, formatOf } from '../../data/prep.js'
import { LEAGUE_BY_ID } from '../../data/leagues.js'
import { useGame } from '../../state/useGame.js'
import { campCost, campEffect, campPlace, campRivals } from '../../world/camp.js'
import { campDiscount } from '../../world/sponsors.js'
import { breakBlock, canCancel, friendlyRivals, prepTitle, sideClub, tournamentBlock, weekBlock } from '../../world/prep.js'
import { candidates, forecast } from '../../world/tournament.js'
import { weekView } from '../../world/weekView.js'
import { formatDay, formatMoney } from '../format.js'
import { DRILL_NAMES } from '../weekKinds.js'
import { Button, Segmented } from './bits.jsx'
import ClubBadge from './ClubBadge.jsx'
import Sheet from './Sheet.jsx'

const signed = (v) => `\u2066${v > 0 ? '+' : ''}${Math.round(v)}\u2069`
const price = (cost) => (cost ? formatMoney(cost) : 'חינם')
const TYPES = ['friendly', 'camp', 'tournament'].map((id) => ({ id, name: PREP_NAMES[id] }))

const Choice = ({ on, disabled, onClick, className = '', children }) => (
  <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick} className={`min-h-11 rounded-xl px-2.5 py-1.5 text-start disabled:opacity-45 ${on ? 'bg-raised ring-2 ring-buoy' : 'bg-deep'} ${className}`}>
    {children}
  </button>
)

// שורת האישור קבועה בתחתית החלון, עם המחיר או הסיבה שאי אפשר
function Confirm({ blocked, label, onClick, children }) {
  return (
    <div className="sticky -bottom-4 -mx-4 mt-3 -mb-4 flex items-center gap-3 border-t border-line bg-surface px-4 py-2">
      <p className="num min-w-0 flex-1 text-sm leading-tight">{blocked ? <span className="text-rope">{blocked}.</span> : children}</p>
      <Button variant="primary" className="shrink-0" disabled={Boolean(blocked)} onClick={onClick}>
        {label}
      </Button>
    </div>
  )
}

// week = השבוע שנבחר. החלון קובע בו אירוע, או מציג את מה שכבר נקבע ומאפשר לבטל.
export default function PrepSheet({ week, onClose }) {
  const { career, dispatch } = useGame()
  const [type, setType] = useState('friendly')
  const event = career.prep.find((e) => e.week === week)
  const date = weekView(career, week).date
  const send = (action) => {
    dispatch({ week, ...action })
    onClose()
  }
  return (
    <Sheet wide title={`${event ? PREP_NAMES[event.type] : 'קביעת אירוע הכנה'}, ${formatDay(date)}`} onClose={onClose}>
      {event ? (
        <Booked career={career} event={event} onCancel={() => send({ type: 'CANCEL_PREP' })} />
      ) : (
        <>
          <Segmented compact label="סוג האירוע" options={TYPES} value={type} onChange={setType} />
          <div className="mt-2">
            {type === 'friendly' && <Friendly career={career} week={week} send={send} />}
            {type === 'camp' && <Camp career={career} week={week} send={send} />}
            {type === 'tournament' && <Tournament career={career} week={week} send={send} />}
          </div>
        </>
      )}
    </Sheet>
  )
}

function Booked({ career, event, onCancel }) {
  const rivals = event.type === 'tournament' ? event.tournament.clubs : event.games.map((g) => g.away)
  return (
    <>
      <p className="font-bold">{prepTitle(career, event)}</p>
      {event.type !== 'friendly' && rivals.length > 0 && <p className="mt-1 text-sm text-mist">יריבות: {rivals.map((id) => sideClub(career, id).short).join(', ')}</p>}
      <p className="num mt-1 text-sm text-mist">עלות: {price(event.cost)}</p>
      {event.note && <p className="mt-2 text-sm">{event.note}</p>}
      {canCancel(event) && (
        <Button className="mt-3 w-full" onClick={onCancel}>
          ביטול האירוע{event.cost > 0 && ` והחזר ${formatMoney(event.cost)}`}
        </Button>
      )}
    </>
  )
}

const KIND_TEXT = { local: 'מהליגה שלך', strong: 'מהליגה, חזקה ממך', euro: 'מבחן אירופי', youth: 'בודקים מחליפים וצעירים' }

function Friendly({ career, week, send }) {
  const rivals = useMemo(() => friendlyRivals(career, week), [career, week])
  const [rivalId, setRivalId] = useState(null)
  const rival = rivals.find((r) => r.id === rivalId)
  const { budget } = career.clubs[career.clubId]
  const blocked = weekBlock(career, week) ?? (rival ? (rival.cost > budget ? 'אין מספיק כסף בקופה' : null) : 'צריך לבחור יריבה')
  return (
    <>
      <div className="grid grid-cols-2 gap-1.5">
        {rivals.map(({ id, kind, cost }) => {
          const club = sideClub(career, id)
          return (
            <Choice key={id} on={id === rivalId} onClick={() => setRivalId(id)} className="flex items-center gap-2">
              <ClubBadge club={club} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate leading-tight font-bold">{club.short}</span>
                <span className="num block truncate text-xs text-mist">
                  {id !== YOUTH_SIDE && `יוקרה ${club.prestige}, `}
                  {kind === 'euro' ? LEAGUE_BY_ID[club.leagueId].country : KIND_TEXT[kind]}
                </span>
              </span>
              <span className="num shrink-0 text-sm font-bold">{price(cost)}</span>
            </Choice>
          )
        })}
      </div>
      <p className="mt-2 text-xs text-mist">מעלה כושר משחק, בעיקר למי שלא שיחק הרבה. פחות עייפות וסיכון פציעה ממשחק רשמי, ולא נספר בסטטיסטיקה.</p>
      <Confirm blocked={blocked} label="קביעת משחק" onClick={() => send({ type: 'BOOK_FRIENDLY', rivalId })}>
        עלות: <b>{price(rival?.cost ?? 0)}</b>
      </Confirm>
    </>
  )
}

function effectText(give, focus) {
  if (focus === 'fitness') return `כושר משחק ${signed(give.sharpness)}, שיפור פיזי, רעננות ${signed(-give.drain)} בסוף השבוע`
  if (focus === 'tactics') return `${signed(give.drill)} לכל מד שנבחר`
  return `מורל ${signed(give.morale)}, פציעות מתקצרות ב-${give.heal} ימים`
}

function Camp({ career, week, send }) {
  const [level, setLevel] = useState('local')
  const [focus, setFocus] = useState('fitness')
  const [drills, setDrills] = useState([])
  const rivals = useMemo(() => Object.fromEntries(CAMP_LEVELS.map((l) => [l.id, campRivals(career, week, l.id)])), [career, week])
  const cost = campCost(career, level)
  const chosen = focus === 'tactics' ? drills : []
  const official = !weekBlock(career, week) && career.fixtures.some((f) => [f.home, f.away].includes(career.clubId) && !f.result && weekView(career, week + 1).games.includes(f))
  const blocked =
    weekBlock(career, week) ?? breakBlock(career, week, 'camp') ?? (cost > career.clubs[career.clubId].budget ? 'אין מספיק כסף בקופה' : focus === 'tactics' && drills.length < CAMP_DRILLS ? `צריך לבחור ${CAMP_DRILLS} מדי תרגול` : null)
  return (
    <>
      <div className="grid grid-cols-3 gap-1.5">
        {CAMP_LEVELS.map((l) => (
          <Choice key={l.id} on={l.id === level} onClick={() => setLevel(l.id)}>
            <span className="block leading-tight font-bold">{l.name}</span>
            <span className="num block text-sm text-buoy">{formatMoney(campCost(career, l.id))}</span>
            <span className="block text-xs leading-tight text-mist">{rivals[l.id].length ? `${campPlace(career, l.id, rivals[l.id])}. מול ${rivals[l.id].map((id) => career.clubs[id].short).join(' ו')}` : l.hint}</span>
          </Choice>
        ))}
      </div>
      <div className="mt-1.5 grid grid-cols-3 gap-1.5">
        {CAMP_FOCUSES.map((f) => (
          <Choice key={f.id} on={f.id === focus} onClick={() => setFocus(f.id)}>
            <span className="block text-sm leading-tight font-bold">{f.name}</span>
            <span className="num block text-xs leading-tight text-mist">{effectText(campEffect(career, level, f.id), f.id)}</span>
          </Choice>
        ))}
      </div>
      {focus === 'tactics' && (
        <div role="group" aria-label="מדי התרגול של המחנה" className="mt-1.5 grid grid-cols-4 gap-1.5">
          {DRILL_NAMES.map(([id, name]) => (
            <Choice key={id} on={drills.includes(id)} onClick={() => setDrills(drills.includes(id) ? drills.filter((x) => x !== id) : [...drills, id].slice(-CAMP_DRILLS))} className="text-sm">
              <span className="font-semibold">{name}</span> <span className="num text-xs text-mist">{Math.round(career.training[id])}</span>
            </Choice>
          ))}
        </div>
      )}
      <p className={`mt-2 text-xs ${focus === 'fitness' && official ? 'font-semibold text-doubt' : 'text-mist'}`}>
        {focus === 'fitness' && official ? 'בשבוע שאחרי המחנה יש משחק רשמי, והקבוצה תעלה אליו עייפה. עדיף מחנה כושר בתחילת הפגרה.' : 'מאמן הכושר, עוזר המאמן והפיזיותרפיסט משפרים את המחנה. המספרים כאן כבר כוללים אותם.'}
      </p>
      <Confirm blocked={blocked} label="קביעת מחנה" onClick={() => send({ type: 'BOOK_CAMP', level, focus, drills: chosen })}>
        עלות: <b>{formatMoney(cost)}</b> מתוך {formatMoney(career.clubs[career.clubId].budget)} בקופה{campDiscount(career) > 0 && `, כולל ${Math.round(campDiscount(career) * 100)}% הנחת ספונסר`}
      </Confirm>
    </>
  )
}

function Tournament({ career, week, send }) {
  const [format, setFormat] = useState('group4')
  const [picked, setPicked] = useState([])
  const list = useMemo(() => candidates(career, week), [career, week])
  const size = formatOf(format).teams - 1
  const clubs = picked.slice(0, size)
  const plan = forecast(career, format, clubs)
  const blocked = weekBlock(career, week) ?? breakBlock(career, week, 'tournament') ?? tournamentBlock(career, week, format, clubs)
  const toggle = (id) => setPicked(clubs.includes(id) ? clubs.filter((x) => x !== id) : clubs.length < size ? [...clubs, id] : clubs)
  return (
    <>
      <div className="grid grid-cols-3 gap-1.5">
        {FORMATS.map((f) => (
          <Choice key={f.id} on={f.id === format} onClick={() => setFormat(f.id)}>
            <span className="block text-sm leading-tight font-bold">
              {f.name} <span className="num font-normal text-mist">({f.games} משחקים)</span>
            </span>
            <span className="block text-xs leading-tight text-mist">{f.hint}</span>
          </Choice>
        ))}
      </div>
      <p className="num mt-2 mb-1 text-sm">
        הזמנות: <b>{`\u2066${clubs.length}/${size}\u2069`}</b> <span className="text-xs text-mist">המחיר הוא מענק ההופעה</span>
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {list.map(({ id, fee }) => {
          const club = career.clubs[id]
          const on = clubs.includes(id)
          return (
            <Choice key={id} on={on} disabled={fee === null || (!on && clubs.length >= size)} onClick={() => toggle(id)} className="flex items-center gap-2">
              <ClubBadge club={club} size={26} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm leading-tight font-bold">{club.short}</span>
                <span className="num block truncate text-xs text-mist">
                  יוקרה {club.prestige}, {LEAGUE_BY_ID[club.leagueId].country}
                </span>
              </span>
              <span className="num shrink-0 text-xs font-bold">{fee === null ? <span className="text-rope">מסרבת</span> : formatMoney(fee)}</span>
            </Choice>
          )
        })}
      </div>
      <Confirm blocked={blocked} label="ארגון הטורניר" onClick={() => send({ type: 'BOOK_TOURNAMENT', format, clubs })}>
        עלות {formatMoney(plan.cost)}, כרטיסים כ-{formatMoney(plan.income)}
        <span className="block">
          תחזית: <b className={plan.net < 0 ? 'text-rope' : 'text-kelp'}>{formatMoney(plan.net, { plus: true })}</b> <span className="text-xs text-mist">כ-{plan.crowd} צופים ליום</span>
        </span>
      </Confirm>
    </>
  )
}
