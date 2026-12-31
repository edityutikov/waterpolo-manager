import { useGame } from '../../state/useGame.js'
import { openOffers, vacantSlots } from '../../world/sponsors.js'
import { Page, Segmented } from '../components/bits.jsx'
import BudgetView from './finance/BudgetView.jsx'
import FacilitiesView from './finance/FacilitiesView.jsx'
import SponsorsView from './finance/SponsorsView.jsx'

const VIEWS = { budget: BudgetView, sponsors: SponsorsView, facilities: FacilitiesView }

// שלוש תתי-לשוניות במקום הכותרת, כמו ב"קבוצה"
export default function FinanceScreen({ view, onView }) {
  const { career } = useGame()
  const waiting = vacantSlots(career).filter((slot) => openOffers(career, slot).length > 0).length
  const View = VIEWS[view]
  return (
    <Page
      title="כספים"
      tabs={
        <Segmented
          compact
          label="כספים"
          value={view}
          onChange={onView}
          options={[
            { id: 'budget', name: 'תקציב ותנועות' },
            { id: 'sponsors', name: waiting ? `ספונסרים (${waiting})` : 'ספונסרים' },
            { id: 'facilities', name: 'מתקנים' },
          ]}
        />
      }
    >
      <View />
    </Page>
  )
}
