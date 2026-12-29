import { ArrowLeftRight, CalendarDays, Dumbbell, House, Landmark, Trophy, Users } from 'lucide-react'
import FullscreenButton from './FullscreenButton.jsx'
import MuteButton from './MuteButton.jsx'
import VersionTag from './VersionTag.jsx'

const TABS = [
  { id: 'home', name: 'בית', Icon: House },
  { id: 'team', name: 'קבוצה', Icon: Users },
  { id: 'schedule', name: 'לו"ז', Icon: CalendarDays },
  { id: 'competitions', name: 'תחרויות', Icon: Trophy },
  { id: 'training', name: 'אימונים', Icon: Dumbbell },
  { id: 'market', name: 'העברות', Icon: ArrowLeftRight },
  { id: 'finance', name: 'כספים', Icon: Landmark },
]

// הלשוניות מתחלקות בגובה שנשאר מעל שורת הכפתורים והגרסה, ולכן הכול נכנס גם ב-330px בלי גלילה
export default function SideNav({ tab, onChange, offers = 0 }) {
  return (
    <nav
      aria-label="ניווט ראשי"
      className="no-scrollbar flex min-h-0 shrink-0 flex-col items-stretch overflow-x-hidden overflow-y-auto border-e border-line bg-surface pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)]"
    >
      {TABS.map(({ id, name, Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={tab === id ? 'page' : undefined}
          onClick={() => onChange(id)}
          className={`relative flex max-h-20 min-h-8 w-16 flex-1 flex-col items-center justify-center gap-0.5 text-xs leading-none font-semibold ${tab === id ? 'bg-raised text-buoy' : 'text-mist active:bg-raised'}`}
        >
          {tab === id && <span aria-hidden="true" className="absolute inset-y-1.5 right-0 w-1 rounded-l-full bg-buoy" />}
          <span className="relative">
            <Icon size={18} aria-hidden="true" />
            {id === 'market' && offers > 0 && (
              <span className="num absolute -top-1.5 -left-3.5 grid size-4.5 place-items-center rounded-full bg-rope text-xs font-bold text-deep" aria-label={`${offers} הצעות פתוחות`}>
                {offers}
              </span>
            )}
          </span>
          {name}
        </button>
      ))}
      <div className="mt-auto flex w-16 shrink-0 border-t border-line">
        <MuteButton className="grid min-h-9 flex-1 place-items-center" />
        <FullscreenButton className="grid min-h-9 flex-1 place-items-center" />
      </div>
      <VersionTag className="h-5 w-16 shrink-0" />
    </nav>
  )
}
