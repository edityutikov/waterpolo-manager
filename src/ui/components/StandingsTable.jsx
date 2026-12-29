import ClubBadge from './ClubBadge.jsx'
import ClubLink from './ClubLink.jsx'
import { FormDots } from './bits.jsx'

// cut: קו מתחת למקום האחרון שעולה לפלייאוף. 0 = בלי.
export default function StandingsTable({ rows, clubs, userClubId, showForm = false, compact = false, from = 0, cut = 0, onClub }) {
  const cell = 'num px-1 py-1.5 text-center'
  return (
    <table className="w-full text-sm">
      <thead className="text-xs text-mist">
        <tr>
          <th scope="col" className="w-6 py-1.5 font-semibold">#</th>
          <th scope="col" className="py-1.5 ps-1 text-start font-semibold">קבוצה</th>
          {showForm && <th scope="col" className="px-1 py-1.5 font-semibold">אחרונים</th>}
          {(compact ? ['מש׳', 'הפרש', 'נק׳'] : ['מש׳', 'נ', 'ת', 'ה', 'הפרש', 'נק׳']).map((h) => (
            <th key={h} scope="col" className="px-1 py-1.5 font-semibold">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const club = clubs[r.clubId]
          const mine = r.clubId === userClubId
          return (
            <tr key={r.clubId} className={`border-t ${cut > 0 && from + i === cut ? 'border-buoy' : 'border-line'} ${mine ? 'bg-raised font-bold' : ''}`}>
              <td className={cell}>{from + i + 1}</td>
              <td className="max-w-0 min-w-28 py-1 ps-1 text-start">
                <ClubLink club={club} onClub={onClub} className="flex min-h-7 w-full items-center gap-2">
                  <ClubBadge club={club} size={22} />
                  <span className="min-w-0 flex-1 truncate">{club.short}</span>
                </ClubLink>
              </td>
              {showForm && (
                <td className="w-px px-1 text-center whitespace-nowrap">
                  <FormDots form={r.form} small />
                </td>
              )}
              <td className={cell}>{r.played}</td>
              {!compact && (
                <>
                  <td className={cell}>{r.won}</td>
                  <td className={cell}>{r.drawn}</td>
                  <td className={cell}>{r.lost}</td>
                </>
              )}
              <td className={cell}>
                <bdi dir="ltr">{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</bdi>
              </td>
              <td className={`${cell} font-bold ${mine ? 'text-buoy' : ''}`}>{r.points}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
