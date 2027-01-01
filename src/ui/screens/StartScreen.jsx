import { Download, Plus, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { MODES } from '../../data/board.js'
import { deleteCareer, downloadCareer, listSaves, loadCareer, parseImport, saveCareer } from '../../state/saves.js'
import { useGame } from '../../state/useGame.js'
import { seasonLabel } from '../../world/calendar.js'
import { Button } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import FullscreenButton from '../components/FullscreenButton.jsx'
import MuteButton from '../components/MuteButton.jsx'
import Sheet from '../components/Sheet.jsx'
import VersionTag from '../components/VersionTag.jsx'
import { formatStamp } from '../format.js'

const MAX_IMPORT_BYTES = 5 * 1024 * 1024

export default function StartScreen({ onNew }) {
  const { dispatch } = useGame()
  const [saves, setSaves] = useState(() => listSaves())
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState(null)
  const fileInput = useRef(null)
  const taken = saves.filter((s) => !s.empty)
  const freeSlot = saves.find((s) => s.empty)?.slot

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
      saveCareer(freeSlot, parseImport(await file.text()))
      setError('')
      setSaves(listSaves())
    } catch (e) {
      setError(e.name === 'QuotaExceededError' ? 'אין מקום פנוי בדפדפן לשמירה נוספת' : e.message)
    }
  }

  return (
    <main className="relative mx-auto grid min-h-0 w-full max-w-5xl flex-1 grid-cols-[1fr_1.2fr] gap-6 pt-[env(safe-area-inset-top)] pr-[max(1.5rem,env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom)] pl-[max(1rem,env(safe-area-inset-left))]">
      <VersionTag className="absolute right-[max(1rem,env(safe-area-inset-right))] bottom-[env(safe-area-inset-bottom)] min-h-11 px-2" />
      <div className="flex min-h-0 flex-col justify-center">
        <h1 className="text-5xl leading-none font-black">
          מנג׳ר
          <br />
          <span className="text-buoy">כדורמים</span>
        </h1>
        <div className="lane-rope my-5" />
        <p className="text-mist">אתה על שפת הבריכה. בחר קבוצה, הרכב וטקטיקה, ונהל את המשחק בזמן אמת.</p>
        <div className="mt-4 flex gap-2">
          <MuteButton className="grid size-11 place-items-center rounded-xl bg-surface" />
          <FullscreenButton className="grid size-11 place-items-center rounded-xl bg-surface" />
        </div>
      </div>

      <div className="scroll-thin flex min-h-0 flex-col overflow-y-auto py-3 *:shrink-0 before:m-auto after:m-auto">
        {error && (
          <p role="alert" className="mb-4 rounded-xl bg-rope px-4 py-3 font-semibold text-deep">
            {error}
          </p>
        )}

        {taken.length > 0 && (
          <ul className="mb-2.5 space-y-2.5">
            {taken.map((s) => (
              <li key={s.slot} className="rounded-2xl bg-surface p-3">
                <div className="flex items-center gap-1">
                  {s.old ? (
                    <p className="flex-1 px-1 text-mist">קריירה מגרסה ישנה מדי (משבצת {s.slot}). אפשר רק לייצא או למחוק.</p>
                  ) : s.newer ? (
                    <p className="flex-1 px-1 text-mist">השמירה במשבצת {s.slot} נוצרה בגרסה חדשה יותר. צריך לעדכן את המשחק.</p>
                  ) : s.broken ? (
                    <p className="flex-1 px-1 text-mist">השמירה במשבצת {s.slot} פגומה ולא ניתנת לפתיחה.</p>
                  ) : (
                    <button type="button" onClick={() => open(s.slot)} className="flex min-w-0 flex-1 items-center gap-3 p-1 text-start">
                      <ClubBadge club={s.club} size={44} />
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-lg font-bold">{s.club.name}</span>
                          <span className="shrink-0 rounded bg-raised px-1.5 text-xs font-semibold text-aqua">{MODES.find((m) => m.id === s.mode)?.short}</span>
                        </span>
                        <span className="block truncate text-sm text-mist">
                          {s.managerName}, <span className="num">{seasonLabel(s.year)}</span>
                          {s.jobless ? ', ללא מועדון' : s.over && ', העונה הסתיימה'}
                        </span>
                        <span className={`num block truncate text-sm ${s.converts ? 'text-aqua' : 'text-mist'}`}>
                          {s.converts ? 'תומר לגרסה החדשה בפתיחה' : `נשמר ${formatStamp(s.savedAt)}`}
                        </span>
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
              </li>
            ))}
          </ul>
        )}
        {freeSlot ? (
          <div className="flex gap-2">
            <Button variant="primary" className="flex-1" onClick={() => onNew(freeSlot)}>
              <Plus size={20} aria-hidden="true" />
              קריירה חדשה
            </Button>
            <Button onClick={() => fileInput.current.click()}>
              <Upload size={18} aria-hidden="true" />
              ייבוא
            </Button>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-line px-3 py-2 text-center text-sm text-mist">המשבצות מלאות. מחק שמירה כדי לפתוח חדשה.</p>
        )}
      </div>
      <input ref={fileInput} type="file" accept="application/json,.json" onChange={importFile} className="hidden" aria-label="קובץ גיבוי" />

      {removing && (
        <Sheet title="מחיקת קריירה" onClose={() => setRemoving(null)}>
          <p className="mb-4">
            {removing.jobless ? `הקריירה של ${removing.managerName} תימחק לצמיתות.` : removing.club ? `הקריירה ב${removing.club.name} תימחק לצמיתות.` : removing.old || removing.newer ? 'הקריירה מהגרסה האחרת תימחק לצמיתות.' : 'השמירה הפגומה תימחק לצמיתות.'}{' '}
            אפשר לייצא גיבוי לפני כן.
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
