import { House, Trophy, Users } from 'lucide-react'

const TABS = [
  { id: 'home', name: 'בית', Icon: House },
  { id: 'squad', name: 'סגל וטקטיקה', Icon: Users },
  { id: 'leagues', name: 'ליגות', Icon: Trophy },
]

export default function BottomNav({ tab, onChange }) {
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
          <Icon size={22} aria-hidden="true" />
          {name}
        </button>
      ))}
    </nav>
  )
}
