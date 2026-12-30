import { Lightbulb, X } from 'lucide-react'

// המלצת עוזר המאמן: שורה אחת מעל שורת השדרן. גולשת רק על שפת הבריכה, ולא משנה את גודל הציור.
export default function TipBar({ tip, onApply, onClose }) {
  return (
    <section aria-label="המלצת עוזר המאמן" className="absolute inset-x-0 bottom-0 flex h-9 items-stretch border-t border-aqua bg-raised ps-3">
      <p role="status" className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold">
        <Lightbulb size={16} aria-hidden="true" className="shrink-0 text-buoy" />
        <span className="truncate">{tip.text}</span>
      </p>
      <button type="button" onClick={onApply} className="min-w-20 shrink-0 bg-aqua px-3 text-sm font-bold text-deep">
        {tip.label}
      </button>
      <button type="button" aria-label="סגירת ההמלצה" onClick={onClose} className="grid w-11 shrink-0 place-items-center text-mist">
        <X size={18} />
      </button>
    </section>
  )
}
