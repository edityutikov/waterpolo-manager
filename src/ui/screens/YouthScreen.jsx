import { Star } from 'lucide-react'
import { useState } from 'react'
import { useGame } from '../../state/useGame.js'
import { staffOf } from '../../world/staff.js'
import { LAYERS, LAYER_NAMES, graduates, layerOf, promoteBlock, starsAccuracy, starsOf, seasonGain, youthPlayers } from '../../world/youth.js'
import { youthPosition, youthTable } from '../../world/youthLeague.js'
import { Button, Card, Column, Columns, Page, SectionTitle, Segmented, Select } from '../components/bits.jsx'
import PlayerCard from '../components/PlayerCard.jsx'
import PlayerRow from '../components/PlayerRow.jsx'
import { Stars, Trend } from '../components/playerTags.jsx'
import StandingsTable from '../components/StandingsTable.jsx'
import { average } from '../format.js'

const SORTS = [
  ['overall', 'דירוג'],
  ['potential', 'פוטנציאל'],
  ['gain', 'התקדמות'],
  ['age', 'גיל'],
]

const statsText = (p) => {
  const form = average(p.ratings)
  return `${p.season.apps} מש׳, ${p.position === 'GK' ? `${p.season.saves} הצלות` : `${p.season.goals} שערים`}${form ? `, יכולת ${form.toFixed(1)}` : ''}`
}

export default function YouthScreen({ tabs }) {
  const { career, dispatch } = useGame()
  const [layer, setLayer] = useState('u18')
  const [sort, setSort] = useState('overall')
  const [onlyWatched, setOnlyWatched] = useState(false)
  const [openId, setOpenId] = useState(null)
  const { watch } = career.youth
  const watched = (p) => watch[p.id] !== undefined
  const waiting = graduates(career)
  const key = { overall: (p) => -p.overall, potential: (p) => -starsOf(career, p), gain: (p) => -seasonGain(p), age: (p) => p.age }[sort]
  const list = (onlyWatched ? youthPlayers(career).filter(watched) : [...career.youth[layer]]).sort((a, b) => key(a) - key(b) || b.overall - a.overall)
  const open = youthPlayers(career).find((p) => p.id === openId)
  const act = (action) => {
    setOpenId(null)
    dispatch(action)
  }

  const row = (p) => (
    <PlayerRow
      key={p.id}
      player={p}
      selected={openId === p.id}
      onClick={() => setOpenId(openId === p.id ? null : p.id)}
      note={
        <>
          <Stars player={p} /> {statsText(p)}
        </>
      }
      side={<Trend player={p} />}
      action={
        <button
          type="button"
          aria-pressed={watched(p)}
          aria-label={`${watched(p) ? 'הסרה מהמעקב' : 'הוספה למעקב'}: ${p.name}`}
          onClick={() => dispatch({ type: 'TOGGLE_WATCH', playerId: p.id })}
          className="grid size-11 shrink-0 place-items-center"
        >
          <Star size={20} aria-hidden="true" className={watched(p) ? 'fill-aqua text-aqua' : 'text-mist'} />
        </button>
      }
    />
  )

  return (
    <Page
      title="נוער"
      tabs={tabs}
      actions={
        <>
          <Segmented
            compact
            label="שכבה"
            value={onlyWatched ? null : layer}
            onChange={(id) => {
              setOnlyWatched(false)
              setLayer(id)
            }}
            options={LAYERS.map((id) => ({ id, name: `${LAYER_NAMES[id]} (${career.youth[id].length})` }))}
          />
          <button
            type="button"
            aria-pressed={onlyWatched}
            onClick={() => setOnlyWatched(!onlyWatched)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold ${onlyWatched ? 'bg-raised text-buoy' : 'text-mist'}`}
          >
            <Star size={16} aria-hidden="true" />
            במעקב ({Object.keys(watch).length})
          </button>
        </>
      }
    >
      <Columns className="grid-cols-[1.15fr_1fr]">
        <Column>
          {waiting.length > 0 && <Graduates list={waiting} career={career} row={row} act={act} />}
          <div className="mb-2 grid grid-cols-[1fr_9rem] items-end gap-2">
            <p className="pb-1 text-xs text-mist">מתאמנים ומשחקים לבד. הכוכבים הם הפוטנציאל ביחס לרמת המועדון, בדיוק {starsAccuracy(career)}.</p>
            <Select label="מיון" value={sort} onChange={setSort} options={SORTS} />
          </div>
          {list.length ? (
            <Card flush>
              <ul>{list.map(row)}</ul>
            </Card>
          ) : (
            <p className="rounded-2xl border border-dashed border-line p-4 text-center text-sm text-mist">אין שחקנים במעקב. לחץ על הכוכב ליד שחקן כדי לקבל עליו עדכונים.</p>
          )}
        </Column>
        <Column key={openId ?? layer}>
          {open ? (
            <PlayerCard player={open} youth>
              <Promotion career={career} player={open} act={act} />
            </PlayerCard>
          ) : (
            <Overview career={career} layer={layer} />
          )}
        </Column>
      </Columns>
    </Page>
  )
}

function Promotion({ career, player, act }) {
  const blocked = promoteBlock(career, player)
  const leaving = graduates(career).includes(player)
  return (
    <div className="mt-2">
      {blocked && <p className="mb-2 rounded-xl bg-raised px-3 py-1.5 text-sm text-mist">{blocked}.</p>}
      <div className="flex gap-2">
        {!blocked && (
          <Button variant="primary" className="flex-1 text-sm" onClick={() => act({ type: 'PROMOTE_YOUTH', playerId: player.id })}>
            {leaving ? 'החתמה לבוגרים' : 'קידום לבוגרים'}
          </Button>
        )}
        {leaving && (
          <Button className="flex-1 text-sm" onClick={() => act({ type: 'RELEASE_YOUTH', playerIds: [player.id] })}>
            שחרור
          </Button>
        )}
      </div>
      {!leaving && (
        <p className="mt-1.5 text-xs text-mist">
          משחק בקבוצת {LAYER_NAMES[layerOf(career, player.id)]}. {player.signed ? 'יש לו חוזה בוגרים, והשכר משולם גם בנוער.' : 'בקידום הוא משחק בלי חוזה ובלי שכר, עד החתימה בגיל 19.'} אפשר להחזיר אותו לנוער בהמשך העונה.
        </p>
      )}
    </div>
  )
}

// סוף עונה: כל מי שמגיע ל-19 מחכה להחתמה או לשחרור, ורק אחר כך אפשר לעבור עונה
function Graduates({ list, career, row, act }) {
  const full = promoteBlock(career)
  return (
    <section className="mb-4 rounded-2xl ring-2 ring-buoy">
      <Card>
        <h2 className="font-bold">מגיעים לגיל 19: החתמה או שחרור</h2>
        <p className="mt-0.5 text-sm text-mist">{full ? `${full}.` : 'לחץ על שחקן כדי להחתים אותו לבוגרים או לשחרר.'} העונה הבאה תיפתח רק אחרי שתחליט על כולם.</p>
        <ul className="mt-2 overflow-hidden rounded-xl bg-deep/40">{list.map(row)}</ul>
        <Button className="mt-2 w-full text-sm" onClick={() => act({ type: 'RELEASE_YOUTH', playerIds: list.map((p) => p.id) })}>
          לשחרר את השאר ({list.length})
        </Button>
      </Card>
    </section>
  )
}

function Overview({ career, layer }) {
  const coach = staffOf(career).youth
  const table = youthTable(career, layer)
  const started = table[0].played > 0
  return (
    <>
      <SectionTitle>{started ? `ליגת הנוער ${LAYER_NAMES[layer]}: מקום ${youthPosition(career, layer)}` : `ליגת הנוער ${LAYER_NAMES[layer]}`}</SectionTitle>
      <Card className="px-2 py-1">
        <StandingsTable rows={table} clubs={career.clubs} userClubId={career.clubId} compact />
      </Card>
      <p className="mt-2 text-sm text-mist">
        {coach ? `מאמן הנוער: ${coach.name}, רמה ${coach.level}.` : 'אין מאמן נוער: ההתקדמות איטית והדור הבא יהיה חלש יותר.'} בכל שכבה יש 15-22 שחקנים. מקום שמתפנה מתמלא לבד.
      </p>
    </>
  )
}
