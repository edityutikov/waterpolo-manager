import { useState } from 'react'
import { PROFILES, SLOTS, SLOT_NAMES } from '../../../data/sponsors.js'
import { useGame } from '../../../state/useGame.js'
import { boardRuns } from '../../../world/manager.js'
import { openOffers, perkText, sponsorStatus, sponsorsOf } from '../../../world/sponsors.js'
import { Button, Card, Column, Columns, Meter, SectionTitle } from '../../components/bits.jsx'
import { formatMoney } from '../../format.js'
import SponsorSheet from './SponsorSheet.jsx'
import { bonusText, forYears, seasonAmount } from './shared.jsx'

const STATES = { done: ['הושג', 'text-kelp'], open: ['פתוח', 'text-mist'], missed: ['הוחמץ', 'text-rope'] }
const profileName = (id) => PROFILES[id]?.name ?? 'חוזה קודם' // legacy: שמירה שהומרה

export default function SponsorsView() {
  const { career } = useGame()
  const sponsors = sponsorsOf(career)
  const manager = boardRuns(career) // ההנהלה חותמת, כאן רק קוראים
  const [talk, setTalk] = useState(null) // ההצעה שהחלון פתוח עליה

  return (
    <>
      {manager && <p className="shrink-0 text-sm text-mist">את הספונסרים חותמת ההנהלה. הבונוסים מגדילים את הקופה של העונה הבאה.</p>}
      <Columns>
        {SLOTS.map((slot) => (
          <Column key={slot}>
            <SectionTitle>{SLOT_NAMES[slot]}</SectionTitle>
            {sponsors[slot] ? (
              <Contract career={career} contract={sponsors[slot]} />
            ) : manager ? (
              <p className="text-sm text-mist">עוד אין חוזה.</p>
            ) : (
              <Offers career={career} slot={slot} onOpen={setTalk} />
            )}
          </Column>
        ))}
      </Columns>
      {talk && !manager && <SponsorSheet key={talk.id} offer={talk} onClose={() => setTalk(null)} />}
    </>
  )
}

function Head({ company, profile }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="min-w-0 truncate text-lg font-black">
        <bdi>{company}</bdi>
      </h3>
      <span className="shrink-0 rounded-lg bg-raised px-2 py-0.5 text-xs font-bold">{profileName(profile)}</span>
    </div>
  )
}

const Weekly = ({ base }) => (
  <p className="num mt-1">
    <b className="text-xl text-buoy">{formatMoney(base)}</b> <span className="text-sm text-mist">לשבוע, {formatMoney(seasonAmount(base))} לעונה</span>
  </p>
)

function Contract({ career, contract: c }) {
  const { bonuses, floor, now } = sponsorStatus(career, c)
  return (
    <Card>
      <Head company={c.company} profile={c.profile} />
      <Weekly base={c.base} />
      <p className="num text-sm text-mist">{c.years === 1 ? 'מסתיים בסוף העונה הזאת' : `נשארו ${c.years} עונות, כולל הנוכחית`}</p>
      {c.place !== null && (
        <p className="num mt-2 text-sm">
          יעד: עד מקום {c.place}
          {now !== null && <span className="text-mist">, כרגע מקום {now}</span>}
        </p>
      )}
      {floor && (
        <p className={`num text-sm ${floor.ok ? 'text-kelp' : 'text-rope'}`}>
          רף: עד מקום {floor.position}. {floor.now === null ? 'העונה הסדירה עוד לא התחילה' : floor.ok ? 'כרגע עומדים בו' : 'כרגע מתחתיו'}.
        </p>
      )}
      {floor && <p className="text-xs text-mist">סיום מתחת לרף מקצץ את הבסיס.</p>}
      {bonuses.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-sm">
          {bonuses.map((b) => (
            <li key={b.key} className="flex justify-between gap-2">
              <span className="min-w-0 flex-1">{b.name}</span>
              <span className="num font-bold">{formatMoney(b.amount)}</span>
              <span className={`w-12 text-end text-xs ${STATES[b.state][1]}`}>{STATES[b.state][0]}</span>
            </li>
          ))}
        </ul>
      )}
      {c.perk && <p className="num mt-2 text-sm text-aqua">{perkText(c.perk)}</p>}
    </Card>
  )
}

function Offers({ career, slot, onOpen }) {
  const offers = openOffers(career, slot)
  return (
    <>
      <p className="mb-2 text-xs text-mist">בלי בחירה לפני מחזור 1 ייחתם חוזה ברירת מחדל צנוע.</p>
      {offers.map((o) => (
        <Card key={o.id} className="mt-2 first:mt-0">
          <Head company={o.company} profile={o.profile} />
          <Weekly base={o.base} />
          <p className="num text-sm text-mist">{forYears(o.years)}</p>
          {bonusText(o.bonuses) && <p className="num mt-1 text-xs">בונוסים: {bonusText(o.bonuses)}</p>}
          {o.perk && <p className="num mt-1 text-sm text-aqua">{perkText(o.perk)}</p>}
          {o.rounds > 0 && (
            <div className="mt-1.5 flex items-center gap-2 text-xs text-mist">
              <span>סבלנות</span>
              <Meter value={o.patience} tone={o.patience > 40 ? 'bg-aqua' : 'bg-rope'} className="flex-1" />
              <span className="num">{Math.round(o.patience)}%</span>
            </div>
          )}
          <Button className="mt-2 w-full text-sm" aria-label={`${o.profile === 'basic' ? 'פרטים' : 'פרטים ומו"מ'}, ${o.company}`} onClick={() => onOpen(o)}>
            {o.profile === 'basic' ? 'פרטים' : 'פרטים ומו"מ'}
          </Button>
        </Card>
      ))}
    </>
  )
}
