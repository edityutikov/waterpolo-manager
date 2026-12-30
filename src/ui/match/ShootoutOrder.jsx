import { useState } from 'react'
import PlayerAvatar from '../components/PlayerAvatar.jsx'
import { Button } from '../components/bits.jsx'

const surname = (p) => p.name.split(' ').slice(1).join(' ')

const toggleIn = (order, id) => {
  if (order.includes(id)) return order.map((x) => (x === id ? null : x))
  const free = order.indexOf(null)
  return free < 0 ? order : order.with(free, id)
}

// סדר הזורקים והשוער בדו-קרב. נפתח עם הסדר המומלץ. לחיצה על זורק מוציאה או מכניסה אותו למקום הפנוי הראשון.
export default function ShootoutOrder({ view, faces, side, onStart }) {
  const { pool, keepers, best } = view
  const [order, setOrder] = useState(best.order)
  const [keeper, setKeeper] = useState(best.keeper)
  const ready = !order.includes(null)
  const toggle = (id) => setOrder(toggleIn(order, id))
  const avatar = (p, px) => <PlayerAvatar player={{ ...faces[p.id].player, number: p.number }} portrait={faces[p.id].portrait} side={side} size={px} />

  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5">
      <div className="flex shrink-0 items-center gap-1.5">
        <h2 className="min-w-0 flex-1 truncate text-base font-black">סדר הזורקים</h2>
        <select aria-label="השוער בדו-קרב" value={keeper} onChange={(e) => setKeeper(e.target.value)} className="min-h-11 w-40 min-w-0 rounded-xl border border-line bg-deep px-1.5 text-sm font-semibold text-foam">
          {keepers.map((p) => (
            <option key={p.id} value={p.id}>
              בשער: {surname(p)} ({p.save})
            </option>
          ))}
        </select>
        <Button
          className="px-3 text-sm whitespace-nowrap"
          onClick={() => {
            setOrder(best.order)
            setKeeper(best.keeper)
          }}
        >
          סדר מומלץ
        </Button>
        <Button variant="primary" className="px-4 text-sm whitespace-nowrap" disabled={!ready} onClick={() => onStart({ order, keeper })}>
          לפנדלים
        </Button>
      </div>
      <ol className="grid shrink-0 grid-cols-5 gap-1">
        {order.map((id, i) => {
          const p = pool.find((x) => x.id === id)
          return (
            <li key={i}>
              <button
                type="button"
                disabled={!p}
                aria-label={p ? `זורק ${i + 1}: ${p.name}, לחיצה מוציאה אותו` : `זורק ${i + 1}: פנוי`}
                onClick={() => toggle(id)}
                className={`flex h-11 w-full min-w-0 items-center gap-1 rounded-xl px-1 ${p ? 'bg-raised ring-1 ring-buoy' : 'border border-dashed border-line'}`}
              >
                <b className="num w-3.5 shrink-0 text-center text-buoy">{i + 1}</b>
                {p ? (
                  <>
                    {avatar(p, 32)}
                    <span className="min-w-0 truncate text-xs leading-tight font-bold">{surname(p)}</span>
                  </>
                ) : (
                  <span className="text-xs text-mist">פנוי</span>
                )}
              </button>
            </li>
          )
        })}
      </ol>
      <p className="-my-0.5 shrink-0 text-xs leading-tight text-mist">{order.length < 5 ? `רק ${order.length} כשירים, והסדר חוזר על עצמו` : 'אם לא הוכרע אחרי 5, ממשיכים באותו סדר. לחיצה מוציאה או מכניסה זורק'}</p>
      <ul aria-label="מי יכול לזרוק" className="scroll-thin -mx-1 grid min-h-0 flex-1 auto-rows-min grid-cols-4 gap-1 overflow-y-auto p-1">
        {pool.map((p) => {
          const place = order.indexOf(p.id)
          return (
            <li key={p.id}>
              <button
                type="button"
                aria-pressed={place >= 0}
                disabled={place < 0 && ready}
                onClick={() => toggle(p.id)}
                className={`flex min-h-11 w-full items-center gap-1.5 rounded-xl px-1.5 text-start disabled:opacity-60 ${place >= 0 ? 'bg-raised' : 'bg-deep'}`}
              >
                {avatar(p, 30)}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs leading-tight font-bold">{surname(p)}</span>
                  <span className="num block truncate text-xs leading-tight text-mist">
                    רעננות {Math.round(p.stamina)}
                  </span>
                </span>
                <b title="יכולת בפנדלים" className="num text-buoy">
                  {p.shot}
                </b>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
