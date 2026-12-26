import { GROUP_NAMES } from '../../world/cups.js'
import { Card } from './bits.jsx'
import StandingsTable from './StandingsTable.jsx'

export default function GroupTable({ index, rows, clubs, userClubId, onClub }) {
  return (
    <section>
      <h2 className="mb-1 font-bold">בית {GROUP_NAMES[index]}</h2>
      <Card className="px-2 py-1">
        <StandingsTable rows={rows} clubs={clubs} userClubId={userClubId} onClub={onClub} compact />
      </Card>
    </section>
  )
}
