import { useEffect, useRef } from 'react'

// כיסוי מלא במצב אנכי. showModal שם אותו מעל כל חלון פתוח ונועל את מה שמתחתיו.
export default function RotateOverlay() {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    const show = () => !el.open && el.isConnected && el.showModal()
    show()
    el.addEventListener('close', show)
    return () => {
      el.removeEventListener('close', show)
      el.close()
    }
  }, [])
  return (
    <dialog ref={ref} aria-labelledby="rotate-title" onCancel={(e) => e.preventDefault()} className="rotate-overlay">
      <svg viewBox="0 0 120 120" className="w-40" aria-hidden="true">
        <path d="M18 42 A46 46 0 0 1 84 21" fill="none" stroke="var(--color-aqua)" strokeWidth="5" strokeLinecap="round" />
        <path d="M74 12 L87 22 L73 31" fill="none" stroke="var(--color-aqua)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <g className="rotate-phone">
          <rect x="41" y="28" width="38" height="68" rx="7" fill="var(--color-surface)" stroke="var(--color-foam)" strokeWidth="4" />
          <rect x="46" y="36" width="28" height="50" rx="2" fill="#1ba6c9" />
          <path d="M46 61 H74" stroke="#ffffff" strokeWidth="1.5" />
          <path d="M46 43 H74 M46 79 H74" stroke="var(--color-buoy)" strokeWidth="1.5" strokeDasharray="3 2" />
          <circle cx="62" cy="54" r="3.6" fill="var(--color-buoy)" />
        </g>
      </svg>
      <h1 id="rotate-title" className="text-2xl leading-tight font-black">
        סובב את הטלפון לרוחב
        <br />
        <span className="text-buoy">כדי לשחק</span>
      </h1>
      <div className="lane-rope w-48" />
      <p className="text-mist">המשחק ממשיך מאותה נקודה</p>
    </dialog>
  )
}
