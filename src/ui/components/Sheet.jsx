import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'

// גיליון תחתון על בסיס <dialog>. clear = הרקע נשאר גלוי (במשחק).
export default function Sheet({ title, onClose, clear = false, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el.open) el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={`sheet ${clear ? 'sheet--clear' : ''}`}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <header className="flex items-center justify-between gap-2 border-b border-line py-1 ps-4 pe-1">
        <h2 className="truncate text-lg font-bold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="סגירה" className="grid size-11 place-items-center text-mist">
          <X size={22} />
        </button>
      </header>
      <div className="min-h-0 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
    </dialog>
  )
}
