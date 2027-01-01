import { ChevronLeft } from 'lucide-react'
import { useState } from 'react'
import { COACH_GOALS, REQUESTS } from '../../../data/board.js'
import { useGame } from '../../../state/useGame.js'
import { goalViews, trustReasons, trustTone, ultimatumText } from '../../../world/board.js'
import { awaitingCoach, requestBlock, requestPreview } from '../../../world/boardDeals.js'
import { setWageCap, wageCapRange } from '../../../world/finance.js'
import { resignCost } from '../../../world/manager.js'
import { Button, Card, Column, Columns, Meter, Segmented, SectionTitle } from '../../components/bits.jsx'
import ManagerCard from '../../components/ManagerCard.jsx'
import Sheet from '../../components/Sheet.jsx'
import { formatDay, formatMoney } from '../../format.js'
import CoachContractSheet from './CoachContractSheet.jsx'
import { forYears } from './shared.jsx'

const TONES = { high: 'bg-kelp', mid: 'bg-buoy', low: 'bg-rope' }
const STATES = {
  done: ['הושג', 'text-kelp'],
  missed: ['הוחמץ', 'text-rope'],
  good: ['בדרך', 'text-aqua'],
  risk: ['בסיכון', 'text-doubt'],
  open: ['פתוח', 'text-mist'],
  skip: ['לא נמדד', 'text-mist'],
}
const signed = (v) => `\u2066${v > 0 ? '+' : ''}${Math.round(v * 10) / 10}\u2069`

export default function BoardView() {
  const { career } = useGame()
  const [request, setRequest] = useState(null) // סוג הבקשה שהחלון פתוח עליה
  const [talking, setTalking] = useState(false)
  const [resigning, setResigning] = useState(false)
  const { board } = career
  const trust = Math.round(board.trust)
  const reasons = trustReasons(career)
  const ultimatum = ultimatumText(career)
  const { contract } = board

  return (
    <>
      <Columns>
        <Column>
          <Card>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-bold">אמון ההנהלה</h2>
              <p className="num text-sm text-mist">
                <b className="text-2xl text-foam">{trust}</b> מתוך 100
              </p>
            </div>
            <Meter value={trust} tone={TONES[trustTone(board.trust)]} className="mt-1" />
            {reasons.length > 0 && (
              <ul aria-label="מה השפיע לאחרונה" className="mt-2 space-y-0.5 text-sm">
                {reasons.map((r) => (
                  <li key={r.key} className="flex justify-between gap-2">
                    <span className="min-w-0">{r.text}</span>
                    <span className={`num shrink-0 font-bold ${r.delta > 0 ? 'text-kelp' : 'text-rope'}`}>{signed(r.delta)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {ultimatum && (
            <p role="status" className="num mt-2 rounded-xl bg-rope px-3 py-2 font-bold text-deep">
              {ultimatum}
            </p>
          )}

          <SectionTitle>יעדי העונה</SectionTitle>
          {board.goals.length === 0 && <p className="rounded-2xl bg-surface p-3 text-sm text-mist">היעדים והתקציבים ייקבעו כשהעונה הבאה תיפתח.</p>}
          <Card flush className={board.goals.length ? '' : 'hidden'}>
            <ul>
              {goalViews(career).map((g) => (
                <li key={g.id} className="border-t border-line px-3 py-1.5 first:border-t-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-aqua">{g.title}</h3>
                    <span className={`shrink-0 text-xs font-bold ${STATES[g.state][1]}`}>{STATES[g.state][0]}</span>
                  </div>
                  <p className="num text-sm font-semibold">{g.text}</p>
                  <p className="num text-xs text-mist">{g.progress}</p>
                </li>
              ))}
            </ul>
          </Card>
        </Column>

        <Column>
          <SectionTitle>חוזה המאמן</SectionTitle>
          <Card>
            <p className={`num text-sm ${board.goals.length ? '' : 'hidden'}`}>
              {contract.years === 1 ? 'מסתיים בסוף העונה הזאת' : `נשארו ${contract.years} עונות, כולל הנוכחית`}, יעד {COACH_GOALS[contract.goal].name}
            </p>
            {contract.bonus > 0 && <p className="num text-sm text-mist">בונוס לתקציב ההעברות: {contract.bonus}%</p>}
            {contract.next && (
              <p className="num text-sm text-kelp">
                {board.goals.length ? 'חתום להמשך' : 'החוזה מתחיל בעונה הבאה,'} {forYears(contract.next.years)}, יעד {COACH_GOALS[contract.next.goal].name}, בונוס {contract.next.bonus}%
              </p>
            )}
            {board.talk && (
              <>
                <p className="mt-1 text-sm text-buoy">{awaitingCoach(career) ? 'העונה נגמרה. צריך להחליט על ההמשך.' : 'ההנהלה מציעה להאריך את החוזה.'}</p>
                <Button variant="primary" className="mt-2 w-full text-sm" onClick={() => setTalking(true)}>
                  למשא ומתן
                </Button>
              </>
            )}
            <Button variant="ghost" className="mt-1 w-full text-sm" onClick={() => setResigning(true)}>
              התפטרות
            </Button>
          </Card>

          <SectionTitle>בקשות להנהלה</SectionTitle>
          <Card flush>
            <ul>
              {REQUESTS.map((r) => (
                <li key={r.id} className="border-t border-line first:border-t-0">
                  <RequestRow career={career} type={r} onOpen={() => setRequest(r)} />
                </li>
              ))}
            </ul>
          </Card>

          <div className="mt-3">
            <ManagerCard />
          </div>
        </Column>
      </Columns>
      {request && <RequestSheet key={request.id} type={request} onClose={() => setRequest(null)} />}
      {talking && <CoachContractSheet onClose={() => setTalking(false)} />}
      {resigning && <ResignSheet onClose={() => setResigning(false)} />}
    </>
  )
}

function ResignSheet({ onClose }) {
  const { career, dispatch } = useGame()
  const cost = resignCost(career)
  return (
    <Sheet title="התפטרות" bodyClass="p-3" onClose={onClose}>
      <div className="space-y-1 text-sm">
        <p className="font-bold">הקדנציה מסתיימת מיד.</p>
        <p>נשארים איתך: המוניטין, היסטוריית הקריירה, רשימת המעקב ודוחות הסקאוט.</p>
        <p>נשארים במועדון: הסגל, הנוער, הצוות והכסף.</p>
        <p className={`num ${cost ? 'text-rope' : 'text-mist'}`}>{cost ? `המוניטין ישתנה ב-\u2066${cost}\u2069 בגלל האולטימטום.` : 'אין פגיעה במוניטין.'}</p>
        <p>הזמן ממשיך לרוץ, ועבודה חדשה מחפשים בשוק המאמנים.</p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="danger" onClick={() => dispatch({ type: 'RESIGN' })}>
          להתפטר
        </Button>
        <Button onClick={onClose}>ביטול</Button>
      </div>
    </Sheet>
  )
}

function RequestRow({ career, type, onOpen }) {
  const blocked = requestBlock(career, type.id)
  const { need } = requestPreview(career, type.id)
  const short = Math.round(career.board.trust) < need
  return (
    <button type="button" onClick={onOpen} className="flex min-h-11 w-full items-center gap-2 px-3 py-1 text-start active:bg-raised">
      <span className="min-w-0 flex-1">
        <span className="block leading-tight font-semibold">{type.name}</span>
        <span className={`num block text-xs ${blocked || short ? 'text-mist' : 'text-kelp'}`}>{blocked ?? (short ? 'אין מספיק אמון' : 'אפשר לשלוח')}</span>
      </span>
      <span className={`num shrink-0 text-xs ${short ? 'text-rope' : 'text-mist'}`}>אמון {need}</span>
      <ChevronLeft size={18} aria-hidden="true" className="shrink-0 text-mist" />
    </button>
  )
}

function RequestSheet({ type, onClose }) {
  const { career, dispatch } = useGame()
  const [sent, setSent] = useState(false)
  const [up, setUp] = useState(true) // המרה: להגדיל את תקרת השכר
  const [steps, setSteps] = useState(1)
  const blocked = requestBlock(career, type.id)
  const { need, plan, transferAfter } = requestPreview(career, type.id)
  const last = career.board.requests[type.id]
  const { wageCap, transferBudget } = career.finance

  // היעד חייב להיות כפולה של 10 בתוך הטווח
  const range = wageCapRange(career)
  const convert = type.id === 'convert'
  const first = up ? Math.floor(wageCap / 10) * 10 + 10 : Math.ceil(wageCap / 10) * 10 - 10
  const count = Math.max(0, Math.floor((up ? range.max - first : first - range.min) / 10) + 1)
  const picked = Math.min(steps, count)
  const target = count ? first + (up ? 10 : -10) * (picked - 1) : null

  const send = () => {
    dispatch({ type: 'BOARD_REQUEST', request: type.id, ...(convert && { wageCap: target }) })
    setSent(true)
  }

  return (
    <Sheet title={type.name} bodyClass="p-3" onClose={onClose}>
      {sent ? (
        <>
          <p role="status" className={`num ${last?.ok ? 'text-kelp' : 'text-rope'}`}>
            {last?.text}
          </p>
          <Button variant="primary" className="mt-3 w-full" onClick={onClose}>
            סגירה
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm">{type.hint}</p>
          <p className="num text-sm text-mist">
            אמון נדרש {need}, האמון עכשיו {Math.round(career.board.trust)}
          </p>
          {plan && (
            <p className="num mt-1 text-sm">
              רמה {plan.to}: {formatMoney(plan.cost)} מהקופה הכללית.
              {transferAfter !== null && transferAfter < transferBudget && <span className="text-doubt"> תקציב ההעברות יקטן ל-{formatMoney(transferAfter)}.</span>}
            </p>
          )}
          {convert && !blocked && (
            <div className="mt-2">
              <Segmented
                compact
                label="כיוון ההמרה"
                value={up}
                onChange={(v) => {
                  setUp(v)
                  setSteps(1)
                }}
                options={[
                  { id: true, name: 'להגדיל שכר' },
                  { id: false, name: 'להגדיל העברות' },
                ]}
              />
              {target === null ? (
                <p className="mt-2 text-sm text-mist">אין כרגע מה להמיר בכיוון הזה.</p>
              ) : (
                <>
                  <input
                    type="range"
                    aria-label="שינוי בתקרת השכר"
                    aria-valuetext={formatMoney(target)}
                    min={1}
                    max={Math.max(2, count)}
                    value={picked}
                    disabled={count < 2}
                    onChange={(e) => setSteps(Number(e.target.value))}
                    className="h-11 w-full accent-buoy disabled:opacity-45"
                  />
                  <p className="num text-sm">
                    תקרת שכר: <b>{formatMoney(target)}</b> (<bdi>{formatMoney(target - wageCap, { plus: true })}</bdi>), להעברות: <b>{formatMoney(setWageCap(career, target).finance.transferBudget)}</b>
                  </p>
                </>
              )}
            </div>
          )}
          {blocked && <p className="num mt-2 text-sm text-rope">{blocked}.</p>}
          {last && !(convert && !blocked) && (
            <p className="num mt-2 text-xs text-mist">
              תשובה אחרונה ({formatDay(last.date)}): {last.text}
            </p>
          )}
          <Button variant="primary" className="mt-3 w-full" disabled={blocked !== null || (convert && target === null)} onClick={send}>
            לשלוח להנהלה
          </Button>
        </>
      )}
    </Sheet>
  )
}
