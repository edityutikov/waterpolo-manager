import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FIELD_SLOTS } from '../src/data/positions.js'
import { createUserMatch } from '../src/engine/createMatch.js'
import { clubReport, clubResults } from '../src/world/scouting.js'
import { squadOf, userFixture } from '../src/world/squads.js'
import { make, playSeason, playUntil, withStaff, at, kickoff } from './helpers.js'

// הרבה תובנות: אנליסט ברמה הגבוהה ביותר, ורופא שנותן צפי מדויק
const full = (c) => withStaff(c, { analyst: 5, doctor: 5 })
const fresh = kickoff(full(make()))
const played = playUntil(fresh, at(fresh, 'league', 6))
const over = playSeason(full(make({ seed: 12, clubId: 'hun-1' }))) // עונה עם הכרעות בפנדלים
const ids = (list) => list.map((x) => x.id)

// הקבוצה היריבה 'isr-2' אחרי שינוי יזום של שחקנים בהרכב שלה
const RIVAL = 'isr-2'
const patch = (career, changes) => {
  const players = { ...career.players }
  for (const [id, change] of Object.entries(changes)) players[id] = { ...players[id], ...change }
  return { ...career, players }
}
const slotsOf = (career, id = RIVAL) => Object.fromEntries(clubReport(career, id).starters.map(({ slot, player }) => [slot, player]))
const insightsOf = (career) => clubReport(career, RIVAL).insights
// שני הרכבים זהים וממוצעים, כך שכל תובנה נובעת רק מהשינוי שבבדיקה
const flat = () => {
  const changes = {}
  for (const p of Object.values(fresh.players)) {
    if (!['isr-1', RIVAL].includes(p.clubId)) continue
    changes[p.id] = { overall: 60, attrs: Object.fromEntries(Object.keys(p.attrs).map((k) => [k, 60])), hand: 'right', height: 188, weight: 90, age: 25, stamina: 100 }
  }
  return patch(fresh, changes)
}

test('דוח בתחילת עונה: בלי משחקים, ועדיין 7 פותחים ולפחות 2 תובנות', () => {
  const r = clubReport(fresh, RIVAL)
  assert.equal(r.position, null)
  assert.deepEqual([r.form, r.meetings, r.scorerId], [[], [], null])
  assert.equal(r.starters.length, 7)
  assert.equal(r.starters.length + r.others.length, 17)
  assert.equal(r.keyIds.length, 2)
  assert.ok(r.insights.length >= 2)
})

test('ההרכב המשוער הוא בדיוק מה שהיריבה מעלה למשחק', () => {
  for (const c of [fresh, played]) {
    const f = userFixture(c)
    if (!f) continue
    const rival = f.home === c.clubId ? f.away : f.home
    const m = createUserMatch(c)
    const team = m.teams[1 - m.userTeam]
    const inWater = m.agents.filter((a) => a.team === 1 - m.userTeam).map((a) => a.p.id)
    assert.ok(team)
    assert.deepEqual(clubReport(c, rival).starters.map((s) => s.player.id).sort(), inWater.sort())
  }
})

test('5 משחקים אחרונים: כל המפעלים, מהאחרון לראשון, ופנדלים הם ניצחון או הפסד', () => {
  let shootouts = 0
  for (const id of Object.keys(over.clubs)) {
    const list = clubResults(over, id)
    assert.ok(list.every((r, i) => i === 0 || list[i - 1].date >= r.date))
    for (const r of list) {
      if (r.shootout) shootouts++
      if (r.shootout) assert.ok(r.goalsFor === r.goalsAgainst && r.outcome !== 'D')
      else assert.equal(r.outcome, r.goalsFor > r.goalsAgainst ? 'W' : r.goalsFor < r.goalsAgainst ? 'L' : 'D')
    }
    const { form, record, position } = clubReport(over, id)
    assert.deepEqual(form, list.slice(0, 5))
    // המיקום והמאזן הם של הליגה בלבד
    assert.equal(record.played, list.filter((r) => r.comp === 'league').length)
    assert.ok(position >= 1)
  }
  assert.ok(shootouts > 0)
  const comps = new Set(Object.keys(over.clubs).flatMap((id) => clubResults(over, id).map((r) => r.comp)))
  assert.deepEqual([...comps].sort(), ['cup', 'euro', 'league', 'playoff'])
})

test('ראש בראש: מנקודת המבט שלי, ורק העונה', () => {
  const total = Object.keys(over.clubs).flatMap((id) => clubReport(over, id).meetings)
  assert.equal(total.length, clubResults(over, 'hun-1').length)
  const r = clubReport(over, 'hun-2')
  assert.ok(r.meetings.length >= 2) // בית וחוץ בליגה
  for (const m of r.meetings) {
    const theirs = clubResults(over, 'hun-2').find((x) => x.id === m.id)
    assert.deepEqual([m.goalsFor, m.goalsAgainst], [theirs.goalsAgainst, theirs.goalsFor])
  }
})

test('הקבוצה שלי: ההרכב שבחרתי, בלי תובנות ובלי ראש בראש', () => {
  const r = clubReport(played, played.clubId)
  assert.ok(r.isMine)
  assert.deepEqual([r.meetings, r.insights], [[], []])
  for (const { slot, player } of r.starters) assert.equal(player.id, played.lineup.starters[slot])
})

test('כל מועדון בעולם מקבל דוח שלם, גם בסוף עונה ומול קבוצות מחו״ל', () => {
  for (const c of [fresh, played, over])
    for (const id of Object.keys(c.clubs)) {
      if (id === c.clubId) continue
      const r = clubReport(c, id)
      assert.ok(r.insights.length >= 2 && r.insights.length <= 4, id)
      assert.equal(new Set(ids(r.insights)).size, r.insights.length)
      for (const { text } of r.insights) assert.ok(!/undefined|NaN|null/.test(text), text)
      assert.ok(r.starters.every(({ player }) => !player.injury))
    }
})

test('תובנות: כל אחת מופיעה בדיוק כשהתנאי שלה מתקיים', () => {
  const base = flat()
  const quiet = ids(insightsOf(base))
  assert.deepEqual(quiet, ['strong', 'weak'])
  const at = slotsOf(base)
  const has = (id, changes) => assert.ok(ids(insightsOf(patch(base, changes))).includes(id), id)
  const all = (change) => Object.fromEntries(FIELD_SLOTS.map((s) => [at[s].id, change(at[s])]))
  const attr = (p, o) => ({ attrs: { ...p.attrs, ...o } })

  has('center', { [at.CF.id]: { weight: 108 } })
  assert.match(insightsOf(patch(base, { [at.CF.id]: { weight: 108 } }))[0].text, /שמירה כפולה על הסנטר/)
  assert.ok(!ids(insightsOf(patch(base, { [at.CF.id]: attr(at.CF, { strength: 90 }) }))).includes('center')) // חזק אבל קל
  has('fast', all((p) => ({ ...attr(p, { speed: 64 }), weight: 82 })))
  assert.ok(!ids(insightsOf(patch(base, all((p) => attr(p, { speed: 64 }))))).includes('fast')) // מהירה אבל לא קלה
  has('slow', all((p) => attr(p, { speed: 56 })))
  has('lefty', { [at.RW.id]: { hand: 'left' } })
  has('tired', { ...all(() => ({ stamina: 60 })), ...Object.fromEntries(squadOf(base, RIVAL).map((p) => [p.id, { stamina: 60 }])) })
  has('keeper', { [at.GK.id]: { ...attr(at.GK, { reflexes: 75, angles: 75 }), overall: 70 } })
  const keepers = squadOf(base, RIVAL).filter((p) => p.position === 'GK')
  has('weakKeeper', Object.fromEntries(keepers.map((p) => [p.id, attr(p, { reflexes: 45, angles: 45 })])))
  has('injured', { [at.LD.id]: { overall: 80, injury: { type: 'sprain', days: 14 } } })
  assert.match(insightsOf(patch(base, { [at.LD.id]: { overall: 80, injury: { type: 'sprain', days: 14 } } }))[0].text, /שבו/)
  const season = (goals) => ({ season: { apps: 5, goals, assists: 0, saves: 0, exclusions: 0 } })
  has('scorer', { [at.LD.id]: season(10), [at.LW.id]: season(8) })
  assert.ok(!ids(insightsOf(patch(base, { [at.LD.id]: season(4) }))).includes('scorer')) // מעט מדי שערים
})

test('פצוע לא מופיע בהרכב המשוער, ומופיע בשאר הסגל', () => {
  const star = slotsOf(fresh).CF
  const r = clubReport(patch(fresh, { [star.id]: { injury: { type: 'shoulder', days: 21 } } }), RIVAL)
  assert.ok(!r.starters.some(({ player }) => player.id === star.id))
  assert.ok(r.others.some((p) => p.id === star.id && p.injury))
})

test('אנליסט: בלעדיו הדוח בסיסי, ומספר התובנות עולה עם הרמה', () => {
  const c = playUntil(make(), at(make(), 'league', 3))
  const count = (levels) => clubReport(withStaff(c, levels), RIVAL)
  const basic = count({})
  assert.deepEqual(basic.insights, [])
  assert.ok(basic.starters.length === 7 && basic.form.length > 0) // המידע הבסיסי נשאר
  const counts = [1, 2, 3, 4, 5].map((analyst) => count({ analyst }).insights.length)
  assert.ok(counts[0] === 2 && counts.every((n, i) => i === 0 || n >= counts[i - 1]) && counts[4] <= 4, counts.join())
})
