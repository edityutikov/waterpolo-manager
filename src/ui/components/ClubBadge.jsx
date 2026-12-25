import { memo, useId } from 'react'
import { SHIELDS, crestOf, inkOn, luminance } from '../../art/crest.js'

const STAR = 'M0 -5 L1.5 -1.6 L5 -1.4 L2.3 0.9 L3.2 4.4 L0 2.4 L-3.2 4.4 L-2.3 0.9 L-5 -1.4 L-1.5 -1.6 Z'

function Pattern({ kind, color }) {
  switch (kind) {
    case 'stripes':
      return [11, 28, 45].map((x) => <rect key={x} x={x} width="8" height="72" fill={color} />)
    case 'halves':
      return <rect x="32" width="32" height="72" fill={color} />
    case 'diagonal':
      return <path d="M0 72 L64 0 V72 Z" fill={color} />
    case 'waves':
      return [12, 28, 44, 60].map((y) => (
        <path key={y} d={`M0 ${y} q8 -7 16 0 t16 0 t16 0 t16 0`} fill="none" stroke={color} strokeWidth="5.5" />
      ))
    case 'chevron':
      return <path d="M0 26 L32 48 L64 26 V42 L32 64 L0 42 Z" fill={color} />
    case 'hoops':
      return [14, 32, 50].map((y) => <rect key={y} y={y} width="64" height="8.5" fill={color} />)
    case 'quarters':
      return <path d="M32 0 H64 V36 H0 V72 H32 Z" fill={color} />
    default:
      return <path d="M-4 8 L10 -4 L70 58 L56 72 Z" fill={color} />
  }
}

function Charge({ kind, ink }) {
  const line = { fill: 'none', stroke: ink, strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' }
  switch (kind) {
    case 'ball':
      return (
        <>
          <circle r="6.6" fill="#ffd92e" stroke="#7a4e00" strokeWidth="1.3" />
          <path d="M-6.4 0 Q0 4.6 6.4 0 M0 -6.4 Q4 0 0 6.4" fill="none" stroke="#7a4e00" strokeWidth="1.2" />
        </>
      )
    case 'trident':
      return <path d="M0 7 V-6 M-6 -6 V-2 Q-6 2 0 2 Q6 2 6 -2 V-6 M-3 7 H3" {...line} />
    case 'waves':
      return <path d="M-9 -2.5 q3 -4 6 0 t6 0 t6 0 M-9 3.5 q3 -4 6 0 t6 0 t6 0" {...line} />
    case 'star':
      return <path d={STAR} transform="scale(1.45)" fill={ink} />
    default:
      return <path d="M-7 3 A7 8 0 0 1 7 3 Z M-8.5 3 a1.8 2.4 0 1 0 3.6 0 M4.9 3 a1.8 2.4 0 1 0 3.6 0" fill={ink} />
  }
}

// סמל מועדון. מתחת ל-30 פיקסלים נשארים רק המגן, הדוגמה וראשי התיבות.
export default memo(function ClubBadge({ club, size = 40 }) {
  const id = useId()
  const { shield, pattern, charge, initials, stars, colors } = crestOf(club)
  const [main, second] = colors
  const path = SHIELDS[shield]
  const detailed = size >= 30
  const plate = luminance(main) < luminance(second) ? main : second
  const ink = inkOn(plate)
  return (
    <svg width={size} height={size} viewBox="0 0 64 72" aria-hidden="true" className="shrink-0">
      <clipPath id={id}>
        <path d={path} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <rect width="64" height="72" fill={main} />
        <Pattern kind={pattern} color={second} />
        <path d="M0 0 H64 V20 Q32 34 0 26 Z" fill="#ffffff" opacity="0.13" />
        {detailed ? (
          <>
            <rect y="38" width="64" height="18" fill={plate} />
            <path d="M0 38 H64 M0 56 H64" stroke={ink} strokeOpacity="0.55" strokeWidth="1" />
            <circle cx="32" cy="24" r="12" fill={plate} stroke={ink} strokeOpacity="0.55" />
          </>
        ) : (
          <rect y="21" width="64" height="31" fill={plate} />
        )}
      </g>
      {detailed && (
        <g transform="translate(32 24)">
          <Charge kind={charge} ink={ink} />
        </g>
      )}
      <text
        x="32"
        y={detailed ? 47.5 : 37}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={detailed ? (initials.length > 3 ? 13 : 16) : initials.length > 3 ? 19 : initials.length > 2 ? 24 : 29}
        fontWeight="700"
        fill={ink}
      >
        {initials}
      </text>
      <path d={path} fill="none" stroke="#071723" strokeOpacity="0.55" strokeWidth="5" />
      <path d={path} fill="none" stroke="#eef8fc" strokeWidth={detailed ? 2.4 : 3.4} />
      {detailed &&
        Array.from({ length: stars }, (_, i) => (
          <path key={i} d={STAR} transform={`translate(${32 + (i - (stars - 1) / 2) * 10} 8.5) scale(0.95)`} fill="#ffd23f" stroke="#071723" strokeWidth="1.2" paintOrder="stroke" />
        ))}
    </svg>
  )
})
