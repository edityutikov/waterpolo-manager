import { ArrowLeftRight, Dumbbell, House, Trophy, Users } from 'lucide-react'

const TABS = [
  { id: 'home', name: 'בית', Icon: House },
  { id: 'squad', name: 'סגל', Icon: Users },
  { id: 'competitions', name: 'תחרויות', Icon: Trophy },
  { id: 'training', name: 'אימונים', Icon: Dumbbell },
  { id: 'market', name: 'העברות', Icon: ArrowLeftRight },
]

export default function BottomNav({ tab, onChange, offers = 0 }) {
  return (
    <nav aria-label="ניווט ראשי" className="flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
      {TABS.map(({ id, name, Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={tab === id ? 'page' : undefined}
          onClick={() => onChange(id)}
          className={`flex min-h-15 flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold ${tab === id ? 'text-buoy' : 'text-mist'}`}
        >
          <span className="relative">
            <Icon size={22} aria-hidden="true" />
            {id === 'market' && offers > 0 && (
              <span className="num absolute -top-2 -left-3 grid size-4.5 place-items-center rounded-full bg-rope text-xs font-bold text-deep" aria-label={`${offers} הצעות פתוחות`}>
                {offers}
              </span>
            )}
          </span>
          {name}
        </button>
      ))}
    </nav>
  )
}
