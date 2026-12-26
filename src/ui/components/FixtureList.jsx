import ClubBadge from './ClubBadge.jsx'
import ClubLink from './ClubLink.jsx'

// בית בצד ימין, חוץ בצד שמאל. כל תוצאה צמודה לקבוצה שלה.
export default function FixtureList({ fixtures, clubs, userClubId, onClub }) {
  return (
    <ul>
      {fixtures.map((f) => {
        const mine = f.home === userClubId || f.away === userClubId
        const { result } = f
        return (
          <li
            key={f.id}
            className={`grid min-h-12 grid-cols-[1fr_auto_1fr] items-center gap-2 border-t border-line px-2 first:border-t-0 ${mine ? 'bg-raised font-bold' : ''}`}
          >
            <ClubLink club={clubs[f.home]} onClub={onClub} className="flex min-h-11 min-w-0 items-center gap-2">
              <ClubBadge club={clubs[f.home]} size={22} />
              <span className="truncate">{clubs[f.home].short}</span>
            </ClubLink>
            {result ? (
              <span className="num text-center">
                <span className="flex items-center gap-1.5 font-bold">
                  <span className="w-6 text-center">{result.home}</span>
                  <span className="text-mist">:</span>
                  <span className="w-6 text-center">{result.away}</span>
                </span>
                {result.shootout && (
                  <span className="flex justify-center gap-1 text-xs font-normal text-mist">
                    <span>{result.shootout[0]}</span>פנ׳<span>{result.shootout[1]}</span>
                  </span>
                )}
              </span>
            ) : (
              <span className="text-sm text-mist">נגד</span>
            )}
            <ClubLink club={clubs[f.away]} onClub={onClub} className="flex min-h-11 min-w-0 items-center justify-end gap-2">
              <span className="truncate">{clubs[f.away].short}</span>
              <ClubBadge club={clubs[f.away]} size={22} />
            </ClubLink>
          </li>
        )
      })}
    </ul>
  )
}
