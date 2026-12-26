import { memo } from 'react'
import { LEAGUE_BY_ID } from '../../data/leagues.js'

const W = 30
const H = 20

// תוספות מעל הפסים, בקנה מידה שנראה גם ברוחב של 20 פיקסלים
const EMBLEMS = {
  star: (
    <g fill="none" stroke="#1d4fb8" strokeWidth="1.1" strokeLinejoin="round">
      <path d="M15 6.2 L18.4 12 H11.6 Z" />
      <path d="M15 13.8 L11.6 8 H18.4 Z" />
    </g>
  ),
  checkers: (
    <g>
      <path d="M11.5 5 H18.5 V11.5 Q18.5 14.6 15 15.6 Q11.5 14.6 11.5 11.5 Z" fill="#ffffff" stroke="#c22a22" strokeWidth="0.6" />
      {[0, 1, 2, 3].map((r) => [0, 1, 2].filter((c) => (r + c) % 2 === 0).map((c) => <rect key={`${r}${c}`} x={11.8 + c * 2.15} y={5.4 + r * 2.15} width="2.15" height="2.15" fill="#e0332b" />))}
    </g>
  ),
  shield: (
    <g>
      <path d="M8 5.5 H13.5 V11 Q13.5 13.6 10.75 14.6 Q8 13.6 8 11 Z" fill="#c6363c" stroke="#ffffff" strokeWidth="0.8" />
      <path d="M10.75 7.2 V12.4 M8.9 9.6 H12.6" stroke="#ffffff" strokeWidth="1.1" />
    </g>
  ),
  arms: (
    <g>
      <rect x="7" y="7.4" width="4.6" height="5.6" rx="1.2" fill="#ad1519" />
      <rect x="8.2" y="5.8" width="2.2" height="1.6" fill="#ad1519" />
      <path d="M9.3 7.4 V13 M7 10.2 H11.6" stroke="#ffc400" strokeWidth="0.7" />
    </g>
  ),
  cross: (
    <g>
      <rect width="11.1" height="11.11" fill="#0d5eaf" />
      <path d="M5.55 0 V11.11 M0 5.55 H11.1" stroke="#ffffff" strokeWidth="2.22" />
    </g>
  ),
  eagle: (
    <g>
      <rect x="0.9" y="0.9" width="28.2" height="18.2" fill="none" stroke="#d3ae3b" strokeWidth="1.8" />
      <path
        d="M15 6.6 L13.6 4.6 L12.2 5.6 L13.4 7.4 L8.6 6 L9.6 11.4 L12.6 12 L13.4 15 L15 16 L16.6 15 L17.4 12 L20.4 11.4 L21.4 6 L16.6 7.4 L17.8 5.6 L16.4 4.6 Z"
        fill="#d3ae3b"
      />
    </g>
  ),
}

// דגל מדינה קטן. SVG ולא flex, כדי שכיוון הכתיבה מימין לשמאל לא יהפוך את סדר הצבעים.
export default memo(function Flag({ nation, className = 'w-5' }) {
  const { country, flag } = LEAGUE_BY_ID[nation]
  const total = flag.stripes.reduce((s, [, size]) => s + size, 0)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={country} className={`inline-block shrink-0 rounded-[2px] ring-1 ring-line ${className}`}>
      <title>{country}</title>
      {flag.stripes.map(([color, size], i) => {
        const from = flag.stripes.slice(0, i).reduce((sum, [, x]) => sum + x, 0) / total
        const share = size / total
        return flag.vertical ? (
          <rect key={i} x={from * W} width={share * W} height={H} fill={color} />
        ) : (
          <rect key={i} y={from * H} width={W} height={share * H} fill={color} />
        )
      })}
      {EMBLEMS[flag.emblem]}
    </svg>
  )
})
