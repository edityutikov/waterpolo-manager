import { dayOfStage } from '../../world/calendar.js'
import { roundName } from '../../world/cups.js'
import { formatDay } from '../format.js'
import { Card } from './bits.jsx'
import FixtureList from './FixtureList.jsx'

// שלבי נוקאאוט אחד מתחת לשני, מהגמר ואחורה
export default function CupBracket({ career, comp, leagueId = null, stages }) {
  return (
    <div className="space-y-4">
      {[...stages].reverse().map((stage) => {
        const fixtures = career.fixtures.filter((f) => f.comp === comp && f.round === stage && f.leagueId === leagueId)
        return (
          <section key={stage}>
            <h2 className="mb-2 flex items-baseline justify-between font-bold">
              {roundName(comp, stage)}
              <span className="num text-sm font-normal text-mist">{formatDay(career.year, dayOfStage(comp, stage))}</span>
            </h2>
            <Card flush>
              {fixtures.length ? (
                <FixtureList fixtures={fixtures} clubs={career.clubs} userClubId={career.clubId} />
              ) : (
                <p className="px-4 py-3 text-mist">הזיווגים ייקבעו אחרי השלב הקודם</p>
              )}
            </Card>
          </section>
        )
      })}
    </div>
  )
}
