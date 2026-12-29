// חוזים: יתרה ושווי, מו"מ, קדם-חוזה (בוסמן), פניות של קבוצות אחרות והתרת חוזה
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gameReducer } from '../src/state/gameReducer.js'
import { SEASON_WEEKS, WEEK_SHARE, addDays, weeksLeft } from '../src/world/calendar.js'
import { MAX_ROUNDS, REPLY_WEEKS, askingTerms, contractWeek, expiring, findPlayer, playShare, releaseBlock, signingBonus, talkBlock, termsBlock } from '../src/world/contracts.js'
import { committedWages, nextWages, payroll } from '../src/world/finance.js'
import { releaseCost } from '../src/world/freeAgents.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { futureSquadOf, nextSquad, squadOf } from '../src/world/squads.js'
import { askingPrice, isInterested, marketValue, searchPlayers } from '../src/world/transfers.js'
import { at, make, mine, playDay, playSeason, playUntil, rich, valid } from './helpers.js'

const act = (career, action) => gameReducer({ slot: 1, career }, action).career
const patch = (c, id, fields) => ({ ...c, players: { ...c.players, [id]: { ...c.players[id], ...fields } } })
const offer = (c, id, salary, years) => act(c, { type: 'OFFER_CONTRACT', playerId: id, salary, years })
// מקבל את הדרישה של השחקן כמו שהיא
const agree = (c, id, years) => {
  const terms = askingTerms(c, findPlayer(c, id))
  const n = years ?? terms.years
  return offer(c, id, terms.salaryFor(n), n)
}
const decideYouth = (end) => ({ ...end, youth: { ...end.youth, u18: end.youth.u18.filter((p) => p.age < 18) } })
const field = (c) => mine(c).filter((p) => p.position !== 'GK').sort((a, b) => a.overall - b.overall)
const WINTER = at(make(), 'winter')
const BEFORE = at(make(), 'league', 8)
// קריירה עשירה באמצע העונה, בלי לשחק אותה מחדש בכל בדיקה
const winter = (() => {
  const c = playUntil(rich(), WINTER)
  return () => c
})()

test('עולם חדש: לכל שחקן 1-4 עונות, כ-20%-25% בעונתם האחרונה, וצעירים חתומים ליותר', () => {
  for (const seed of [1, 42, 99]) {
    const all = Object.values(make({ seed }).players)
    const last = (list) => list.filter((p) => p.contract === 1).length / list.length
    assert.ok(all.every((p) => p.contract >= 1 && p.contract <= (p.age >= 31 ? 2 : 4)))
    assert.ok(last(all) > 0.19 && last(all) < 0.27, `${seed}: ${last(all)}`)
    const mean = (list) => list.reduce((s, p) => s + p.contract, 0) / list.length
    assert.ok(mean(all.filter((p) => p.age <= 23)) > mean(all.filter((p) => p.age > 23 && p.age <= 30)))
  }
})

test('שווי: 3-4 עונות מייקרות ב-15% ו-25%, ובעונה האחרונה הנחה של 30% ומהחורף 45%', () => {
  const c = make()
  const p = { ...searchPlayers(c, {})[0], value: 100000 }
  const worth = (contract, date) => marketValue({ ...c, date }, { ...p, contract })
  assert.deepEqual([1, 2, 3, 4].map((n) => worth(n, c.date)), [70000, 100000, 115000, 125000])
  assert.deepEqual([worth(1, BEFORE), worth(1, WINTER), worth(4, WINTER)], [70000, 55000, 125000])
  const long = askingPrice(patch(c, p.id, { value: 100000, contract: 4 }), { ...p, contract: 4 })
  const short = askingPrice(patch(c, p.id, { value: 100000, contract: 1 }), { ...p, contract: 1 })
  assert.ok(Math.abs(short / long - 70 / 125) < 0.02)
})

test('מעבר עונה: היתרה יורדת ב-1 והשכר ננעל, מי שלא חידש עוזב, ומי שגדל בנוער נשאר בלי שכר', () => {
  let c = make({ seed: 5 })
  const [weak, ...rest] = field(c).filter((p) => p.age < 30)
  const keep = rest.at(-1)
  const kid = c.youth.u18.find((p) => p.age === 16 || p.age === 17)
  for (const p of mine(c)) c = patch(c, p.id, { contract: 3 })
  c = patch(patch(c, weak.id, { contract: 1 }), keep.id, { contract: 3, salary: 1230 })
  c = act(c, { type: 'PROMOTE_YOUTH', playerId: kid.id })
  const end = { ...playSeason(c) }
  end.market = { ...end.market, pending: [], approaches: [] }
  const next = startNextSeason(decideYouth(end))
  assert.deepEqual([next.players[keep.id].contract, next.players[keep.id].salary], [2, 1230])
  assert.notEqual(next.players[weak.id]?.clubId, next.clubId)
  assert.ok(next.inbox.some((m) => m.text.includes('לא חודש') && m.text.includes(weak.name)))
  assert.deepEqual([next.players[kid.id].contract, next.players[kid.id].salary], [0, 0])
  assert.ok(Object.values(next.players).every((p) => p.contract > 0 === p.salary > 0))
  valid(next)
})

test('חידוש: רק בשתי העונות האחרונות, האורך חייב להאריך, והשכר החדש נכנס מיד', () => {
  const c = rich()
  const p = field(c)[3]
  assert.match(talkBlock(patch(c, p.id, { contract: 3 }), { ...p, contract: 3 }), /עוד 3 עונות/)
  for (const contract of [1, 2]) {
    const x = patch(c, p.id, { contract })
    const now = x.players[p.id]
    assert.equal(talkBlock(x, now), null)
    assert.equal(offer(x, p.id, 5000, contract), x) // לא מאריך
    assert.equal(offer(x, p.id, 5000, 5), x)
    const next = agree(x, p.id, 4)
    assert.equal(next.players[p.id].contract, 4)
    assert.equal(payroll(next), payroll(x) - now.salary + next.players[p.id].salary)
    assert.ok(next.players[p.id].morale >= now.morale && next.inbox[0].text.includes('חידש חוזה'))
    valid(next)
  }
})

test('מיקוח: הצעה נמוכה מורידה את הדרישה עד גבול, הצעה מעליבה לא, ואחרי 3 סיבובים נסגר', () => {
  const base = rich()
  const p = field(base)[3]
  const c = patch(base, p.id, { contract: 1 })
  const { years, salaryFor } = askingTerms(c, c.players[p.id])
  const ask = salaryFor(years)
  // קצת מתחת לגבול: הוא יורד מהדרישה, ומקבל את הדרישה החדשה
  const first = offer(c, p.id, Math.round((ask * 0.78) / 10) * 10, years)
  assert.equal(first.market.contracts[p.id].rounds, 1)
  const lower = askingTerms(first, first.players[p.id]).salaryFor(years)
  assert.ok(lower < ask && lower > ask * 0.78)
  valid(first)
  const done = offer(first, p.id, lower, years)
  assert.ok(done.players[p.id].salary === lower && done.market.contracts[p.id] === undefined)
  // הצעה מעליבה לא מזיזה אותו, ואחרי שלוש הוא קם מהשולחן לכמה שבועות
  let x = c
  for (let i = 0; i < MAX_ROUNDS; i++) x = offer(x, p.id, 10, years)
  assert.ok(askingTerms(x, x.players[p.id]).salaryFor(years) === ask)
  assert.match(talkBlock(x, x.players[p.id]), /נכשל/)
  assert.equal(offer(x, p.id, ask, years), x)
  valid(x)
  const later = { ...x, date: addDays(x.date, 28) }
  assert.equal(talkBlock(later, later.players[p.id]), null)
  assert.equal(agree(later, p.id).market.contracts[p.id], undefined)
  // כל עונה רחוק מהאורך שהוא רוצה מייקרת
  const other = years === 4 ? 3 : 4
  assert.ok(salaryFor(other) > ask)
})

test('הדרישות: כוכב במועדון קטן, שחקן מיובש ומורל נמוך מייקרים, ובמצב קיצוני מסרבים', () => {
  const base = playUntil(rich(), at(make(), 'league', 6))
  const p = field(base)[6]
  const ask = (fields) => {
    const c = patch(base, p.id, { contract: 1, morale: 70, season: { ...p.season, apps: 8 }, ...fields })
    const terms = askingTerms(c, c.players[p.id])
    return terms.salaryFor(terms.years)
  }
  assert.ok(playShare(base, base.players[p.id]) !== null)
  assert.ok(ask({ morale: 40 }) > ask({}) && ask({ season: { ...p.season, apps: 1 } }) > ask({}))
  const level = p.overall
  assert.ok(ask({ overall: level + 9 }) / ask({}) > ((level + 9) / level) ** 4) // מעבר לעלייה הרגילה בשכר
  const block = (fields) => talkBlock(patch(base, p.id, { contract: 1, ...fields }), { ...base.players[p.id], contract: 1, ...fields })
  assert.match(block({ morale: 30, season: { ...p.season, apps: 0 } }), /כמעט לא משחק/)
  assert.match(block({ overall: 85, potential: 85, morale: 60, season: { ...p.season, apps: 8 } }), /קטן עליו/)
  assert.equal(block({ overall: 85, potential: 85, morale: 90, season: { ...p.season, apps: 8 } }), null)
})

test('חוזה ראשון: מגיל 16, השכר מתחיל מיד, הוא נשאר בנוער, והחוזה עובר איתו לבוגרים ולעונה הבאה', () => {
  const c = rich()
  const kid = c.youth.u18.find((p) => p.age === 17 && p.position !== 'GK')
  const child = c.youth.u16.find((p) => p.age < 16)
  assert.match(talkBlock(c, child), /מגיל 16/)
  const next = agree(c, kid.id, 4)
  const signed = findPlayer(next, kid.id)
  assert.ok(signed.contract === 4 && next.youth.u18.includes(signed) && !next.players[kid.id])
  assert.equal(payroll(next), payroll(c) + signed.salary)
  valid(next)
  const senior = act(next, { type: 'PROMOTE_YOUTH', playerId: kid.id }).players[kid.id]
  assert.deepEqual([senior.contract, senior.salary], [4, signed.salary])
  const later = startNextSeason(decideYouth(playSeason(next)))
  assert.deepEqual([findPlayer(later, kid.id).contract, findPlayer(later, kid.id).salary], [3, signed.salary])
})

test('בוסמן: נפתח בפגרת החורף, בלי דמי העברה, לא מתבצע בחלון החורף אלא בפתיחת העונה', () => {
  const c = winter()
  const p = searchPlayers(c, { pool: 'bosman', onlyInterested: true }).find((x) => x.age < 30 && !talkBlock(c, x))
  assert.match(talkBlock({ ...c, date: BEFORE }, p), /מפתיחת פגרת החורף/)
  assert.match(talkBlock(c, { ...p, contract: 2 }), /בעונתו האחרונה/)
  const next = agree(c, p.id)
  const deal = next.market.pending.find((d) => d.playerId === p.id)
  assert.ok(deal.free && deal.fee === 0 && deal.to === c.clubId)
  assert.equal(next.clubs[c.clubId].budget, c.clubs[c.clubId].budget - deal.bonus)
  assert.equal(next.finance.transferBudget, c.finance.transferBudget)
  assert.equal(futureSquadOf(next, c.clubId).length, mine(next).length) // לא נספר בסגל של העונה
  assert.ok(nextSquad(next).some((x) => x.id === p.id && x.salary === deal.salary))
  assert.equal(committedWages(next), committedWages(c))
  assert.equal(nextWages(next), nextWages(c) + deal.salary)
  valid(next)
  const day = playDay(next)
  assert.equal(day.players[p.id].clubId, p.clubId)
  const summer = startNextSeason(decideYouth(playSeason(next)))
  assert.deepEqual([summer.players[p.id].clubId, summer.players[p.id].contract, summer.players[p.id].salary], [c.clubId, deal.years, deal.salary])
  assert.equal(summer.market.pending.length, 0)
  assert.ok(summer.inbox.some((m) => m.text.includes(p.name) && m.text.includes('בלי דמי העברה')))
  valid(summer)
})

test('בוסמן: שחקן שפרש לפני שהגיע, והמענק חוזר לקופה', () => {
  const c = winter()
  const p = searchPlayers(c, { pool: 'bosman' }).find((x) => isInterested(c, x) && !talkBlock(c, x) && signingBonus(c, x, 1000) > 0)
  const next = agree(c, p.id)
  const { bonus } = next.market.pending.find((d) => d.playerId === p.id)
  assert.ok(bonus > 0)
  const end = decideYouth(playSeason(next))
  end.players = { ...end.players, [p.id]: { ...end.players[p.id], age: 41 } }
  const summer = startNextSeason(end)
  const without = startNextSeason({ ...end, market: { ...end.market, pending: end.market.pending.filter((d) => d.playerId !== p.id) } })
  assert.equal(summer.clubs[c.clubId].budget, without.clubs[c.clubId].budget + bonus)
  assert.ok(summer.inbox.some((m) => m.text.includes('בוטלה') && m.text.includes('מענק')))
})

test('קדם-חוזים נבדקים מול הסגל ותקרת השכר של העונה הבאה', () => {
  const c = winter()
  const p = searchPlayers(c, { pool: 'bosman', onlyInterested: true }).find((x) => !talkBlock(c, x))
  const tight = { ...c, finance: { ...c.finance, wageCap: nextWages(c) + 100 } }
  assert.match(termsBlock(tight, p, 110, 2), /העונה הבאה/)
  assert.equal(termsBlock(tight, p, 100, 2), null)
  // סגל של 20 חתומים לעונה הבאה: אין מקום, גם אם העונה יש
  let full = c
  for (const x of mine(full)) full = patch(full, x.id, { contract: 3 })
  for (const x of searchPlayers(full, { position: 'CF' }).filter((y) => y.nationality === 'isr' && y.contract > 1).slice(0, 3)) full = patch(full, x.id, { clubId: full.clubId })
  assert.match(talkBlock(full, p), /הסגל מלא/)
})

test('מענק חתימה: רק לשחקן ברמת הליגה ומעלה שמגיע בלי דמי העברה, 6 עד 10 שבועות', () => {
  const c = winter()
  const rival = searchPlayers(c, { pool: 'bosman' })[0]
  const bonus = (overall) => signingBonus(c, { ...rival, overall }, 1000)
  assert.equal(bonus(45), 0)
  assert.ok(bonus(65) >= 6000 / WEEK_SHARE && bonus(65) < bonus(70) && bonus(99) === Math.round(100 / WEEK_SHARE) * 100)
  assert.equal(signingBonus(c, { ...mine(c)[0], overall: 99 }, 1000), 0) // חידוש
  const poor = { ...c, clubs: { ...c.clubs, [c.clubId]: { ...c.clubs[c.clubId], budget: 3000 } } }
  assert.match(termsBlock(poor, { ...rival, overall: 80 }, 1000, 2), /מענק החתימה/)
})

test('קבוצה אחרת פונה לשחקן שלי: יש שלושה שבועות לחדש, ואחרת הוא חותם ועוזב בקיץ', () => {
  const c = winter()
  const p = expiring(c)[0] ?? field(c).at(-1)
  const club = Object.keys(c.clubs).find((id) => id !== c.clubId)
  const base = patch(c, p.id, { contract: 1 })
  const asked = { ...base, market: { ...base.market, approaches: [{ playerId: p.id, clubId: club, until: addDays(WINTER, REPLY_WEEKS * 7) }] } }
  valid(asked)
  // הפנייה מעלה את הדרישה, וחידוש מבטל אותה
  const [before, now] = [askingTerms(base, base.players[p.id]), askingTerms(asked, asked.players[p.id])]
  assert.ok(now.salaryFor(now.years) > before.salaryFor(before.years))
  const renewed = agree(asked, p.id)
  assert.deepEqual(renewed.market.approaches, [])
  // בלי חידוש: עד המועד הוא מחכה, ואז חותם
  const early = contractWeek({ ...asked, date: addDays(WINTER, 14) })
  assert.ok(!early.market.pending.some((d) => d.playerId === p.id))
  const lost = contractWeek({ ...asked, date: addDays(WINTER, 21) })
  const deal = lost.market.pending.find((d) => d.playerId === p.id)
  assert.ok(deal.free && deal.to === club && deal.from === c.clubId)
  assert.match(talkBlock(lost, lost.players[p.id]), /סיכם עם קבוצה אחרת/)
  assert.ok(lost.players[p.id].clubId === c.clubId && lost.inbox.some((m) => m.text.includes(p.name) && m.text.includes('יעזוב בסוף העונה')))
})

test('פניות ותזכורות לאורך עונה: הודעה בפתיחה וחודש לפני הפגרה, ופנייה רק אחרי שבוסמן נפתח', () => {
  let c = make({ seed: 11 })
  for (const p of field(c).slice(-6)) c = patch(c, p.id, { contract: 1 })
  assert.ok(make({ seed: 11 }).inbox.some((m) => /בעונתם האחרונה בחוזה/.test(m.text)) || !expiring(make({ seed: 11 })).length)
  c = { ...c, inbox: [] }
  const seen = []
  playSeason(c, (x) => {
    for (const m of x.inbox) if (m.kind === 'contract' && !seen.some((s) => s.text === m.text)) seen.push(m)
    assert.ok(x.market.approaches.length <= 3)
  })
  const notice = seen.find((m) => m.text.includes('מפגרת החורף'))
  assert.equal(notice.date, at(c, 'free'))
  const approaches = seen.filter((m) => m.text.includes('רוצה להחתים'))
  assert.ok(approaches.length > 0 && approaches.every((m) => m.date >= WINTER))
})

test('קבוצות המחשב מחדשות: בתחילת החורף נשארים מסיימי חוזה מעניינים, אבל לא כולם', () => {
  const start = make({ seed: 8 })
  const before = Object.values(start.players).filter((p) => p.clubId !== start.clubId && p.contract === 1)
  const c = playUntil(start, WINTER)
  const after = searchPlayers(c, { pool: 'bosman' })
  assert.ok(after.length > before.length * 0.2 && after.length < before.length * 0.6, `${before.length} ${after.length}`)
  assert.ok(new Set(after.map((p) => c.clubs[p.clubId].leagueId)).size >= 6)
})

test('התרת חוזה: פיצוי מהקופה ומעבר לחופשיים, בכפוף למינימום בסגל', () => {
  const c = playUntil(rich(), at(make(), 'league', 3))
  const p = field(c)[0]
  const x = patch(c, p.id, { salary: 1000, contract: 3 })
  assert.equal(releaseCost(x, x.players[p.id]), 1000 * (weeksLeft(x) + SEASON_WEEKS))
  assert.equal(releaseCost(x, { ...p, contract: 1, salary: 1000 }), 1000 * weeksLeft(x))
  assert.equal(releaseCost(x, { ...p, contract: 0, salary: 0 }), 0)
  const next = act(x, { type: 'RELEASE_PLAYER', playerId: p.id })
  assert.equal(next.players[p.id], undefined)
  assert.deepEqual([next.freeAgents[p.id].clubId, next.freeAgents[p.id].contract, next.freeAgents[p.id].idle], [null, 0, 0])
  assert.equal(next.clubs[c.clubId].budget, x.clubs[c.clubId].budget - 1000 * (weeksLeft(x) + SEASON_WEEKS))
  assert.equal(next.finance.transferBudget, x.finance.transferBudget)
  assert.ok(next.finance.ledger.some((e) => e.type === 'release'))
  valid(next)
  let less = x
  while (!releaseBlock(less, field(less)[0])) less = act(less, { type: 'RELEASE_PLAYER', playerId: field(less)[0].id })
  assert.equal(squadOf(less, c.clubId).filter((y) => y.position !== 'GK').length, 13)
  assert.match(releaseBlock(less, mine(less).find((y) => y.position === 'GK')), /2 שוערים/)
  valid(less)
})
