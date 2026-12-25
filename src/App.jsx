import { useState } from 'react'
import UpdateToast from './pwa/UpdateToast.jsx'
import { useGame } from './state/useGame.js'
import RotateOverlay from './ui/components/RotateOverlay.jsx'
import SideNav from './ui/components/SideNav.jsx'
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
import { usePortrait } from './ui/usePortrait.js'

export default function App() {
  const { career, saveFailed } = useGame()
  const [newSlot, setNewSlot] = useState(null)
  const [tab, setTab] = useState('home')
  const [inMatch, setInMatch] = useState(false)
  const portrait = usePortrait()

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
    screen = <MatchScreen hold={portrait} onExit={() => setInMatch(false)} />
  } else {
    const go = (next) => {
      setNewSlot(null)
      setTab(next)
    }
    screen = (
      <div className="flex min-h-0 flex-1">
        <SideNav tab={tab === 'history' ? 'home' : tab} onChange={go} offers={career.market.offers.length} />
        <main key={tab} className="min-w-0 flex-1 pt-[max(0.25rem,env(safe-area-inset-top))] pr-3 pb-[env(safe-area-inset-bottom)] pl-[max(0.75rem,env(safe-area-inset-left))]">
          {tab === 'home' && <HomeScreen onPlay={() => setInMatch(true)} onGo={go} onLeave={() => go('home')} />}
          {tab === 'squad' && <SquadScreen />}
          {tab === 'competitions' && <CompetitionsScreen />}
          {tab === 'training' && <TrainingScreen />}
          {tab === 'market' && <MarketScreen />}
          {tab === 'finance' && <FinanceScreen />}
          {tab === 'history' && <HistoryScreen onBack={() => go('home')} />}
        </main>
      </div>
    )
  }

  return (
    <div className="flex h-dvh w-full flex-col bg-linear-to-b from-[#0a2233] to-deep">
      {saveFailed && (
        <p role="alert" className="bg-rope px-4 py-1.5 text-sm font-semibold text-deep">
          השמירה נכשלה: אין מקום פנוי בדפדפן. ייצאו גיבוי או מחקו קריירה ישנה.
        </p>
      )}
      {screen}
      <UpdateToast hidden={inMatch} />
      {portrait && <RotateOverlay />}
    </div>
  )
}
