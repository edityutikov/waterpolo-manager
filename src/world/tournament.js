import { APPEARANCE, DAY_COST, PREMIUM, PREMIUM_GAP, REFUSE_GAP, formatOf } from '../data/prep.js'
import { winnerOf } from './cups.js'
import { weeklySponsor } from './finance.js'
import { createRng, hashSeed } from './rng.js'
import { computeStandings } from './standings.js'
import { isIdle } from './weekView.js'

// טורניר ידידות בסוף שבוע אחד: ההזמנות, הכסף, סדר המשחקים והדירוג. המהלך עצמו ב-prep.js.

const round100 = (v) => Math.round(v / 100) * 100
const LOCAL = 4
const FOREIGN = 4

// כמה תבקש קבוצה כדי לבוא. null = היא יוקרתית מדי בשבילנו.
export function appearanceFee(career, clubId) {
  const [me, club] = [career.clubs[career.clubId], career.clubs[clubId]]
  const gap = club.prestige - me.prestige
  return gap > REFUSE_GAP ? null : round100(weeklySponsor(club) * APPEARANCE * (gap > PREMIUM_GAP ? PREMIUM : 1))
}

// 8 מועמדות לאותו שבוע: 4 מהמדינה ו-4 מאירופה, ואחת מהן היא מהבכירות ביבשת
export function candidates(career, week) {
  const me = career.clubs[career.clubId]
  const rng = createRng(hashSeed(career.seed, career.year, 'tournament', week))
  const free = Object.values(career.clubs).filter((c) => c.id !== me.id && isIdle(career, c.id, week))
  const draw = (list, n) => Array.from({ length: Math.min(n, list.length) }, () => list.splice(rng.int(0, list.length - 1), 1)[0])
  const abroad = free.filter((c) => c.leagueId !== me.leagueId).sort((a, b) => b.prestige - a.prestige || a.id.localeCompare(b.id))
  const star = abroad.splice(rng.int(0, Math.min(5, abroad.length - 1)), 1)
  // השאר מתוך מי שבכלל תסכים לבוא
  const willing = abroad.filter((c) => appearanceFee(career, c.id) !== null)
  return [...draw(free.filter((c) => c.leagueId === me.leagueId), LOCAL), ...star, ...draw(willing, FOREIGN - star.length)].map((c) => ({ id: c.id, fee: appearanceFee(career, c.id) }))
}

const TICKET = 10
// תחזית: ארגון ומענקים מול כרטיסים. הקהל בא לפי גודל המועדון שלי והיוקרה של האורחות.
export function forecast(career, format, clubs) {
  const me = career.clubs[career.clubId]
  const { days } = formatOf(format)
  const fees = clubs.reduce((s, id) => s + (appearanceFee(career, id) ?? 0), 0)
  const organizing = round100(weeklySponsor(me) * DAY_COST * days)
  const draw = clubs.reduce((s, id) => s + career.clubs[id].prestige, 0) / Math.max(1, clubs.length)
  const crowd = Math.round((200 + me.prestige * me.prestige * 0.25) * Math.min(1, 0.3 + draw / 200))
  const income = clubs.length ? round100(crowd * TICKET * days) : 0
  return { fees, organizing, cost: fees + organizing, crowd, income, net: income - fees - organizing }
}
// ההכנסה בפועל: עד 10% לכל צד מהתחזית
export const actualIncome = (career, event) => round100(event.tournament.income * createRng(hashSeed(career.seed, career.year, 'gate', event.id)).range(0.9, 1.1))

// ---------- סדר המשחקים ----------

const game = (id, round, i, home, away, extra) => ({ id: `${id}-${round}-${i}`, round, home, away, knockout: false, result: null, ...extra })
// הקבוצה שלי תמיד "בית", כי היא מארחת
const host = (me, a, b) => (b === me ? [b, a] : [a, b])

export function schedule(id, format, me, clubs) {
  if (format === 'final4') return [game(id, 0, 0, me, clubs[0], { knockout: true, name: 'חצי גמר' }), game(id, 0, 1, clubs[1], clubs[2], { knockout: true, name: 'חצי גמר' })]
  // שיטת המעגל. במספר אי זוגי null הוא מנוחה.
  const ids = clubs.length % 2 ? [me, ...clubs] : [me, ...clubs, null]
  const n = ids.length
  const games = []
  for (let round = 0; round < n - 1; round++) {
    for (let i = 0; i < n / 2; i++) {
      const [a, b] = [i === 0 ? ids[n - 1] : ids[(round + i) % (n - 1)], ids[(round + n - 1 - i) % (n - 1)]]
      if (a && b) games.push(game(id, round, i, ...host(me, a, b)))
    }
  }
  return games
}

// אחרי חצי הגמר: משחק על מקום 3 וגמר
export function finals(event, me) {
  const semis = event.games.filter((g) => g.round === 0)
  const winners = semis.map(winnerOf)
  const losers = semis.map((g) => (winnerOf(g) === g.home ? g.away : g.home))
  return [game(event.id, 1, 0, ...host(me, ...losers), { knockout: true, name: 'מקום 3' }), game(event.id, 1, 1, ...host(me, ...winners), { knockout: true, name: 'גמר' })]
}

export const tournamentTable = (event, me) => computeStandings([me, ...event.tournament.clubs], event.games)

// הדירוג הסופי, מהראשונה לאחרונה
export function ranking(event, me) {
  if (event.tournament.format !== 'final4') return tournamentTable(event, me).map((r) => r.clubId)
  const [third, final] = event.games.filter((g) => g.round === 1)
  return [final, third].flatMap((g) => (winnerOf(g) === g.home ? [g.home, g.away] : [g.away, g.home]))
}
