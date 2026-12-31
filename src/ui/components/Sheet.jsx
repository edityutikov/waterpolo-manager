import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'

// חלון קופץ במרכז המסך, על בסיס <dialog>. wide: לטפסים עם כמה עמודות.
export default function Sheet({ title, onClose, wide = false, bodyClass = 'p-4', children }) {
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
      className={`sheet ${wide ? 'wide' : ''}`}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <header className="flex items-center justify-between gap-2 border-b border-line ps-4 pe-1">
        <h2 className="truncate text-lg font-bold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="סגירה" className="grid size-11 place-items-center text-mist">
          <X size={22} />
        </button>
      </header>
      <div className={`min-h-0 overflow-y-auto ${bodyClass}`}>{children}</div>
    </dialog>
  )
}
