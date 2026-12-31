import { ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { CLUBS } from '../../data/clubs.js'
import { DEFAULT_NAME, MODES } from '../../data/board.js'
import { LEAGUE_BY_ID } from '../../data/leagues.js'
import { useGame } from '../../state/useGame.js'
import { createCareer } from '../../world/generateWorld.js'
import { Button, Column, Columns, Segmented } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import LeagueChips from '../components/LeagueChips.jsx'
import { formatMoney } from '../format.js'

const FIELD = 'min-h-11 w-full rounded-xl border border-line bg-surface px-4 text-base text-foam placeholder:text-mist'

export default function NewCareerScreen({ slot, onBack }) {
  const { dispatch } = useGame()
  const [manager, setManager] = useState('')
  const [league, setLeague] = useState('isr')
  const [clubId, setClubId] = useState(null)
  const [mode, setMode] = useState('owner')
  const [pick, setPick] = useState('pick')
  const [name, setName] = useState('')
  const [colors, setColors] = useState(['#1c4fc4', '#ffd23f'])

  const creating = league === 'isr' && pick === 'create'
  const clubs = CLUBS.filter((c) => c.leagueId === league)
  const missing = creating && name.trim().length < 2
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
      mode,
      customClub: creating ? { replaceId: clubId, name: name.trim(), colors } : undefined,
    })
    dispatch({ type: 'OPEN', slot, career })
  }

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-2 pt-[max(0.25rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom)] pl-[max(0.75rem,env(safe-area-inset-left))]">
      <header className="flex min-h-12 shrink-0 items-center gap-1">
        <button type="button" onClick={onBack} aria-label="חזרה" className="grid size-11 place-items-center">
          <ArrowRight size={24} />
        </button>
        <h1 className="flex-1 text-xl font-black">קריירה חדשה</h1>
        <Button variant="primary" className="min-w-52" disabled={Boolean(missing)} onClick={start}>
          {missing ?? 'יוצאים לדרך'}
        </Button>
      </header>
      <Columns className="grid-cols-[1fr_1.25fr]">
        <Column>
          {/* בלי כותרות, כדי שמצב, שם וליגה ייכנסו בגובה 330 */}
          <Segmented
            label="מצב משחק"
            value={mode}
            onChange={setMode}
            options={MODES.map((m) => ({ id: m.id, name: m.name }))}
          />
          <p className="mt-1 px-1 text-xs text-mist">{MODES.find((m) => m.id === mode).hint}</p>
          <label className="my-1.5 flex items-center gap-2">
            <span className="shrink-0 font-semibold">שם המאמן</span>
            <input className={`min-w-0 flex-1 ${FIELD}`} value={manager} placeholder={DEFAULT_NAME} maxLength={24} autoComplete="off" onChange={(e) => setManager(e.target.value)} />
          </label>

          <LeagueChips
            cols="grid-cols-3"
            value={league}
            onChange={(id) => {
              setLeague(id)
              setClubId(null)
            }}
          />
          <div className="h-3" />

          {league === 'isr' && (
            <Segmented
              label="אופן הבחירה"
              value={pick}
              onChange={setPick}
              options={[
                { id: 'pick', name: 'קבוצה קיימת' },
                { id: 'create', name: 'קבוצה משלי' },
              ]}
            />
          )}

          {creating && (
            <div className="mt-3 space-y-3">
              <label className="block">
                <span className="mb-1 block font-semibold">שם הקבוצה</span>
                <input className={FIELD} value={name} maxLength={22} autoComplete="off" onChange={(e) => setName(e.target.value)} />
              </label>
              <div className="flex items-center gap-4">
                <ClubBadge club={{ id: clubId ?? 'isr-1', short: name, colors }} size={56} />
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
            </div>
          )}
        </Column>
        <Column>
          <h2 className="mb-1 font-semibold">{creating ? 'איזו קבוצה להחליף?' : <bdi>{LEAGUE_BY_ID[league].name}</bdi>}</h2>
          <ul className="grid grid-cols-2 gap-2">
            {clubs.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  aria-pressed={clubId === c.id}
                  onClick={() => setClubId(c.id)}
                  className={`flex w-full items-center gap-2 rounded-2xl p-2 text-start ${clubId === c.id ? 'bg-raised ring-2 ring-buoy' : 'bg-surface'}`}
                >
                  <ClubBadge club={c} />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm leading-tight font-bold">{c.name}</span>
                    <span className="num block text-xs text-mist">תקציב {formatMoney(c.budget)}</span>
                  </span>
                  <span className="text-center">
                    <span className="num block text-lg leading-tight font-black">{c.prestige}</span>
                    <span className="block text-xs text-mist">יוקרה</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Column>
      </Columns>
    </div>
  )
}
