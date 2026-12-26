import { memo, useId } from 'react'
import { avatarOf, capOf } from '../../art/avatar.js'

const mix = (hex, other, k) => `color-mix(in srgb, ${hex} ${Math.round((1 - k) * 100)}%, ${other})`

function Beard({ kind, color, w, jaw }) {
  const chin = 55 + jaw * 2
  if (kind === 'moustache') return <path d="M25.5 46.4 Q32 42.6 38.5 46.4 Q32 47.6 25.5 46.4 Z" fill={color} />
  if (kind === 'goatee') return <path d={`M26 46 Q32 42.8 38 46 L37 ${chin - 2} Q32 ${chin + 2.5} 27 ${chin - 2} Z M28.4 48.4 h7.2 v2 h-7.2 Z`} fillRule="evenodd" fill={color} />
  return (
    <path
      d={`M${32 - w} 36 Q${32 - w + 2.5} 44 26 45.6 Q32 42.6 38 45.6 Q${32 + w - 2.5} 44 ${32 + w} 36 Q${32 + w} ${chin - 5} 32 ${chin + 2.4} Q${32 - w} ${chin - 5} ${32 - w} 36 Z M27.6 47.6 Q32 46.4 36.4 47.6 Q32 51.6 27.6 47.6 Z`}
      fillRule="evenodd"
      fill={color}
      opacity={kind === 'stubble' ? 0.32 : 1}
    />
  )
}

// פורטרט שחקן: פנים קבועות לפי המזהה, וכובע לפי התפקיד. side = 'home' או 'away' במשחק חי.
export default memo(function PlayerAvatar({ player, colors, side, size = 40 }) {
  const id = useId()
  const { id: playerId, nationality, age, number, position } = player
  const f = avatarOf({ id: playerId, nationality, age })
  const { fill: main, text, trim: second } = capOf({ position, colors, side })
  const w = f.width
  const hair = f.grey ? mix(f.hair, '#b9bec2', f.grey * 0.8) : f.hair
  const shade = mix(f.skin, '#5a2c18', 0.22)
  const chin = 55 + f.jaw * 2
  const face = `M${32 - w} 28 Q${32 - w} ${46 * f.jaw + 4} 32 ${chin} Q${32 + w} ${46 * f.jaw + 4} ${32 + w} 28 Z`
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <clipPath id={id}>
        <circle cx="32" cy="32" r="31" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <rect width="64" height="64" fill="#14607f" />
        <path d="M0 50 q8 -5 16 0 t16 0 t16 0 t16 0 V64 H0 Z" fill="#1b86ab" />
        {/* צוואר וכתפיים */}
        <path d="M23 46 H41 V56 Q54 57 60 66 H4 Q10 57 23 56 Z" fill={shade} />
        <path d="M25 56 Q32 61 39 56 Q53 58 59 66 H5 Q11 58 25 56 Z" fill={f.skin} />
        <path d={face} fill={f.skin} />
        {f.sideburns && <path d={`M${32 - w} 28 h3.2 v9 l-3 -1 Z M${32 + w} 28 h-3.2 v9 l3 -1 Z`} fill={hair} />}
        {f.beard && <Beard kind={f.beard} color={hair} w={w} jaw={f.jaw} />}
        {/* עיניים, גבות, אף ופה */}
        {[-1, 1].map((s) => (
          <g key={s}>
            <ellipse cx={32 + s * 6.8} cy="34.4" rx="2.9" ry="1.9" fill="#ffffff" />
            <circle cx={32 + s * 6.8} cy="34.5" r="1.6" fill={f.eyes} />
            <circle cx={32 + s * 6.8} cy="34.5" r="0.7" fill="#0b1a22" />
            <path d={`M${32 + s * 3.4} 31 Q${32 + s * 7} ${28.8} ${32 + s * 10.6} 31.2`} stroke={hair} strokeWidth={f.brow} strokeLinecap="round" fill="none" />
            {f.lines > 0 && <path d={`M${32 + s * 11} 35.6 l${s * 2.4} -0.9 M${32 + s * 11} 37 l${s * 2.2} 0.7`} stroke={shade} strokeWidth="0.8" strokeLinecap="round" />}
            {f.lines > 1 && <path d={`M${32 + s * 4.6} 41 Q${32 + s * 7.4} 43 ${32 + s * 7.6} 46`} stroke={shade} strokeWidth="0.9" fill="none" />}
          </g>
        ))}
        <path d={`M32 34.5 L${32 - f.nose / 2} 41 Q32 42.8 ${32 + f.nose / 2} 41`} stroke={shade} strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d={`M28 48 Q32 ${48 + f.mouth} 36 48`} stroke="#8a3f36" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        {/* כובע: כיפה, פס, אוזניות ורצועה */}
        <path d={`M${31 - w} 30 Q${30 - w} 6 32 5.5 Q${34 + w} 6 ${33 + w} 30 Q32 23.5 ${31 - w} 30 Z`} fill={main} />
        <path d={`M${31 - w} 30 Q32 23.5 ${33 + w} 30 L${33 + w} 26.8 Q32 20.2 ${31 - w} 26.8 Z`} fill={second} />
        <path d="M19 13 Q25 7.5 33 7.6 Q24 10.5 20.5 18 Z" fill="#ffffff" opacity="0.25" />
        {[-1, 1].map((s) => (
          <g key={s}>
            <path d={`M${32 + s * (w - 0.4)} 38 Q${32 + s * (w - 3)} 52 32 ${chin + 0.6}`} stroke={second} strokeWidth="1.3" fill="none" opacity="0.9" />
            <ellipse cx={32 + s * (w + 0.4)} cy="34" rx="3.7" ry="5.6" fill={main} stroke={second} strokeWidth="1.3" />
            <circle cx={32 + s * (w + 0.4)} cy="34" r="1.2" fill={second} />
          </g>
        ))}
        <text x="32" y="15.6" textAnchor="middle" dominantBaseline="central" fontSize="12.5" fontWeight="700" fill={text} stroke={main} strokeWidth="2" paintOrder="stroke">
          {number}
        </text>
      </g>
      <circle cx="32" cy="32" r="31" fill="none" stroke="#eef8fc" strokeOpacity="0.45" strokeWidth="1.6" />
    </svg>
  )
})
