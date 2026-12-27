import { Segmented } from '../components/bits.jsx'
import { useGame } from '../../state/useGame.js'
import { graduates } from '../../world/youth.js'
import SquadScreen from './SquadScreen.jsx'
import StaffScreen from './StaffScreen.jsx'
import YouthScreen from './YouthScreen.jsx'

const SCREENS = { seniors: SquadScreen, youth: YouthScreen, staff: StaffScreen }

// לשונית "קבוצה": שלוש תתי-לשוניות במקום הכותרת, כדי לא לאבד גובה
export default function TeamScreen({ view, onView }) {
  const { career } = useGame()
  const waiting = graduates(career).length
  const Screen = SCREENS[view]
  return (
    <Screen
      tabs={
        <Segmented
          compact
          label="קבוצה"
          value={view}
          onChange={onView}
          options={[
            { id: 'seniors', name: 'בוגרים' },
            { id: 'youth', name: waiting ? `נוער (${waiting})` : 'נוער' },
            { id: 'staff', name: 'צוות' },
          ]}
        />
      }
    />
  )
}
