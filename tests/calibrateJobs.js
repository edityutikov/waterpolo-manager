// כלי כיול ידני לשוק המאמנים. דוגמאות:
// node tests/calibrateJobs.js market 1 3        משרות פתוחות בכל עונה, זרעים 1-3, מאמן פנוי לאורך 2 עונות
// node tests/calibrateJobs.js fired 1 6         כמה שבועות עד אפשרות אמיתית אחרי פיטורים, במוניטין נמוך ובינוני
// node tests/calibrateJobs.js poach hun-6 good 1 2   פניות בעונה למאמן בסגנון הזה, 4 עונות
import { pathToFileURL } from 'node:url'
import { gameReducer } from '../src/state/gameReducer.js'
import { isSeasonOver, weekOf } from '../src/world/calendar.js'
import { vacancyList } from '../src/world/jobs.js'
import { isJobless } from '../src/world/manager.js'
import { boardSeasons, step } from './calibrateBoard.js'
import { make } from './helpers.js'

const run = (career, action) => gameReducer({ slot: 1, career }, action).career
const nextSeason = (c) => run(c, { type: 'NEXT_SEASON', year: c.year })
const resign = (c) => run(c, { type: 'RESIGN' })

// משרות חדשות: כאלה שלא היו פתוחות במועד הקודם
const opened = (c, before) => c.jobs.vacancies.filter((v) => !before.jobs.vacancies.some((o) => o.clubId === v.clubId && o.since === v.since))

// כמה משרות נפתחות במהלך עונה ובסופה. בלי ההצעות של רשת הביטחון, שפותחות משרה משלהן.
export function marketSeasons(seed, seasons = 2) {
  let c = resign(make({ mode: 'manager', seed }))
  const rows = []
  for (let i = 0; i < seasons; i++) {
    const row = { during: 0, end: 0, most: 0 }
    while (!isSeasonOver(c)) {
      const before = c
      c = step(c)
      const count = opened(c, before).filter((v) => !c.jobs.offers.some((o) => o.clubId === v.clubId && o.since === v.since)).length
      row[isSeasonOver(c) ? 'end' : 'during'] += count
      row.most = Math.max(row.most, c.jobs.vacancies.length)
    }
    rows.push(row)
    c = nextSeason(c)
  }
  return rows
}

// אפשרות אמיתית: הצעה אישית, או משרה בסיכוי גבוה שעוד לא ענו לי עליה
const chance = (c) => vacancyList(c).some((v) => v.offer || (!v.vacancy.answer && v.chance.level === 'high'))

// שבועות מהפיטורים עד אפשרות אמיתית, ומשם שוב אחרי שכל ההצעות נדחו
export function weeksToOffer(career, reputation) {
  let c = resign(career)
  c = { ...c, manager: { ...c.manager, reputation } }
  const waits = []
  for (let round = 0; round < 3; round++) {
    let weeks = 0
    while (!chance(c) && weeks < 20) {
      c = isSeasonOver(c) ? nextSeason(c) : step(c)
      weeks++
    }
    waits.push(weeks)
    // דוחה את הכול: הצעות נסגרות, ומשרות טובות מסומנות כנדחו
    for (const o of c.jobs.offers) c = run(c, { type: 'JOB_DROP', clubId: o.clubId })
    c = { ...c, jobs: { ...c.jobs, talk: null, vacancies: c.jobs.vacancies.map((v) => ({ ...v, answer: v.answer ?? { ok: false, text: 'x' } })) } }
  }
  return waits
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [kind, ...args] = process.argv.slice(2)
  const [from, to] = args.slice(-2).map(Number)
  for (let seed = from; seed <= to; seed++) {
    if (kind === 'market') {
      for (const r of marketSeasons(seed)) console.log(`#${seed} משרות במהלך העונה ${r.during}, בסופה ${r.end}, הכי הרבה יחד ${r.most}`)
    } else if (kind === 'fired') {
      let c = make({ mode: 'manager', seed })
      for (const week of [8, 16, 30]) {
        while (weekOf(c) < week && !isJobless(c)) c = step(c)
        for (const reputation of [1, 20, 45]) console.log(`#${seed} שבוע ${week} מוניטין ${reputation}: ${weeksToOffer(c, reputation).join(', ')} שבועות`)
      }
    } else {
      const [clubId, style] = args
      boardSeasons(clubId, { seed, style, seasons: 4 }).rows.forEach(({ start, end }, i) => {
        const first = start.calendar[0].date
        const calls = end.jobs.calls.filter((x) => x.kind === 'poach' && x.date >= first)
        console.log(`${clubId} ${style} #${seed} עונה ${i + 1}: פניות ${calls.length}, אמון ${end.board?.trust ?? '-'}, מוניטין ${end.manager.reputation}${isJobless(end) ? ', פוטר' : ''}`)
      })
    }
  }
}
