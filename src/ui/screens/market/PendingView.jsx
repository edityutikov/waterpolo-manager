import { useState } from 'react'
import { useGame } from '../../../state/useGame.js'
import { Column, Empty } from '../../components/bits.jsx'
import PendingList from '../../components/PendingList.jsx'
import PlayerCard from '../../components/PlayerCard.jsx'

export default function PendingView() {
  const { career } = useGame()
  const [openId, setOpenId] = useState(null)
  const open = career.market.pending.some((d) => d.playerId === openId)
  return (
    <>
      <Column>
        <p className="mb-2 text-xs text-mist">עסקאות שסוכמו כשהחלון היה סגור מתבצעות כשהחלון הבא נפתח, וקדם-חוזים בפתיחת העונה הבאה. אי אפשר לבטל אותם.</p>
        {career.market.pending.length > 0 ? <PendingList onSelect={setOpenId} selectedId={openId} /> : <Empty>אין העברות ממתינות</Empty>}
      </Column>
      <Column key={openId}>{open ? <PlayerCard player={career.players[openId]} /> : <Empty>בחר עסקה כדי לראות את הכרטיס של השחקן</Empty>}</Column>
    </>
  )
}
