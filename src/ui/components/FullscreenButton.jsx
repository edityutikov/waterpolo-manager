import { Maximize, Minimize } from 'lucide-react'
import { useSyncExternalStore } from 'react'

const subscribe = (fn) => {
  document.addEventListener('fullscreenchange', fn)
  return () => document.removeEventListener('fullscreenchange', fn)
}
const isFull = () => Boolean(document.fullscreenElement)

const toggle = () => {
  const change = isFull() ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })
  change.catch(() => {}) // הדפדפן סירב: נשארים במצב הנוכחי
}

// מופיע רק כשהדפדפן תומך (אנדרואיד ודסקטופ, לא iPhone)
export default function FullscreenButton({ className }) {
  const full = useSyncExternalStore(subscribe, isFull)
  if (!document.fullscreenEnabled) return null
  const Icon = full ? Minimize : Maximize
  return (
    <button type="button" aria-label={full ? 'יציאה ממסך מלא' : 'מסך מלא'} onClick={toggle} className={`${className} ${full ? 'text-buoy' : 'text-mist'}`}>
      <Icon size={20} aria-hidden="true" />
    </button>
  )
}
