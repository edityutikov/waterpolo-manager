import { Volume2, VolumeX } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { isMuted, setMuted, subscribeMuted } from '../../audio/sound.js'

export default function MuteButton({ className = 'grid size-11 place-items-center rounded-xl' }) {
  const muted = useSyncExternalStore(subscribeMuted, isMuted)
  const Icon = muted ? VolumeX : Volume2
  return (
    <button type="button" aria-label={muted ? 'הפעלת סאונד' : 'השתקה'} onClick={() => setMuted(!muted)} className={`${className} ${muted ? 'text-rope' : 'text-mist'}`}>
      <Icon size={20} aria-hidden="true" />
    </button>
  )
}
