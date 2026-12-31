import { useGame } from '../../state/useGame.js'
import { boardRuns } from '../../world/manager.js'
import { openOffers, vacantSlots } from '../../world/sponsors.js'
import { Page, Segmented } from '../components/bits.jsx'
import BoardView from './finance/BoardView.jsx'
import BudgetView from './finance/BudgetView.jsx'
import FacilitiesView from './finance/FacilitiesView.jsx'
import SponsorsView from './finance/SponsorsView.jsx'

const VIEWS = { budget: BudgetView, sponsors: SponsorsView, facilities: FacilitiesView, board: BoardView }

// תתי-לשוניות במקום הכותרת, כמו ב"קבוצה"
export default function FinanceScreen({ view, onView }) {
  const { career } = useGame()
  const manager = boardRuns(career)
  const waiting = manager ? 0 : vacantSlots(career).filter((slot) => openOffers(career, slot).length > 0).length
  const shown = view === 'board' && !manager ? 'budget' : view
  const View = VIEWS[shown]
  return (
    <Page
      title="כספים"
      tabs={
        <Segmented
          compact
          label="כספים"
          value={shown}
          onChange={onView}
          options={[
            { id: 'budget', name: manager ? 'תקציב' : 'תקציב ותנועות' },
            { id: 'sponsors', name: waiting ? `ספונסרים (${waiting})` : 'ספונסרים' },
            { id: 'facilities', name: 'מתקנים' },
            ...(manager ? [{ id: 'board', name: 'הנהלה' }] : []),
          ]}
        />
      }
    >
      <View onView={onView} />
    </Page>
  )
}
