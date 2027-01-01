import { useEffect, useLayoutEffect, useState } from 'react'
import UpdateToast from './pwa/UpdateToast.jsx'
import { clearPlace, savePlace } from './state/saves.js'
import { useGame } from './state/useGame.js'
import { isJobless } from './world/manager.js'
import RotateOverlay from './ui/components/RotateOverlay.jsx'
import SideNav from './ui/components/SideNav.jsx'
import ClubReport from './ui/screens/ClubReport.jsx'
import CompetitionsScreen from './ui/screens/CompetitionsScreen.jsx'
import FinanceScreen from './ui/screens/FinanceScreen.jsx'
import HistoryScreen from './ui/screens/HistoryScreen.jsx'
import HomeScreen from './ui/screens/HomeScreen.jsx'
import JobMarketScreen from './ui/screens/JobMarketScreen.jsx'
import MarketScreen from './ui/screens/MarketScreen.jsx'
import MatchScreen from './ui/screens/MatchScreen.jsx'
import PrepScreen from './ui/screens/PrepScreen.jsx'
import NewCareerScreen from './ui/screens/NewCareerScreen.jsx'
import ScheduleScreen from './ui/screens/ScheduleScreen.jsx'
import StartScreen from './ui/screens/StartScreen.jsx'
import TeamScreen from './ui/screens/TeamScreen.jsx'
import TrainingScreen from './ui/screens/TrainingScreen.jsx'
import { keepAwake } from './ui/wakeLock.js'
import { usePortrait } from './ui/usePortrait.js'
import { trackHeight } from './ui/viewport.js'

export default function App() {
  const { slot, career, saveFailed, resumed } = useGame()
  const [newSlot, setNewSlot] = useState(null)
  const [tab, setTab] = useState(resumed?.tab ?? 'home')
  const [view, setView] = useState(resumed?.view ?? 'seniors') // תת-הלשונית במסך הקבוצה
  const [financeView, setFinanceView] = useState(resumed?.financeView ?? 'budget') // תת-הלשונית במסך הכספים
  const [marketView, setMarketView] = useState(resumed?.marketView ?? 'buy') // תת-הלשונית במסך ההעברות
  const [reportId, setReportId] = useState(resumed?.reportId ?? null) // המועדון שהדוח שלו פתוח מעל הלשונית
  const [offerId, setOfferId] = useState(null) // השחקן שהשוק נפתח עליו מתוך דוח
  const [prepFrom, setPrepFrom] = useState('home') // מאיזו לשונית נכנסו לאירוע ההכנה, ולאן חוזרים ממנו
  const [historyFrom, setHistoryFrom] = useState('home') // ההיסטוריה נפתחת מהבית או מהתחרויות, וחוזרת לשם
  const [inMatch, setInMatch] = useState(null) // { game }: משחק חי. game הוא משחק של אירוע הכנה, או null במשחק רשמי
  const portrait = usePortrait()
  const open = Boolean(career)

  // מועדון חדש, או בלי מועדון: הלשונית והדוח שהיו פתוחים שייכים למועדון הקודם
  const [clubId, setClubId] = useState(career?.clubId)
  if (career && career.clubId !== clubId) {
    setClubId(career.clubId)
    setTab('home')
    setView('seniors')
    setFinanceView('budget')
    setMarketView('buy')
    setReportId(null)
  }

  useEffect(() => keepAwake(), [])
  useLayoutEffect(() => trackHeight(), [])

  // משחק חי לא נשמר באמצע, ולכן סגירה בתוכו מחזירה למסך הבית
  useEffect(() => {
    if (open) savePlace(inMatch ? { slot, tab: inMatch.game ? 'prep' : 'home' } : { slot, tab, view, financeView, marketView, reportId })
  }, [open, slot, tab, view, financeView, marketView, reportId, inMatch])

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
    screen = <MatchScreen hold={portrait} game={inMatch.game} onExit={() => setInMatch(null)} />
  } else {
    // playerId: לשוק. teamView: לאיזו תת-לשונית במסך הקבוצה, ובלעדיו נשארים באחרונה
    // financeView: כנ"ל במסך הכספים. marketView: במסך ההעברות
    const go = (next, { playerId = null, teamView, financeView, marketView } = {}) => {
      setNewSlot(null)
      setReportId(null)
      setOfferId(playerId)
      if (teamView) setView(teamView)
      if (financeView) setFinanceView(financeView)
      if (next === 'market') {
        // שחקן מדוח: לקנייה. אחרת קודם למה שמחכה לתשובה.
        const waiting = career.market.offers.length ? 'sell' : career.market.loanOffers.length ? 'loans' : null
        const target = marketView ?? (playerId ? 'buy' : waiting)
        if (target) setMarketView(target)
      }
      if (next === 'prep' && tab !== 'team') setPrepFrom(tab === 'schedule' ? 'schedule' : 'home')
      if (next === 'history') setHistoryFrom(tab === 'competitions' ? 'competitions' : 'home')
      setTab(next)
    }
    const leave = () => {
      clearPlace()
      go('home')
    }
    // בלי מועדון תמיד שוק המאמנים, גם אם המיקום השמור הוא מסך של מועדון. משחק חי נסגר קודם בעצמו, כי inMatch נבדק לפניו
    screen = isJobless(career) ? (
      <JobMarketScreen onLeave={leave} />
    ) : (
      <div className="flex min-h-0 flex-1">
        <SideNav tab={tab === 'prep' ? prepFrom : tab === 'history' ? historyFrom : tab} onChange={(id) => go(id)} offers={career.market.offers.length + career.market.loanOffers.length} />
        <main key={tab} className="min-h-0 min-w-0 flex-1 pt-[max(0.25rem,env(safe-area-inset-top))] pr-3 pb-[env(safe-area-inset-bottom)] pl-[max(0.75rem,env(safe-area-inset-left))]">
          {reportId && <ClubReport key={reportId} clubId={reportId} onBack={() => setReportId(null)} onOffer={(id) => go('market', { playerId: id })} />}
          {/* המסך שמתחת לדוח נשאר טעון, כדי שחזרה תשמור על הליגה והתצוגה שנבחרו */}
          <div className={reportId ? 'hidden' : 'contents'}>
            {tab === 'home' && <HomeScreen onPlay={() => setInMatch({ game: null })} onGo={go} onClub={setReportId} onLeave={leave} />}
            {tab === 'team' && <TeamScreen view={view} onView={setView} onEvent={() => go('prep')} />}
            {tab === 'prep' && <PrepScreen onPlay={(game) => setInMatch({ game })} onSquad={() => go('team', { teamView: 'seniors' })} onBack={() => go(prepFrom)} />}
            {tab === 'schedule' && <ScheduleScreen onEvent={() => go('prep')} />}
            {tab === 'competitions' && <CompetitionsScreen onClub={setReportId} onHistory={() => go('history')} />}
            {tab === 'training' && <TrainingScreen />}
            {tab === 'market' && <MarketScreen playerId={offerId} view={marketView} onView={setMarketView} />}
            {tab === 'finance' && <FinanceScreen view={financeView} onView={setFinanceView} />}
            {tab === 'history' && <HistoryScreen onBack={() => go(historyFrom)} />}
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="fixed inset-x-0 top-0 flex h-app flex-col overflow-hidden bg-linear-to-b from-[#0a2233] to-deep">
      {saveFailed && (
        <p role="alert" className="bg-rope px-4 py-1.5 text-sm font-semibold text-deep">
          השמירה נכשלה: אין מקום פנוי בדפדפן. ייצאו גיבוי או מחקו קריירה ישנה.
        </p>
      )}
      {screen}
      <UpdateToast hidden={Boolean(inMatch)} />
      {portrait && <RotateOverlay />}
    </div>
  )
}
