// שם וסמל של קבוצה. עם onClub הם נפתחים לדוח המועדון.
export default function ClubLink({ club, onClub, className = '', children }) {
  if (!onClub) return <span className={className}>{children}</span>
  return (
    <button type="button" title={`דוח ${club.name}`} onClick={() => onClub(club.id)} className={`rounded-md text-start active:bg-line ${className}`}>
      {children}
    </button>
  )
}
