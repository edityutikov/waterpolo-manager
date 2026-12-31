import { ArrowRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { POSITION_LABELS } from '../../data/labels.js'
import { LEAGUE_BY_ID } from '../../data/leagues.js'
import { bodyOf } from '../../data/physique.js'
import { useGame } from '../../state/useGame.js'
import { COMP_NAMES } from '../../world/cups.js'
import { loanAvailable } from '../../world/loans.js'
import { clubReport } from '../../world/scouting.js'
import { offerBlock } from '../../world/transfers.js'
import { Button, Card, Column, Columns, FormDots, Page, SectionTitle, Condition, ConditionKey } from '../components/bits.jsx'
import ClubBadge from '../components/ClubBadge.jsx'
import Flag from '../components/Flag.jsx'
import PlayerAvatar from '../components/PlayerAvatar.jsx'
import PlayerCard from '../components/PlayerCard.jsx'
import { HandText, InjuryTag } from '../components/playerTags.jsx'
import { ForeignTag, LoanTag, Tag } from '../components/transferBits.jsx'

const VENUES = { home: 'בית', away: 'חוץ', neutral: 'ניטרלי' }

// דוח מועדון: כושר ותובנות בצד אחד, הרכב משוער וסגל בצד השני. onOffer פותח את השוק על שחקן.
export default function ClubReport({ clubId, onBack, onOffer }) {
  const { career } = useGame()
  const report = useMemo(() => clubReport(career, clubId), [career, clubId])
  const [openId, setOpenId] = useState(null)
  const { club, isMine } = report
  const row = (player, slot) => (
    <ScoutRow
      key={player.id}
      player={player}
      club={club}
      slot={slot}
      isKey={report.keyIds.includes(player.id)}
      isScorer={report.scorerId === player.id}
      selected={openId === player.id}
      onClick={() => setOpenId(openId === player.id ? null : player.id)}
    />
  )

  return (
    <Page title={isMine ? 'הקבוצה שלך' : 'דוח יריבה'} onBack={onBack}>
      <Columns className="grid-cols-[1fr_1.15fr]">
        <Column key={openId}>
          {openId ? (
            <>
              <Button className="mb-2 w-full text-sm" onClick={() => setOpenId(null)}>
                <ArrowRight size={18} aria-hidden="true" />
                חזרה לדוח של {club.short}
              </Button>
              <PlayerCard player={career.players[openId]} club={club}>
                {!isMine && <OfferLink career={career} player={career.players[openId]} onOffer={onOffer} />}
              </PlayerCard>
            </>
          ) : (
            <Overview career={career} report={report} />
          )}
        </Column>
        <Column>
          <SectionTitle action={<ConditionKey />}>{isMine ? 'ההרכב הפותח' : 'הרכב משוער'}</SectionTitle>
          <Card flush>
            <ul>{report.starters.map(({ slot, player }) => row(player, slot))}</ul>
          </Card>
          <SectionTitle>שאר הסגל ({report.others.length})</SectionTitle>
          <Card flush>
            <ul>{report.others.map((player) => row(player))}</ul>
          </Card>
        </Column>
      </Columns>
    </Page>
  )
}

function OfferLink({ career, player, onOffer }) {
  const blocked = offerBlock(career, player)
  const loanOnly = blocked && loanAvailable(career, player)
  if (blocked && !loanOnly) return <p className="mt-2 rounded-xl bg-raised px-3 py-1.5 text-sm text-mist">{blocked}.</p>
  return (
    <Button variant="primary" className="mt-2 w-full" onClick={() => onOffer(player.id)}>
      {loanOnly ? 'הצעת השאלה' : 'הגשת הצעה'}
    </Button>
  )
}

function Overview({ career, report }) {
  const { club, isMine, position, record, form, meetings, insights } = report
  const perGame = (goals) => (goals / record.played).toFixed(1)
  return (
    <>
      <Card>
        <div className="flex items-center gap-3">
          <ClubBadge club={club} size={52} />
          <div className="min-w-0">
            <h2 className="truncate text-lg leading-tight font-black">{club.name}</h2>
            <p className="flex items-center gap-1.5 text-sm text-mist">
              <Flag nation={club.leagueId} />
              <span className="truncate">
                {LEAGUE_BY_ID[club.leagueId].country}, <bdi>{LEAGUE_BY_ID[club.leagueId].name}</bdi>
              </span>
            </p>
          </div>
        </div>
        {position ? (
          <dl className="mt-2.5 grid grid-cols-4 gap-1 border-t border-line pt-2 text-center">
            {[
              ['מקום בליגה', position],
              ['נ / ת / ה', `\u2067${record.won} / ${record.drawn} / ${record.lost}\u2069`],
              ['שערי זכות', perGame(record.gf)],
              ['שערי חובה', perGame(record.ga)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-mist">{label}</dt>
                <dd className="num font-bold whitespace-nowrap">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-2.5 border-t border-line pt-2 text-sm text-mist">עוד לא שיחקה בליגה העונה.</p>
        )}
        {position && <p className="mt-1 text-center text-xs text-mist">שערים: ממוצע למשחק בליגה</p>}
      </Card>

      {!isMine && insights.length === 0 && (
        <>
          <SectionTitle>תובנות המאמן</SectionTitle>
          <p className="rounded-2xl border border-dashed border-line p-3 text-sm text-mist">אין אנליסט בצוות, ולכן הדוח בסיסי. אפשר לגייס אחד ב"קבוצה", בלשונית "צוות".</p>
        </>
      )}
      {insights.length > 0 && (
        <>
          <SectionTitle>תובנות המאמן</SectionTitle>
          <Card>
            <ul className="space-y-1.5 text-sm">
              {insights.map(({ id, text }) => (
                <li key={id} className="num border-s-2 border-buoy ps-2">
                  {text}
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      <SectionTitle>5 משחקים אחרונים</SectionTitle>
      {form.length ? <Results career={career} list={form} /> : <p className="text-sm text-mist">עוד לא שוחקו משחקים העונה.</p>}

      {!isMine && (
        <>
          <SectionTitle>ראש בראש העונה</SectionTitle>
          {meetings.length ? <Results career={career} list={meetings} mine /> : <p className="text-sm text-mist">עוד לא נפגשתם העונה.</p>}
        </>
      )}
    </>
  )
}

// mine: מפגשים שלי מול הקבוצה שבדוח, ולכן שם היריבה מיותר
function Results({ career, list, mine = false }) {
  return (
    <Card flush>
      <ul>
        {list.map((r) => (
          <li key={r.id} className="flex min-h-9 items-center gap-2 border-t border-line px-2.5 py-1 text-sm first:border-t-0">
            <FormDots form={[r.outcome]} />
            {!mine && <ClubBadge club={career.clubs[r.rivalId]} size={20} />}
            <span className="min-w-0 flex-1 truncate">{mine ? COMP_NAMES[r.comp] : career.clubs[r.rivalId].short}</span>
            <span className="shrink-0 text-xs text-mist">
              {!mine && `${COMP_NAMES[r.comp]}, `}
              {VENUES[r.venue]}
            </span>
            <span className="num w-16 shrink-0 text-end font-bold whitespace-nowrap">
              {r.shootout && <span className="text-xs font-normal text-mist">פנ׳ </span>}
              {`\u2067${r.goalsFor}:${r.goalsAgainst}\u2069`}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function ScoutRow({ player: p, club, slot, isKey, isScorer, selected, onClick }) {
  const body = bodyOf(p)
  return (
    <li className="border-t border-line first:border-t-0">
      <button type="button" aria-pressed={selected} onClick={onClick} className={`flex min-h-13 w-full items-center gap-2 px-2 py-1 text-start active:bg-raised ${selected ? 'bg-raised' : ''}`}>
        <PlayerAvatar player={p} selected={selected} size={48} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <Flag nation={p.nationality} />
            <span className="truncate leading-tight font-bold">{p.name}</span>
            <ForeignTag player={p} club={club} />
            {isKey && <Tag tone="bg-buoy text-deep">מפתח</Tag>}
            {isScorer && <Tag tone="bg-kelp text-deep">מלך שערים</Tag>}
            <LoanTag player={p} />
            <InjuryTag player={p} />
          </span>
          <span className="num block truncate text-xs text-mist">
            {POSITION_LABELS[slot ?? p.position]}, גיל {p.age}, <HandText hand={p.hand} />
          </span>
          <span className="num flex items-center gap-x-2.5 text-xs whitespace-nowrap text-mist">
            <bdi dir="ltr" title="גובה (ס״מ) / משקל (ק״ג)">
              {body.height}/{body.weight}
            </bdi>
            <span>{p.position === 'GK' ? `הצלות ${p.season.saves}` : `שערים ${p.season.goals}`}</span>
            <span>הרחקות {p.season.exclusions}</span>
          </span>
        </span>
        <Condition player={p} className="w-17 shrink-0 gap-y-1" />
        <span className="num w-7 shrink-0 text-center text-lg leading-tight font-black">{p.overall}</span>
      </button>
    </li>
  )
}
