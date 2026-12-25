import { ArrowRight, Check } from 'lucide-react'
import { useState } from 'react'
import { CLUBS } from '../../data/clubs.js'
import { LEAGUE_BY_ID } from '../../data/leagues.js'
import { useGame } from '../../state/useGame.js'
import { createCareer } from '../../world/generateWorld.js'
import { Button, Segmented } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import LeagueChips from '../components/LeagueChips.jsx'
import { formatMoney } from '../format.js'

const FIELD = 'min-h-12 w-full rounded-xl border border-line bg-surface px-4 text-base text-foam placeholder:text-mist'

export default function NewCareerScreen({ slot, onBack }) {
  const { dispatch } = useGame()
  const [manager, setManager] = useState('')
  const [league, setLeague] = useState('isr')
  const [clubId, setClubId] = useState(null)
  const [mode, setMode] = useState('pick')
  const [name, setName] = useState('')
  const [colors, setColors] = useState(['#1c4fc4', '#ffd23f'])

  const creating = league === 'isr' && mode === 'create'
  const clubs = CLUBS.filter((c) => c.leagueId === league)
  const missing = !manager.trim()
    ? 'כתוב את שם המאמן'
    : creating && name.trim().length < 2
      ? 'כתוב שם לקבוצה'
      : !clubId
        ? creating
          ? 'בחר איזו קבוצה להחליף'
          : 'בחר קבוצה'
        : null

  const start = () => {
    const career = createCareer({
      seed: crypto.getRandomValues(new Uint32Array(1))[0],
      managerName: manager.trim(),
      clubId,
      customClub: creating ? { replaceId: clubId, name: name.trim(), colors } : undefined,
    })
    dispatch({ type: 'OPEN', slot, career })
  }

  return (
    <>
      <header className="flex items-center gap-1 px-1 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onBack} aria-label="חזרה" className="grid size-11 place-items-center">
          <ArrowRight size={24} />
        </button>
        <h1 className="text-xl font-bold">קריירה חדשה</h1>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-6">
        <label className="mb-5 block">
          <span className="mb-1 block font-semibold">שם המאמן</span>
          <input className={FIELD} value={manager} maxLength={24} autoComplete="off" onChange={(e) => setManager(e.target.value)} />
        </label>

        <h2 className="mb-1 font-semibold">ליגה</h2>
        <LeagueChips
          value={league}
          onChange={(id) => {
            setLeague(id)
            setClubId(null)
          }}
        />
        <p className="mt-2 mb-4 text-mist">
          {LEAGUE_BY_ID[league].country}, <bdi>{LEAGUE_BY_ID[league].name}</bdi>
        </p>

        {league === 'isr' && (
          <Segmented
            label="אופן הבחירה"
            value={mode}
            onChange={setMode}
            options={[
              { id: 'pick', name: 'קבוצה קיימת' },
              { id: 'create', name: 'קבוצה משלי' },
            ]}
          />
        )}

        {creating && (
          <div className="mt-4 space-y-4">
            <label className="block">
              <span className="mb-1 block font-semibold">שם הקבוצה</span>
              <input className={FIELD} value={name} maxLength={22} autoComplete="off" onChange={(e) => setName(e.target.value)} />
            </label>
            <div className="flex items-center gap-4">
              <ClubBadge club={{ id: 'new', colors }} size={56} />
              {['צבע ראשי', 'צבע משני'].map((label, i) => (
                <label key={label} className="flex-1 text-sm">
                  <span className="mb-1 block">{label}</span>
                  <input
                    type="color"
                    value={colors[i]}
                    onChange={(e) => setColors(colors.map((c, k) => (k === i ? e.target.value : c)))}
                    className="h-11 w-full rounded-lg border border-line bg-surface p-1"
                  />
                </label>
              ))}
            </div>
            <h2 className="font-semibold">איזו קבוצה להחליף בליגה?</h2>
          </div>
        )}

        <ul className="mt-4 space-y-2">
          {clubs.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={clubId === c.id}
                onClick={() => setClubId(c.id)}
                className={`flex w-full items-center gap-3 rounded-2xl p-3 text-start ${clubId === c.id ? 'bg-raised ring-2 ring-buoy' : 'bg-surface'}`}
              >
                <ClubBadge club={c} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{c.name}</span>
                  <span className="num block text-sm text-mist">תקציב {formatMoney(c.budget)}</span>
                </span>
                <span className="text-center">
                  <span className="num block text-xl leading-tight font-black">{c.prestige}</span>
                  <span className="block text-xs text-mist">יוקרה</span>
                </span>
                <Check size={20} aria-hidden="true" className={clubId === c.id ? 'text-buoy' : 'invisible'} />
              </button>
            </li>
          ))}
        </ul>
      </main>
      <footer className="border-t border-line bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button variant="primary" className="w-full" disabled={Boolean(missing)} onClick={start}>
          {missing ?? 'יוצאים לדרך'}
        </Button>
      </footer>
    </>
  )
}
