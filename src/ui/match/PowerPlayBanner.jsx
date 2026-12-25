import { RULES } from '../../engine/rules.js'

// יתרון מספרי: מי ביתרון, כמה על כמה, מי בחוץ וכמה זמן נשאר
export default function PowerPlayBanner({ teams, userTeam }) {
  const inPlay = teams.map((t) => t.pool.filter((x) => x.state !== 'excluded' && x.slot !== 'GK').length)
  if (inPlay[0] === inPlay[1] || !teams.some((t) => t.exclusions.length)) return null
  const up = inPlay[0] > inPlay[1] ? 0 : 1
  const out = teams[1 - up].exclusions
  if (!out.length) return null
  const left = Math.min(...out.map((x) => x.timer))
  const mine = up === userTeam
  return (
    <div
      role="status"
      className={`pointer-events-none absolute top-1.5 left-1/2 w-max max-w-[92%] -translate-x-1/2 overflow-hidden rounded-xl text-deep shadow-lg ${mine ? 'bg-kelp' : 'bg-rope'}`}
    >
      <p className="flex items-center gap-2 px-3 py-1 leading-tight">
        <b className="num text-lg">
          {inPlay[up]} על {inPlay[1 - up]}
        </b>
        <span className="truncate text-sm font-semibold">
          {mine ? 'יתרון שלך' : `יתרון ל${teams[up].club.short}`}, מס׳ {out.map((x) => x.number).join(', ')} בחוץ
        </span>
        <b className="num w-7 text-center text-lg">{Math.ceil(left)}</b>
      </p>
      <span aria-hidden="true" className="block h-1 bg-deep/70" style={{ width: `${(left / RULES.EXCLUSION_SECONDS) * 100}%` }} />
    </div>
  )
}
