import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CHANCES, JOB, POACH, SEASON_END, VACANCY_REASONS } from '../src/data/jobs.js'
import { COACH } from '../src/data/board.js'
import { addDays, buildCalendar, daysBetween, endDate, nextDate } from '../src/world/calendar.js'
import {
  applyBlock, applyJob, chanceOf, createJobs, dropJob, fitJobs, jobTalkBlock, jobView, jobsWeek,
  negotiateJob, offerOf, openTalk, vacancyList, vacancyOf,
} from '../src/world/jobs.js'
import { startReputation } from '../src/world/manager.js'
import { make } from './helpers.js'

const BASE = make({ mode: 'manager' })
const base = { ...BASE, jobs: BASE.jobs ?? createJobs() }
const byPrestige = Object.values(base.clubs).sort((a, b) => a.prestige - b.prestige)
const prestigeOf = (id) => base.clubs[id].prestige

const jobless = (c = base, { reputation, date = c.date, ago = 30 } = {}) => {
  const last = c.manager.stints.at(-1)
  const end = { date: addDays(date, -ago), year: c.year, reason: 'season', trust: 10, cost: 0 }
  const manager = { ...c.manager, reputation: reputation ?? c.manager.reputation, stints: [...c.manager.stints.slice(0, -1), { ...last, end }] }
  return { ...c, date, clubId: null, board: null, manager }
}
const vacancy = (clubId, date, weeks = 4, answer = null) => ({ clubId, reason: 'sacked', since: date, until: addDays(date, weeks * 7), answer })
const withJobs = (c, patch) => ({ ...c, jobs: { ...c.jobs, ...patch } })
const freeze = (o) => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) Object.values(Object.freeze(o)).forEach(freeze)
  return o
}
const week = (c) => jobsWeek({ ...c, date: nextDate(c) })

test('מצב התחלתי ריק והטקסטים קיימים', () => {
  assert.deepEqual(createJobs(), { vacancies: [], offers: [], talk: null, hired: {}, calls: [], recap: false })
  assert.ok(VACANCY_REASONS.sacked && VACANCY_REASONS.contract && CHANCES.high.name)
})

test('רמות סיכוי, וירידה בדרישה עם כל שבוע שהמשרה פתוחה', () => {
  const club = byPrestige.at(-20)
  const required = startReputation(club.prestige)
  const at = (reputation, weeks = 0) => {
    const c = jobless(base, { reputation })
    return chanceOf(withJobs(c, { vacancies: [vacancy(club.id, addDays(c.date, -7 * weeks))] }), club.id)
  }
  // 2 נקודות בונוס רק אם כבר אימנתי בליגה שלו
  const known = club.leagueId === 'isr' ? 2 : 0
  assert.equal(at(required - known + 6).level, 'high')
  assert.equal(at(required - known).level, 'mid')
  assert.equal(at(required - known - 8).level, 'low')
  assert.equal(at(1).p, 0.03)
  assert.equal(at(100).p, 0.97)
  assert.equal(at(50, 3).required, required - 3)
  assert.equal(at(50, 12).required, required - 5)
  assert.equal(at(50).score, 50 + known)
})

test('פנייה: תשובה קבועה ומוסברת, והצלחה פותחת מו"מ', () => {
  const club = byPrestige.at(-20)
  const seen = new Set()
  for (let seed = 1; seed < 40; seed++) {
    const c = jobless({ ...base, seed }, { reputation: startReputation(club.prestige) - (seed % 2 ? 8 : -3) })
    const open = freeze(withJobs(c, { vacancies: [vacancy(club.id, c.date)] }))
    const after = applyJob(open, club.id)
    const { answer } = vacancyOf(after, club.id)
    assert.deepEqual(applyJob(open, club.id), after)
    // אותה תשובה גם שבוע אחרי, בלי קשר לתאריך
    assert.equal(vacancyOf(applyJob({ ...open, date: addDays(open.date, 7) }, club.id), club.id).answer.ok || !answer.ok, true)
    assert.equal(after.jobs.talk?.clubId ?? null, answer.ok ? club.id : null)
    assert.ok(answer.text.length < 200 && after.inbox[0].kind === 'job')
    assert.equal(applyBlock(after, club.id) !== null, true)
    if (!answer.ok) seen.add(answer.text.includes('הספיקו') ? 'beaten' : 'low')
    else seen.add('ok')
  }
  assert.deepEqual([...seen].sort(), ['beaten', 'low', 'ok'])
})

test('חסימות לפנייה, וקבוצה שעזבתי לאחרונה לא מופיעה', () => {
  const [a, b] = byPrestige.slice(-5).map((c) => c.id)
  const c = jobless(base, { reputation: 90 })
  const open = withJobs(c, { vacancies: [vacancy(a, c.date), vacancy(b, c.date), vacancy('isr-1', c.date)] })
  assert.ok(applyBlock(base, a))
  assert.ok(applyBlock(open, 'isr-2'))
  assert.ok(applyBlock(open, 'isr-1'))
  assert.equal(applyBlock(open, a), null)
  assert.deepEqual(vacancyList(open).map((v) => v.clubId).sort(), [a, b].sort())
  assert.ok(!fitJobs(open).includes('isr-1'))
  const talking = withJobs(open, { talk: { clubId: a, years: 2, goal: 1, bonus: 5, rounds: 0, interest: 60 } })
  assert.ok(applyBlock(talking, b))
  assert.ok(!fitJobs(talking).includes(b))
  // אחרי שנה מותר לחזור
  assert.equal(applyBlock({ ...open, date: addDays(open.date, JOB.recentDays) }, 'isr-1'), null)
})

test('רשימת המשרות: הצעה קודם, נדחות בסוף, ופרטי משרה', () => {
  const [a, b, d] = byPrestige.slice(-3).map((c) => c.id)
  const c = jobless(base, { reputation: 20 })
  const open = withJobs(c, {
    vacancies: [vacancy(a, c.date, 4, { ok: false, text: 'x' }), vacancy(b, c.date), vacancy(d, c.date, 5)],
    offers: [{ clubId: d, kind: 'rescue', since: c.date, until: addDays(c.date, 21) }],
  })
  assert.deepEqual(vacancyList(open).map((v) => v.clubId), [d, b, a])
  const view = jobView(open, d)
  assert.deepEqual([view.position, view.weeksLeft, view.chance.p, view.budget], [null, 3, 1, c.clubs[d].budget])
  assert.ok(view.teams >= 8 && view.league.id === c.clubs[d].leagueId && view.strength > 0)
})

test('מו"מ: חתימה על התנאים שלהם, והצעה נגדית', () => {
  const c = jobless(base, { reputation: 40 })
  const id = byPrestige[0].id
  const offered = withJobs(c, {
    vacancies: [vacancy(id, c.date)],
    offers: [{ clubId: id, kind: 'rescue', since: c.date, until: addDays(c.date, 21) }],
  })
  const talking = freeze(openTalk(offered, id))
  const { talk } = talking.jobs
  assert.ok(talk.interest >= 60 && talk.interest <= 90 && talk.rounds === 0)
  assert.equal(openTalk(talking, id), talking)
  assert.equal(jobTalkBlock(talking, talk), null)
  const countered = negotiateJob(talking, { years: talk.years, goal: talk.goal, bonus: COACH.maxBonus })
  assert.equal(countered.jobs.talk.rounds, 1)
  assert.equal(countered.jobs.talk.interest, talk.interest)
  const signed = negotiateJob(talking, { years: talk.years, goal: talk.goal, bonus: talk.bonus })
  assert.equal(signed.clubId, id)
  assert.equal(signed.jobs.talk, null)
  assert.equal(offerOf(signed, id), null)
})

test('ויתור: מאמן מועסק מקבל 2 אמון, מאמן שהתקבל ומוותר לא יכול לפנות שוב', () => {
  const id = byPrestige.at(-1).id
  const offer = { clubId: id, kind: 'poach', since: base.date, until: addDays(base.date, 14) }
  const board = { trust: 80, ultimatum: null, goals: [], log: [] }
  const c = freeze(withJobs({ ...base, board }, { vacancies: [vacancy(id, base.date)], offers: [offer] }))
  const after = dropJob(c, id)
  assert.equal(after.board.trust, 82)
  assert.deepEqual(after.board.log.at(-1), { date: c.date, key: 'loyal', delta: 2 })
  assert.deepEqual([after.jobs.offers, after.jobs.talk], [[], null])
  assert.equal(dropJob(after, id), after)
  assert.equal(dropJob({ ...c, board: { ...board, trust: 99 } }, id).board.trust, 100)

  const free = jobless(base)
  const talk = { clubId: id, years: 2, goal: 1, bonus: 5, rounds: 0, interest: 60 }
  const gave = dropJob(withJobs(free, { vacancies: [vacancy(id, free.date, 4, { ok: true, text: 'x' })], talk }), id)
  assert.equal(gave.jobs.talk, null)
  assert.equal(vacancyOf(gave, id).answer.ok, false)
})

test('מה שפג נמחק', () => {
  const [a, b] = byPrestige.slice(-2).map((c) => c.id)
  const c = jobless(base, { reputation: 100, ago: 1 })
  const talk = { clubId: a, years: 2, goal: 1, bonus: 5, rounds: 0, interest: 60 }
  const old = withJobs(c, {
    vacancies: [vacancy(a, addDays(c.date, -28)), vacancy(b, c.date)],
    offers: [{ clubId: a, kind: 'rescue', since: addDays(c.date, -28), until: c.date }],
    talk,
    hired: { x: addDays(c.date, -19 * 7) },
    calls: Array.from({ length: 14 }, () => ({ date: c.date, kind: 'rescue' })),
  })
  const after = jobsWeek(freeze(old))
  assert.deepEqual(after.jobs.vacancies.map((v) => v.clubId), [b])
  assert.deepEqual([after.jobs.offers, after.jobs.talk, after.jobs.calls.length], [[], null, JOB.maxCalls])
  assert.deepEqual(after.jobs.hired, { [a]: c.date })
  assert.ok(after.inbox[0].text.includes('פגה'))
})

// טבלה מלאה בלי לשחק: כל תוצאה הפוכה מהיוקרה, כדי שיהיו קבוצות מאכזבות
const upset = (c) => ({
  ...c,
  fixtures: c.fixtures.map((f) =>
    f.comp !== 'league' ? f : { ...f, result: prestigeOf(f.home) < prestigeOf(f.away) ? { home: 12, away: 6 } : { home: 6, away: 12 } },
  ),
})

test('פיטורים במהלך העונה: רק מאכזבות, עד 6, ל-3 עד 5 שבועות', () => {
  let opened = 0
  for (let seed = 1; seed <= 12; seed++) {
    const c = upset({ ...base, seed, date: base.calendar.find((e) => e.week === 20).date })
    const after = jobsWeek(freeze(c))
    assert.deepEqual(jobsWeek(c), after)
    assert.ok(after.jobs.vacancies.length <= 6)
    for (const v of after.jobs.vacancies) {
      assert.ok(v.clubId !== c.clubId && v.reason === 'sacked')
      assert.ok([21, 28, 35].includes(daysBetween(v.since, v.until)))
    }
    opened += after.jobs.vacancies.length
  }
  assert.ok(opened > 0)
})

test('סוף עונה: 5 עד 12 משרות, לפחות 2 בתחתית, עד שבוע 2-3, ופעם אחת בלבד', () => {
  const next = buildCalendar(base.year + 1)
  const dates = [2, 3].map((w) => next.find((e) => e.week === w).date)
  for (let seed = 1; seed <= 12; seed++) {
    const c = { ...base, seed, date: endDate(base.calendar) }
    const after = jobsWeek(freeze(seed % 2 ? upset(c) : c))
    const list = after.jobs.vacancies
    assert.ok(list.length >= SEASON_END.min && list.length <= SEASON_END.max, `${list.length}`)
    assert.ok(list.every((v) => dates.includes(v.until) && v.clubId !== c.clubId))
    const low = list.filter((v) => {
      const league = byPrestige.filter((x) => x.leagueId === c.clubs[v.clubId].leagueId)
      return league.findIndex((x) => x.id === v.clubId) < Math.floor(league.length / 3)
    })
    assert.ok(low.length >= SEASON_END.bottom)
    assert.deepEqual(jobsWeek(after).jobs.vacancies, list)
  }
})

const hasWayIn = (c) => c.jobs.offers.length > 0 || vacancyList(c).some((v) => !v.vacancy.answer && v.chance.level === 'high')

test('רשת ביטחון: מוניטין 1 מקבל הצעה תוך 28 יום, ושוב אחרי דחייה או פקיעה', () => {
  for (let seed = 1; seed <= 5; seed++) {
    let c = jobless({ ...base, seed }, { reputation: 1, ago: 0 })
    for (let i = 0; i < 4 && !c.jobs.offers.length; i++) c = week(c)
    assert.ok(c.jobs.offers.length === 1 && daysBetween(c.manager.stints.at(-1).end.date, c.date) <= 28)
    const [offer] = c.jobs.offers
    assert.equal(offer.kind, 'rescue')
    assert.equal(daysBetween(offer.since, offer.until), 21)
    assert.ok(vacancyOf(c, offer.clubId).until >= offer.until && offer.clubId !== 'isr-1')
    assert.equal(chanceOf(c, offer.clubId).p, 1)
    assert.ok(week(dropJob(c, offer.clubId)).jobs.offers.length === 1)
    let gap = 0
    for (let i = 0; i < 12; i++) {
      c = week(c)
      gap = hasWayIn(c) ? 0 : gap + 1
      assert.ok(gap < 4)
    }
  }
})

test('רשת ביטחון גם בפתיחת עונה חדשה', () => {
  const calendar = buildCalendar(base.year + 1)
  const c = jobless({ ...base, year: base.year + 1, calendar, date: calendar[0].date }, { reputation: 1, ago: 100 })
  assert.equal(jobsWeek(c).jobs.offers.length, 1)
})

// מאמן מצליח בפגרת החורף, עם טבלה שבה מועדונים גדולים מאכזבים
const star = (seed, patch = {}) => {
  const c = upset({ ...base, seed, date: base.calendar.find((e) => e.week === 16).date })
  return { ...c, manager: { ...c.manager, reputation: 70 }, board: { trust: 80, ultimatum: null, goals: [], log: [] }, ...patch }
}
const poachedOf = (c) => jobsWeek(c).jobs.offers.filter((o) => o.kind === 'poach')

test('פניות למאמן מצליח: תנאים, מועדון גדול יותר ומגבלות', () => {
  const seeds = Array.from({ length: 200 }, (_, i) => i + 1)
  const hits = seeds.filter((s) => poachedOf(star(s)).length)
  assert.ok(hits.length > 3 && hits.length < 40, `${hits.length}`)
  const seed = hits[0]
  const after = jobsWeek(freeze(star(seed)))
  const [offer] = after.jobs.offers
  const step = prestigeOf(offer.clubId) - prestigeOf('isr-1')
  assert.ok(step >= POACH.step[0] && step <= POACH.step[1])
  assert.ok([14, 21].includes(daysBetween(offer.since, offer.until)))
  assert.ok(vacancyOf(after, offer.clubId).until >= offer.until)
  assert.deepEqual(after.jobs.calls.at(-1), { date: after.date, kind: 'poach' })

  const c = star(seed)
  assert.deepEqual(poachedOf({ ...c, board: { ...c.board, trust: 64 } }), [])
  assert.deepEqual(poachedOf({ ...c, board: { ...c.board, ultimatum: {} } }), [])
  assert.deepEqual(poachedOf({ ...c, manager: { ...c.manager, reputation: 1 } }), [])
  assert.deepEqual(poachedOf({ ...c, date: c.calendar.find((e) => e.week === 10).date }), [])
  const sent = (...ago) => withJobs(c, { calls: ago.map((d) => ({ date: addDays(c.date, -d), kind: 'poach' })) })
  assert.deepEqual(poachedOf(sent(POACH.gapDays - 7)), [])
  assert.deepEqual(poachedOf(sent(100, 60)), [])
  assert.equal(poachedOf(sent(60)).length, 1)
})

test('בעלים: כל פעולה מחזירה את אותו אובייקט', () => {
  const owner = freeze({ ...make(), jobs: null })
  const id = byPrestige[0].id
  for (const after of [jobsWeek(owner), applyJob(owner, id), openTalk(owner, id), dropJob(owner, id), negotiateJob(owner, { years: 2, goal: 1, bonus: 0 })]) {
    assert.equal(after, owner)
  }
  assert.deepEqual([vacancyList(owner), fitJobs(owner)], [[], []])
  assert.ok(applyBlock(owner, id) && jobTalkBlock(owner))
})
