import { Download, Plus, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { deleteCareer, downloadCareer, listSaves, loadCareer, parseImport, saveCareer } from '../../state/saves.js'
import { useGame } from '../../state/useGame.js'
import { SEASON_DAYS, seasonLabel } from '../../world/calendar.js'
import { Button } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import Sheet from '../components/Sheet.jsx'
import { formatStamp } from '../format.js'

const MAX_IMPORT_BYTES = 5 * 1024 * 1024

export default function StartScreen({ onNew }) {
  const { dispatch } = useGame()
  const [saves, setSaves] = useState(() => listSaves())
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState(null)
  const fileInput = useRef(null)
  const importSlot = useRef(null)

  const open = (slot) => {
    try {
      dispatch({ type: 'OPEN', slot, career: loadCareer(slot) })
    } catch (e) {
      setError(e.message)
    }
  }

  const importFile = async (event) => {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    try {
      if (file.size > MAX_IMPORT_BYTES) throw new Error('הקובץ גדול מדי לשמירה של המשחק')
      saveCareer(importSlot.current, parseImport(await file.text()))
      setError('')
      setSaves(listSaves())
    } catch (e) {
      setError(e.name === 'QuotaExceededError' ? 'אין מקום פנוי בדפדפן לשמירה נוספת' : e.message)
    }
  }

  return (
    <main className="flex-1 overflow-y-auto px-4 pt-[max(3.5rem,env(safe-area-inset-top))] pb-8">
      <h1 className="text-5xl leading-none font-black">
        מנג׳ר
        <br />
        <span className="text-buoy">כדורמים</span>
      </h1>
      <div className="lane-rope my-6" />
      <p className="mb-6 text-lg text-mist">אתה על שפת הבריכה. בחר קבוצה, הרכב וטקטיקה, ונהל את המשחק בזמן אמת.</p>

      {error && (
        <p role="alert" className="mb-4 rounded-xl bg-rope px-4 py-3 font-semibold text-deep">
          {error}
        </p>
      )}

      <ul className="space-y-3">
        {saves.map((s) => (
          <li key={s.slot} className="rounded-2xl bg-surface p-3">
            {s.empty ? (
              <div className="flex gap-2">
                <Button variant="primary" className="flex-1" onClick={() => onNew(s.slot)}>
                  <Plus size={20} aria-hidden="true" />
                  קריירה חדשה
                </Button>
                <Button
                  onClick={() => {
                    importSlot.current = s.slot
                    fileInput.current.click()
                  }}
                >
                  <Upload size={18} aria-hidden="true" />
                  ייבוא
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-1">
                {s.old ? (
                  <p className="flex-1 px-1 text-mist">קריירה מגרסה קודמת במשבצת {s.slot}. אי אפשר להמשיך אותה, אבל אפשר לייצא או למחוק.</p>
                ) : s.broken ? (
                  <p className="flex-1 px-1 text-mist">השמירה במשבצת {s.slot} פגומה ולא ניתנת לפתיחה.</p>
                ) : (
                  <button type="button" onClick={() => open(s.slot)} className="flex min-w-0 flex-1 items-center gap-3 p-1 text-start">
                    <ClubBadge club={s.club} size={44} />
                    <span className="min-w-0">
                      <span className="block truncate text-lg font-bold">{s.club.name}</span>
                      <span className="block truncate text-sm text-mist">
                        {s.managerName}, <span className="num">{seasonLabel(s.year)}</span>
                        {s.day >= SEASON_DAYS && ', העונה הסתיימה'}
                      </span>
                      <span className="num block text-sm text-mist">נשמר {formatStamp(s.savedAt)}</span>
                    </span>
                  </button>
                )}
                <button type="button" aria-label="ייצוא גיבוי" onClick={() => downloadCareer(s.slot)} className="grid size-11 place-items-center text-aqua">
                  <Download size={20} />
                </button>
                <button type="button" aria-label="מחיקת קריירה" onClick={() => setRemoving(s)} className="grid size-11 place-items-center text-rope">
                  <Trash2 size={20} />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <input ref={fileInput} type="file" accept="application/json,.json" onChange={importFile} className="hidden" aria-label="קובץ גיבוי" />

      {removing && (
        <Sheet title="מחיקת קריירה" onClose={() => setRemoving(null)}>
          <p className="mb-4">
            {removing.club ? `הקריירה ב${removing.club.name} תימחק לצמיתות.` : removing.old ? 'הקריירה מהגרסה הקודמת תימחק לצמיתות.' : 'השמירה הפגומה תימחק לצמיתות.'} אפשר לייצא גיבוי לפני כן.
          </p>
          <div className="flex gap-2">
            <Button
              variant="danger"
              className="flex-1"
              onClick={() => {
                deleteCareer(removing.slot)
                setRemoving(null)
                setError('')
                setSaves(listSaves())
              }}
            >
              מחיקה
            </Button>
            <Button className="flex-1" onClick={() => setRemoving(null)}>
              ביטול
            </Button>
          </div>
        </Sheet>
      )}
    </main>
  )
}
