import { memo } from 'react'
import { RINGS, capInk, ringOf } from '../../art/avatar.js'
import { portraitOf } from '../../art/portraits.js'
import { useGame } from '../../state/useGame.js'
import { isCaptain } from '../../world/captain.js'

// צללית עם כובע: נראית עד שהתמונה נטענת, וגם אם היא נכשלה
const Silhouette = ({ keeper }) => (
  <svg viewBox="0 0 64 64" className="absolute inset-0 size-full">
    <rect width="64" height="64" fill="#17384c" />
    <path d="M18 24 V38 Q18 58 32 58 Q46 58 46 38 V24 Z M20 54 H44 V64 H20 Z" fill="#4d7386" />
    <path d="M15 27 Q14 2 32 2 Q50 2 49 27 Q32 10 15 27 Z M10 27 h7 v13 h-7 Z M47 27 h7 v13 h-7 Z" fill={keeper ? '#d3202c' : '#e6edf2'} />
  </svg>
)

// פורטרט שחקן עם מספר כובע חי וטבעת מצב. portrait = שיוך שננעל מראש (משחק חי), ובלעדיו הוא מחושב מהקריירה.
export default memo(function PlayerAvatar({ player, portrait, side, selected, out, size = 40 }) {
  const { career } = useGame()
  const { name, flip } = portrait ?? portraitOf(career, player)
  const [light, dark] = RINGS[ringOf({ player, selected, out, side })]
  const keeper = player.position === 'GK'
  const box = typeof size === 'number' ? `${size}px` : size
  return (
    <span
      aria-hidden="true"
      className="relative block shrink-0 rounded-full shadow-[0_1px_3px_rgb(2_10_16/0.55)]"
      style={{ width: box, height: box, padding: `max(1.5px, calc(${box} * 0.045))`, background: `linear-gradient(145deg, ${light}, ${dark})` }}
    >
      <span className="relative block size-full [container-type:size]">
        <span className="absolute inset-0 overflow-hidden rounded-full">
          <Silhouette keeper={keeper} />
          <img
            key={name}
            src={`${import.meta.env.BASE_URL}portraits/${name}.webp`}
            alt=""
            draggable="false"
            decoding="async"
            className={`absolute inset-0 size-full rounded-full object-cover ${flip ? '-scale-x-100' : ''}`}
          />
          <span className="absolute inset-0 rounded-full shadow-[inset_0_0_0_1px_rgb(7_23_35/0.7)]" />
        </span>
        {/* מרכז הכובע הוא 14% מגובה התמונה, באותו מקום בכל הפורטרטים */}
        <span
          dir="ltr"
          className="num absolute top-[14%] left-1/2 -translate-x-1/2 -translate-y-1/2 text-[max(10px,24cqw)] leading-none font-black"
          style={{ color: capInk(player.position), textShadow: keeper ? '0 1px 2px rgb(70 0 6 / 0.9), 0 0 2px rgb(70 0 6 / 0.7)' : '0 0 2px #fff, 0 0 2px #fff' }}
        >
          {player.number}
        </span>
        {isCaptain(career, player) && (
          <span dir="ltr" className="absolute -right-[5%] bottom-[2%] grid size-[clamp(13px,32cqw,22px)] place-items-center rounded-full bg-buoy text-[clamp(10px,22cqw,15px)] leading-none font-black text-deep shadow-[0_0_0_1.5px_var(--color-deep)]">
            C
          </span>
        )}
      </span>
    </span>
  )
})
