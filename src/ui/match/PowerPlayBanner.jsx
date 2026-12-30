import { RULES } from '../../engine/rules.js'

function Banner({ good, children }) {
  return (
    <div
      role="status"
      className={`pointer-events-none absolute top-1.5 left-1/2 w-max max-w-[92%] -translate-x-1/2 overflow-hidden rounded-xl text-deep shadow-lg ${good ? 'bg-kelp' : 'bg-rope'}`}
    >
      {children}
    </div>
  )
}

// יתרון מספרי: מי ביתרון, כמה על כמה, מי בחוץ וכמה זמן נשאר. כולל שוער ששלפו, ואזהרה כשהשער שלו ריק.
export default function PowerPlayBanner({ teams, userTeam }) {
  const open = teams.findIndex((t) => t.pull.exposed && !t.pull.up)
  if (open >= 0) {
    return (
      <Banner good={open !== userTeam}>
        <p className="px-3 py-1 text-sm leading-tight font-bold">{open === userTeam ? 'השער שלך ריק! השוער בדרך חזרה' : `השער של ${teams[open].club.short} ריק!`}</p>
      </Banner>
    )
  }
  const inPlay = teams.map((t) => t.pool.filter((x) => x.state !== 'excluded' && x.slot !== 'GK').length + (t.pull.up ? 1 : 0))
  if (inPlay[0] === inPlay[1]) return null
  const up = inPlay[0] > inPlay[1] ? 0 : 1
  const out = teams[1 - up].exclusions
  const seven = teams[up].pull.up
  if (!out.length && !seven) return null
  const left = Math.min(...out.map((x) => x.timer))
  const mine = up === userTeam
  return (
    <Banner good={mine}>
      <p className="flex items-center gap-2 px-3 py-1 leading-tight">
        <b className="num text-lg">
          {inPlay[up]} על {inPlay[1 - up]}
        </b>
        <span className="truncate text-sm font-semibold">
          {mine ? 'יתרון שלך' : `יתרון ל${teams[up].club.short}`}
          {seven && ', השוער בהתקפה'}
          {out.length > 0 && `, מס׳ ${out.map((x) => x.number).join(', ')} בחוץ`}
        </span>
        {out.length > 0 && <b className="num w-7 text-center text-lg">{Math.ceil(left)}</b>}
      </p>
      {out.length > 0 && <span aria-hidden="true" className="block h-1 bg-deep/70" style={{ width: `${(left / RULES.EXCLUSION_SECONDS) * 100}%` }} />}
    </Banner>
  )
}
