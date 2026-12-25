import { useState } from 'react'
import { useGame } from './state/useGame.js'
import BottomNav from './ui/components/BottomNav.jsx'
import CompetitionsScreen from './ui/screens/CompetitionsScreen.jsx'
import FinanceScreen from './ui/screens/FinanceScreen.jsx'
import HistoryScreen from './ui/screens/HistoryScreen.jsx'
import HomeScreen from './ui/screens/HomeScreen.jsx'
import MarketScreen from './ui/screens/MarketScreen.jsx'
import MatchScreen from './ui/screens/MatchScreen.jsx'
import NewCareerScreen from './ui/screens/NewCareerScreen.jsx'
import SquadScreen from './ui/screens/SquadScreen.jsx'
import StartScreen from './ui/screens/StartScreen.jsx'
import TrainingScreen from './ui/screens/TrainingScreen.jsx'

export default function App() {
  const { career, saveFailed } = useGame()
  const [newSlot, setNewSlot] = useState(null)
  const [tab, setTab] = useState('home')
  const [inMatch, setInMatch] = useState(false)

  let screen
  if (!career) {
    screen = newSlot ? (
      <NewCareerScreen slot={newSlot} onBack={() => setNewSlot(null)} />
    ) : (
      <StartScreen
        onNew={(slot) => {
          setTab('home')
          setNewSlot(slot)
        }}
      />
    )
  } else if (inMatch) {
    screen = <MatchScreen onExit={() => setInMatch(false)} />
  } else {
    const go = (next) => {
      setNewSlot(null)
      setTab(next)
    }
    screen = (
      <>
        <main key={tab} className="min-h-0 flex-1 overflow-y-auto px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-6">
          {tab === 'home' && <HomeScreen onPlay={() => setInMatch(true)} onGo={go} onLeave={() => go('home')} />}
          {tab === 'squad' && <SquadScreen />}
          {tab === 'competitions' && <CompetitionsScreen />}
          {tab === 'training' && <TrainingScreen />}
          {tab === 'market' && <MarketScreen />}
          {tab === 'finance' && <FinanceScreen onBack={() => go('home')} />}
          {tab === 'history' && <HistoryScreen onBack={() => go('home')} />}
        </main>
        <BottomNav tab={['finance', 'history'].includes(tab) ? 'home' : tab} onChange={go} offers={career.market.offers.length} />
      </>
    )
  }

  return (
    <div className="mx-auto flex h-dvh w-full max-w-[480px] flex-col bg-deep">
      {saveFailed && (
        <p role="alert" className="bg-rope px-4 py-2 text-sm font-semibold text-deep">
          השמירה נכשלה: אין מקום פנוי בדפדפן. ייצאו גיבוי או מחקו קריירה ישנה.
        </p>
      )}
      {screen}
    </div>
  )
}
