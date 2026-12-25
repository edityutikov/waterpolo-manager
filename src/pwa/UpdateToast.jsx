import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from '../ui/components/bits.jsx'

// גרסה חדשה נכנסת רק באישור, כי רענון באמצע משחק מוחק אותו (hidden).
export default function UpdateToast({ hidden }) {
  const {
    needRefresh: [ready, setReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(url, registration) {
      // אפליקציה מותקנת נשארת פתוחה ימים: בודקים עדכון בכל חזרה אליה
      if (registration) {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && navigator.onLine) registration.update().catch(() => {})
        })
      }
    },
  })
  if (!ready || hidden) return null
  return (
    <div role="status" className="fixed bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-line bg-raised py-2 ps-4 pe-2 shadow-xl">
      <p className="font-semibold">גרסה חדשה מוכנה</p>
      <Button variant="primary" onClick={() => updateServiceWorker(true)}>
        רענון
      </Button>
      <Button variant="ghost" className="px-2" onClick={() => setReady(false)}>
        אחר כך
      </Button>
    </div>
  )
}
