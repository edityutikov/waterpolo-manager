import { useState } from 'react'
import { POSITION_LABELS } from '../../data/labels.js'
import { TALKS } from '../../data/talks.js'
import { liveRating } from '../../world/rating.js'
import { formatClock } from '../format.js'

const TONES = {
  good: ['bg-kelp text-deep', 'עבד מצוין'],
  meh: ['bg-mist text-deep', 'כמעט בלי השפעה'],
  bad: ['bg-rope text-deep', 'לא עבד'],
}
const COUNTS = [
  ['good', 'bg-kelp', 'הגיבו מצוין'],
  ['meh', 'bg-mist', 'כמעט לא הגיבו'],
  ['bad', 'bg-rope', 'הגיבו רע'],
]

const optionText = (x, margin) => {
  const { player: p } = x
  const rating = liveRating(p, margin)
  return [p.name, POSITION_LABELS[x.slot], rating !== null && `ציון ${rating.toFixed(1)}`, p.fouls > 0 && (p.fouls === 1 ? 'עבירה אחת' : `${p.fouls} עבירות`)].filter(Boolean).join(', ')
}

// מה קרה בשיחה האחרונה, ובלעדיה מה מותר עכשיו
function Feedback({ team, closed }) {
  const { last, stop } = team.talk
  if (closed) return <p className="text-xs leading-tight text-mist">בדו-קרב הפנדלים כבר אין שיחות</p>
  if (!last) return <p className="text-xs leading-tight text-mist">{stop ? 'בכל עצירה: מסר אחד לכולם, ומילה אישית לשחקן אחד' : 'במשחק החי: מסר אחד בכל 2:30 דקות. בעצירות הוא חזק יותר'}</p>
  const [tone, text] = TONES[last.tone]
  const who = last.playerId && [...team.pool.map((x) => x.player), ...team.bench].find((p) => p.id === last.playerId)
  return (
    <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-tight">
      <b className={`rounded px-1.5 py-0.5 ${tone}`}>
        {TALKS.find((t) => t.id === last.id).name}: {text}
      </b>
      {who ? (
        <span>{who.name}</span>
      ) : (
        <span className="num flex items-center gap-1.5">
          {COUNTS.filter(([id]) => last.counts[id]).map(([id, dot, label]) => (
            <span key={id} title={label} className="flex items-center gap-0.5">
              <span role="img" aria-label={label} className={`size-2.5 rounded-full ${dot}`} />
              {last.counts[id]}
            </span>
          ))}
        </span>
      )}
    </p>
  )
}

// בחירת נמען ומסר. row: שורה אחת רחבה, לחלונית העצירה. בלעדיו: לפאנל הצר.
export function TalkBar({ team, margin, onTalk, row = false, closed = false }) {
  const [target, setTarget] = useState('')
  const { stop, spoken, wait } = team.talk
  const mates = team.pool.filter((x) => x.state !== 'excluded')
  const playerId = mates.some((x) => x.player.id === target) ? target : null
  const blocked = closed || (stop ? spoken[playerId ? 'solo' : 'team'] : wait > 0)
  return (
    <div className="space-y-1.5">
      <div className={row ? 'flex gap-1.5' : 'space-y-1.5'}>
        <select
          aria-label="למי המסר"
          value={playerId ?? ''}
          onChange={(e) => setTarget(e.target.value)}
          className={`min-h-11 min-w-0 truncate rounded-xl border border-line bg-deep px-1.5 text-sm font-semibold text-foam ${row ? 'w-36' : 'w-full'}`}
        >
          <option value="">לכל הקבוצה</option>
          {mates.map((x) => (
            <option key={x.player.id} value={x.player.id}>
              {optionText(x, margin)}
            </option>
          ))}
        </select>
        <div role="group" aria-label="המסר" className={`grid gap-1 ${row ? 'min-w-0 flex-1 grid-cols-5' : 'grid-cols-3'}`}>
          {TALKS.map((t) => (
            <button key={t.id} type="button" title={t.hint} disabled={blocked} onClick={() => onTalk(t.id, playerId)} className={`rounded-lg bg-raised px-1 text-sm font-bold active:bg-line disabled:opacity-45 ${row ? 'min-h-11' : 'min-h-10'}`}>
              {t.name}
            </button>
          ))}
          {!row && <span className="num grid place-items-center text-sm font-bold text-mist">{!closed && !stop && wait > 0 ? formatClock(wait) : ''}</span>}
        </div>
      </div>
      <Feedback team={team} closed={closed} />
    </div>
  )
}

// הלשונית "שיחה" בפאנל: השיחה עצמה, ומתחתיה מתי כל מסר עובד
export default function TalkPanel({ team, margin, onTalk, closed }) {
  return (
    <>
      <TalkBar team={team} margin={margin} onTalk={onTalk} closed={closed} />
      <dl className="mt-2 space-y-1 border-t border-line pt-1.5 text-xs leading-snug">
        {TALKS.map((t) => (
          <div key={t.id}>
            <dt className="inline font-bold text-aqua">{t.name}: </dt>
            <dd className="inline text-mist">{t.hint}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}
