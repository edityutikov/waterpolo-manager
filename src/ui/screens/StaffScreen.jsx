import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { EFFECTS, STAFF_ROLES, roleName } from '../../data/staff.js'
import { useGame } from '../../state/useGame.js'
import { boardRuns } from '../../world/manager.js'
import { MARKET_REFRESH, extendBlock, fireBlock, hireBlock, severance, staffBill, staffOf } from '../../world/staff.js'
import { Button, Card, Column, Columns, Page, SectionTitle } from '../components/bits.jsx'
import Flag from '../components/Flag.jsx'
import PlayerAvatar from '../components/PlayerAvatar.jsx'
import Sheet from '../components/Sheet.jsx'
import { Tag } from '../components/transferBits.jsx'
import { formatMoney } from '../format.js'

const percent = (v) => `\u2066${v >= 1 ? '+' : '-'}${Math.round(Math.abs(v - 1) * 100)}%\u2069`

// מה איש הצוות (או החוסר בו, רמה 0) עושה בפועל
function effectText(role, level) {
  const at = (key) => EFFECTS[role][key][level]
  switch (role) {
    case 'assistant': {
      const tips = ['בלי המלצות חיות במשחק', 'המלצות חיות בסיסיות במשחק', 'המלצות חיות בסיסיות במשחק'][level] ?? 'המלצות טקטיות חיות במשחק'
      return `אימוני שדה ותרגול ${percent(at('progress'))}${level ? `, קור רוח במשחק \u2066+${at('composure')}\u2069` : ''}, ${tips}`
    }
    case 'keepers':
      return level === 1 ? 'שוערים מתפתחים בקצב רגיל' : `התפתחות השוערים ${percent(at('progress'))}`
    case 'physio':
      return `סיכון פציעות ${percent(at('risk'))}, התאוששות ${percent(at('recovery'))}`
    case 'doctor':
      return `משך ההחלמה ${percent(at('healing'))}, סיכוי לעיכוב ${Math.round(at('setback') * 100)}%`
    case 'youth':
      return level === 1 ? 'הנוער מתקדם בקצב רגיל' : `התקדמות הנוער ${percent(at('progress'))}, דור כניסה ${at('intake') > 0 ? 'משופר' : 'חלש'}`
    case 'fitness':
      return `מהירות, סיבולת וכוח ${percent(at('progress'))}${level ? `, עייפות במים ${percent(at('drain'))}` : ''}`
    default:
      return level ? `${at('insights')} תובנות בדוח היריבה, מחיר צפוי במו״מ` : 'דוח יריבה בסיסי, בלי תובנות'
  }
}

const Level = ({ level }) => (
  <span role="img" aria-label={`רמה ${level} מתוך 5`} className="flex shrink-0 gap-0.5">
    {[1, 2, 3, 4, 5].map((n) => (
      <span key={n} className={`h-3 w-1.5 rounded-sm ${n <= level ? 'bg-buoy' : 'bg-line'}`} />
    ))}
  </span>
)

const contractText = (years) => (years === 1 ? 'חוזה עד סוף העונה' : years === 2 ? 'חוזה לשנתיים' : `חוזה ל-${years} עונות`)

// לשחקן עבר יש גם פורטרט, תגית והמועדון האחרון שלו
function Person({ person, club }) {
  const { former } = person
  const details = (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        <Flag nation={person.nationality} />
        <span className="truncate leading-tight font-bold">{person.name}</span>
        <Level level={person.level} />
      </span>
      <span className="num block truncate text-xs text-mist">
        גיל {person.age}, {formatMoney(person.salary)} לשבוע, {contractText(person.years)}
      </span>
    </>
  )
  if (!former) return details
  return (
    <div className="flex items-center gap-2">
      <PlayerAvatar player={former} portrait={{ name: former.face, flip: Boolean(former.mirrored) }} size={44} />
      <div className="min-w-0 flex-1">
        {details}
        <p className="flex min-w-0 items-center gap-1.5 text-xs text-mist">
          <Tag tone="bg-aqua text-deep">שחקן עבר</Tag>
          <span className="truncate">{club(former.clubId).name}</span>
        </p>
      </div>
    </div>
  )
}

export default function StaffScreen({ tabs }) {
  const { career, dispatch } = useGame()
  const [role, setRole] = useState(null) // סינון השוק לתפקיד אחד
  const [managing, setManaging] = useState(null)
  const club = (id) => career.clubs[id]
  const staff = staffOf(career)
  const person = managing && staff[managing]
  const market = career.staffMarket.filter((x) => !role || x.role === role)

  return (
    <Page
      title="צוות"
      tabs={tabs}
      actions={
        <p className="num min-w-0 flex-1 text-sm text-mist">
          שכר צוות: <b className="text-foam">{formatMoney(staffBill(career))}</b>
          {boardRuns(career) ? ` מתוך תקרה של ${formatMoney(career.board.staffCap)} לשבוע` : ' לשבוע, מהקופה הכללית'}
        </p>
      }
    >
      <Columns>
        <Column>
          <SectionTitle>
            {`הצוות שלך (\u2066${Object.keys(staff).length}/${STAFF_ROLES.length}\u2069)`}
          </SectionTitle>
          <ul className="space-y-1.5">
            {STAFF_ROLES.map(({ id, name }) => {
              const x = staff[id]
              return (
                <li key={id} className={`flex items-center gap-2 rounded-xl px-3 py-1.5 ${x ? 'bg-surface' : 'border border-dashed border-line'}`}>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-xs font-bold text-aqua">{name}</h3>
                    {x ? <Person person={x} club={club} /> : <p className="text-sm font-semibold text-rope">משבצת ריקה</p>}
                    <p className="text-xs text-mist">{effectText(id, x?.level ?? 0)}</p>
                  </div>
                  {x ? (
                    <Button className="shrink-0 px-3 text-sm" onClick={() => setManaging(id)}>
                      ניהול
                    </Button>
                  ) : (
                    <Button className="shrink-0 px-3 text-sm" aria-pressed={role === id} aria-label={`חיפוש ${name}`} onClick={() => setRole(id)}>
                      <UserPlus size={16} aria-hidden="true" />
                      חיפוש
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        </Column>
        <Column key={role}>
          <SectionTitle
            action={
              role && (
                <Button variant="ghost" className="px-2 text-sm" onClick={() => setRole(null)}>
                  לכל התפקידים
                </Button>
              )
            }
          >
            שוק הצוות{role && `: ${roleName(role)}`}
          </SectionTitle>
          <p className="mb-2 text-xs text-mist">הרשימה מתחלפת כל {MARKET_REFRESH} שבועות ובתחילת כל עונה. שחקני עבר נשארים בה עד סוף העונה.</p>
          <Card flush>
            <ul>
              {market.map((x) => {
                const blocked = hireBlock(career, x)
                return (
                  <li key={x.id} className="flex items-center gap-2 border-t border-line px-3 py-1.5 first:border-t-0">
                    <div className="min-w-0 flex-1">
                      {!role && <h3 className="text-xs font-bold text-aqua">{roleName(x.role)}</h3>}
                      <Person person={x} club={club} />
                      <p className={`text-xs ${blocked ? 'text-rope' : 'text-mist'}`}>{blocked ? `${blocked}.` : effectText(x.role, x.level)}</p>
                    </div>
                    {!blocked && (
                      <Button variant="primary" className="shrink-0 px-3 text-sm" aria-label={`גיוס ${x.name}`} onClick={() => dispatch({ type: 'HIRE_STAFF', personId: x.id })}>
                        גיוס
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          </Card>
          {market.length === 0 && <p className="text-sm text-mist">אין כרגע מועמדים לתפקיד הזה.</p>}
        </Column>
      </Columns>
      {person && <Manage career={career} person={person} dispatch={dispatch} onClose={() => setManaging(null)} />}
    </Page>
  )
}

function Manage({ career, person, dispatch, onClose }) {
  const cost = severance(career, person)
  const noExtend = extendBlock(career, person)
  const noFire = fireBlock(career, person)
  const act = (type) => {
    dispatch({ type, role: person.role })
    onClose()
  }
  return (
    <Sheet title={roleName(person.role)} onClose={onClose}>
      <Person person={person} club={(id) => career.clubs[id]} />
      <p className="mt-1 text-sm">{effectText(person.role, person.level)}</p>
      <p className="num mt-3 rounded-xl bg-raised px-3 py-2 text-sm">
        {cost ? (
          <>
            פיטורים עכשיו יעלו <b className="text-rope">{formatMoney(cost)}</b> פיצויים מהקופה הכללית: השכר עד סוף העונה, ולפחות 8 שבועות.
          </>
        ) : (
          'החוזה הסתיים, והשחרור בחינם.'
        )}
      </p>
      {noExtend && <p className="mt-2 text-sm text-mist">{noExtend}.</p>}
      {noFire && <p className="num mt-2 text-sm text-rope">{noFire}.</p>}
      <div className="mt-3 flex gap-2">
        {!noExtend && (
          <Button variant="primary" className="flex-1 text-sm" onClick={() => act('EXTEND_STAFF')}>
            הארכה בשנתיים
          </Button>
        )}
        <Button variant={cost ? 'danger' : 'secondary'} className="flex-1 text-sm" disabled={noFire !== null} onClick={() => act('FIRE_STAFF')}>
          {cost ? 'פיטורים' : 'שחרור בחינם'}
        </Button>
      </div>
    </Sheet>
  )
}
