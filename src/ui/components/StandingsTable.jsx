import ClubBadge from './ClubBadge.jsx'
import { FormDots } from './bits.jsx'

export default function StandingsTable({ rows, clubs, userClubId, showForm = false, from = 0 }) {
  const cell = 'num px-1 py-2 text-center'
  return (
    <table className="w-full text-sm">
      <thead className="text-xs text-mist">
        <tr>
          <th scope="col" className="w-6 py-2 font-semibold">#</th>
          <th scope="col" className="py-2 ps-1 text-start font-semibold">קבוצה</th>
          {['מש׳', 'נ', 'ת', 'ה', 'הפרש', 'נק׳'].map((h) => (
            <th key={h} scope="col" className="px-1 py-2 font-semibold">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const club = clubs[r.clubId]
          const mine = r.clubId === userClubId
          return (
            <tr key={r.clubId} className={`border-t border-line ${mine ? 'bg-raised font-bold' : ''}`}>
              <td className={cell}>{from + i + 1}</td>
              <td className="max-w-0 min-w-28 py-2 ps-1 text-start">
                <span className="flex items-center gap-2">
                  <ClubBadge club={club} size={22} />
                  <span className="truncate">{club.short}</span>
                </span>
                {showForm && r.form.length > 0 && (
                  <span className="mt-1 block ps-7.5">
                    <FormDots form={r.form} />
                  </span>
                )}
              </td>
              <td className={cell}>{r.played}</td>
              <td className={cell}>{r.won}</td>
              <td className={cell}>{r.drawn}</td>
              <td className={cell}>{r.lost}</td>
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
