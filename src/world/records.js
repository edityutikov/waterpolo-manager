import { topScorers } from './standings.js'
import { winnerOf } from './cups.js'
import { sinceArrival } from './manager.js'
import { leagueClubIds } from './squads.js'

// ארון התארים נקרא מ-history, והשיאים נבנים משלושה מקורות בלי כפילות:
// career.legends = { [playerId]: { name, apps, goals, saves, base } }: כל מי ששיחק אצלי במשחק רשמי, גם אחרי שעזב.
//   מתעדכן אחרי כל משחק וכולל כבר את העונה הנוכחית, ולכן לא מוסיפים אליו את player.season. base = השערים שלו לפני העונה הזאת.
// career.records = { win, leagueWin, goals, streak }: רק עונות שהסתיימו. מתעדכן פעם אחת, במעבר עונה.
// העונה הנוכחית נקראת תמיד מהמשחקים עצמם, ורק מאז שהגעתי למועדון.
// career.archive = { [clubId]: { records, legends } }: מועדונים שעזבתי. מי שחוזר אליהם ממשיך משם.

export const emptyRecords = () => ({ win: null, leagueWin: null, goals: null, streak: { best: 0, year: null, run: 0 } })

// משנה את legends במקום. נקרא רק ממשחק רשמי ששוחק.
export function addLegend(legends, p, { goals, saves }) {
  const old = legends[p.id] ?? { apps: 0, goals: 0, saves: 0, base: 0 }
  legends[p.id] = { name: p.name, apps: old.apps + 1, goals: old.goals + goals, saves: old.saves + saves, base: old.base }
}

const best = (list, key) => list.reduce((top, x) => (!top || key(x) > key(top) ? x : top), null)

// הפרש גדול יותר, ואז יותר שערים. בשוויון נשאר הראשון.
const winSize = (w) => (w.gf - w.ga) * 1000 + w.gf
const biggest = (wins) => best(wins.filter(Boolean), winSize)

const played = (career) => career.fixtures.filter((f) => f.result).sort((a, b) => a.date.localeCompare(b.date))
const isDraw = ({ result }) => result.home === result.away

// ניצחון בזמן המשחק. הכרעה בפנדלים היא לא ניצחון גדול.
function winOf(f, year) {
  if (isDraw(f)) return null
  const winner = winnerOf(f)
  const { home, away } = f.result
  return { year, comp: f.comp, winner, loser: winner === f.home ? f.away : f.home, gf: Math.max(home, away), ga: Math.min(home, away) }
}

// ניצחון בפנדלים ממשיך את הרצף, ותיקו עוצר אותו
function streakOf(games, clubId, { best: top, year, run }, now) {
  const next = { best: top, year, run }
  for (const f of games) {
    next.run = (!isDraw(f) || f.result.shootout) && winnerOf(f) === clubId ? next.run + 1 : 0
    if (next.run > next.best) Object.assign(next, { best: next.run, year: now })
  }
  return next
}

const seasonGoals = (career) =>
  Object.values(career.legends).filter((x) => x.goals > x.base).map((x) => ({ name: x.name, goals: x.goals - x.base, year: career.year }))

// השיאים עד עכשיו, כולל העונה הנוכחית. קריאה חוזרת נותנת אותה תוצאה.
export function recordsOf(career) {
  const { records, clubId, year } = career
  const { leagueId } = career.clubs[clubId]
  const games = played(career)
  const mine = games.filter((f) => (f.home === clubId || f.away === clubId) && sinceArrival(career, f))
  const league = games.filter((f) => f.leagueId === leagueId && (f.comp === 'league' || f.comp === 'playoff'))
  return {
    win: biggest([records.win, ...mine.map((f) => winOf(f, year)).filter((w) => w?.winner === clubId)]),
    leagueWin: biggest([records.leagueWin, ...league.map((f) => winOf(f, year))]),
    goals: best([records.goals, ...seasonGoals(career)].filter(Boolean), (x) => x.goals),
    streak: streakOf(mine, clubId, records.streak, year),
  }
}

// במעבר עונה: מה שהיה "העונה" הופך לעבר, והשערים של העונה הבאה נספרים מאפס
export const closeRecords = (career) => ({
  records: career.clubId === null ? career.records : recordsOf(career),
  legends: Object.fromEntries(Object.entries(career.legends).map(([id, x]) => [id, { ...x, base: x.goals }])),
})

// ---------- מה שמוצג במסך השיאים ----------

// המועדונים שיש להם שיאים: הנוכחי, ואחריו אלה שעזבתי
export const recordClubs = (career) => [...(career.clubId === null ? [] : [career.clubId]), ...Object.keys(career.archive)]

const recordsAt = (career, clubId) => (clubId === career.clubId ? recordsOf(career) : career.archive[clubId].records)

export function clubRecords(career, clubId = career.clubId) {
  const legends = Object.values(clubId === career.clubId ? career.legends : career.archive[clubId].legends)
  const top = (key) => best(legends.filter((x) => x[key] > 0), (x) => x[key])
  return { ...recordsAt(career, clubId), scorer: top('goals'), apps: top('apps') }
}

// רק עונות שאימנתי בליגה של המועדון הזה
export function leagueRecords(career, clubId = career.clubId) {
  const { leagueId } = career.clubs[clubId]
  const history = career.history.filter((h) => h.champions && career.clubs[h.clubId].leagueId === leagueId)
  const count = {}
  for (const h of history) count[h.champions.league] = (count[h.champions.league] ?? 0) + 1
  const most = Math.max(0, ...Object.values(count))
  const [now] = clubId === career.clubId ? topScorers(career.players, leagueClubIds(career, leagueId), 1) : []
  const scorers = history.filter((h) => h.scorer).map((h) => ({ ...h.scorer, year: h.year }))
  if (now) scorers.push({ name: now.name, clubId: now.clubId, goals: now.season.goals, year: career.year })
  return {
    champions: most ? { count: most, clubIds: Object.keys(count).filter((id) => count[id] === most) } : null,
    goals: best(scorers, (x) => x.goals),
    leagueWin: recordsAt(career, clubId).leagueWin,
  }
}

// ---------- המרה מגרסה 9 ----------

// מה שידוע מהעבר: מלכי שערים מהמועדון שלי, והסטטיסטיקה של העונה הנוכחית אצל מי שנמצא אצלי
export function openingRecords(career) {
  const legends = {}
  const add = (p, season) => {
    if (season?.apps > 0) legends[p.id] = { name: p.name, apps: season.apps, goals: season.goals, saves: season.saves, base: 0 }
  }
  for (const p of Object.values(career.players)) if (p.clubId === career.clubId) add(p, p.season)
  for (const p of [...career.youth.u18, ...career.youth.u16]) add(p, p.elsewhere?.season)
  const past = career.history.filter((h) => h.scorer?.clubId === career.clubId && h.year < career.year)
  const goals = best(past.map((h) => ({ name: h.scorer.name, goals: h.scorer.goals, year: h.year })), (x) => x.goals)
  return { legends, records: { ...emptyRecords(), goals } }
}
