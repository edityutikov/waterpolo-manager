// מאמן שמנצל כל שבוע פנוי: מחנה עלית, טורניר ומשחקי אימון לאורך ארבע עונות. ההכנה עוזרת, אבל לא שוברת את המשחק.
import test from 'node:test'
import assert from 'node:assert/strict'
import { isSeasonOver, weekOf } from '../src/world/calendar.js'
import { bookCamp, bookFriendly, bookTournament, breakBlock, friendlyRivals, nextGame, playPrepGame, startPrep, weekBlock } from '../src/world/prep.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { prepNow } from '../src/world/squads.js'
import { candidates } from '../src/world/tournament.js'
import { graduates, releaseGraduates } from '../src/world/youth.js'
import { make, mine, playDay, valid } from './helpers.js'

const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length
const fit = (c, key) => mean(mine(c).map((p) => p[key]))

function prepare(c) {
  const week = weekOf(c)
  if (weekBlock(c, week)) return c
  const clubs = candidates(c, week).filter((x) => x.fee !== null).slice(0, 3).map((x) => x.id)
  const rivals = friendlyRivals(c, week)
  const options = [
    () => (breakBlock(c, week, 'camp') ? c : bookCamp(c, week, 'elite', 'fitness')),
    () => (breakBlock(c, week, 'tournament') ? c : bookTournament(c, week, 'group4', clubs)),
    () => bookFriendly(c, week, (rivals.find((r) => r.kind === 'euro') ?? rivals[0]).id),
    () => bookFriendly(c, week, 'u18'),
  ]
  let next = c
  for (const book of options) if (next === c) next = book()
  if (next === c) return c
  next = startPrep(next)
  while (!prepNow(next).done) next = playPrepGame(next, nextGame(next).id)
  return next
}

for (const [clubId, seed] of [['isr-1', 2], ['hun-7', 3]]) {
  test(`ארבע עונות עם כל אירועי ההכנה (${clubId}): כושר, התקדמות, פציעות וכסף בטווח`, () => {
    let c = make({ clubId, seed })
    for (let year = 0; year < 4; year++) {
      const start = c
      let [hurt, events, opening] = [0, 0, null]
      while (!isSeasonOver(c)) {
        const before = c
        c = prepare(c)
        if (c !== before) events++
        c = playDay(c)
        if (weekOf(c) === 3) opening ??= c
        hurt += mine(c).filter((p) => p.injury && before.players[p.id] && !before.players[p.id].injury).length
      }
      const end = valid(c)
      const kids = graduates(end).map((p) => p.id)
      c = startNextSeason(kids.length ? releaseGraduates(end, kids) : end)
      const gains = mine(start).filter((p) => p.age <= 25 && c.players[p.id]).map((p) => c.players[p.id].overall - p.overall)
      const text = `${clubId} ${year + 1}`
      assert.ok(events >= 10, `${text}: ${events} אירועים`)
      assert.ok(fit(opening, 'sharpness') > 70 && fit(opening, 'sharpness') < 92, `${text}: כושר ${fit(opening, 'sharpness')}`)
      assert.ok(fit(opening, 'stamina') > 85, `${text}: רעננות ${fit(opening, 'stamina')}`)
      assert.ok(hurt <= 12, `${text}: ${hurt} פציעות`)
      if (gains.length > 2) assert.ok(mean(gains) < 5, `${text}: התקדמות ${mean(gains)}`)
      assert.ok(end.clubs[clubId].budget > 0 && end.clubs[clubId].budget < 1.5 * start.clubs[clubId].budget + 300_000, `${text}: קופה ${end.clubs[clubId].budget}`)
    }
  })
}
