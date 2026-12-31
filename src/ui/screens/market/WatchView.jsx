import { useState } from 'react'
import { useGame } from '../../../state/useGame.js'
import { jobOf, reportOf, scoutSlots } from '../../../world/scoutReports.js'
import { SHORTLIST_MAX, statusesOf } from '../../../world/shortlist.js'
import { Card, Column, Empty } from '../../components/bits.jsx'
import OfferCard from '../../components/OfferCard.jsx'
import PlayerRow from '../../components/PlayerRow.jsx'
import { Tag } from '../../components/transferBits.jsx'
import { formatMoney, reportState } from '../../format.js'

const STATUS_TAGS = { bosman: ['בוסמן', 'bg-doubt text-deep'], free: ['חופשי', 'bg-kelp text-deep'], loan: ['להשאלה', 'bg-deep text-aqua'], bid: ['הצעה ממועדון אחר', 'bg-rope text-deep'] }

export default function WatchView() {
  const { career } = useGame()
  const [openId, setOpenId] = useState(null)
  const rows = Object.keys(career.shortlist)
    .map((id) => career.players[id] ?? career.freeAgents[id])
    .filter(Boolean)
    .sort((a, b) => b.overall - a.overall || a.id.localeCompare(b.id))
  const slots = scoutSlots(career)

  // מועדון וסכום של הצעה מתחרה, במקום התג הכללי
  const tagText = (p, status) => {
    const bid = status === 'bid' && career.market.rivalBids.find((b) => b.playerId === p.id)
    return bid ? `הצעה: ${career.clubs[bid.clubId].short}, ${formatMoney(bid.amount)}` : STATUS_TAGS[status][0]
  }

  return (
    <>
      <Column>
        <p className="num mb-1.5 text-sm text-mist">
          {slots ? (
            <>
              סקאוטים בעבודה: <b className="text-foam">{`\u2066${career.scouting.jobs.length}/${slots}\u2069`}</b>. במעקב: {`\u2066${rows.length}/${SHORTLIST_MAX}\u2069`}
            </>
          ) : (
            'אין אנליסט בצוות, ולכן אי אפשר לשלוח סקאוט. אפשר לגייס אחד ב"קבוצה", בלשונית "צוות".'
          )}
        </p>
        {rows.length === 0 ? (
          <Empty>הרשימה ריקה. לחץ על הכוכב בכרטיס של שחקן כדי לקבל הודעה כשמצבו משתנה.</Empty>
        ) : (
          <Card flush>
            <ul>
              {rows.map((p) => (
                <PlayerRow
                  key={p.id}
                  player={p}
                  club={career.clubs[p.clubId]}
                  detail={career.clubs[p.clubId]?.short ?? 'בלי קבוצה'}
                  extra={
                    <>
                      {statusesOf(career, p.id).map((status) => (
                        <Tag key={status} tone={`${STATUS_TAGS[status][1]} px-1! text-[0.6875rem]!`}>
                          {tagText(p, status)}
                        </Tag>
                      ))}
                      <span className="num text-mist">{reportState(jobOf(career, p.id), Boolean(reportOf(career, p.id)))}</span>
                    </>
                  }
                  selected={openId === p.id}
                  onClick={() => setOpenId(p.id)}
                />
              ))}
            </ul>
          </Card>
        )}
      </Column>
      <Column key={openId}>{openId ? <OfferCard playerId={openId} scoutOpen /> : <Empty>בחר שחקן כדי לשלוח אליו סקאוט או להגיש הצעה</Empty>}</Column>
    </>
  )
}
