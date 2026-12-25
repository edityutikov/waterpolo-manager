// תג בצורת כובע כדורמים: צבע ראשי עם פס בצבע המשני
export default function ClubBadge({ club, size = 40 }) {
  const id = `cap-${club.id}`
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="shrink-0">
      <clipPath id={id}>
        <circle cx="20" cy="20" r="17" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <rect width="40" height="40" fill={club.colors[0]} />
        <rect x="16" width="8" height="40" fill={club.colors[1]} />
      </g>
      <circle cx="20" cy="20" r="17.5" fill="none" stroke="#eef8fc" strokeOpacity="0.55" strokeWidth="1.5" />
      <circle cx="3.5" cy="20" r="3.5" fill={club.colors[1]} stroke="#eef8fc" strokeOpacity="0.55" />
      <circle cx="36.5" cy="20" r="3.5" fill={club.colors[1]} stroke="#eef8fc" strokeOpacity="0.55" />
    </svg>
  )
}
