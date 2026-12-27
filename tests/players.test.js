import assert from 'node:assert/strict'
import { test } from 'node:test'
import { capOf } from '../src/art/avatar.js'
import { CLUBS } from '../src/data/clubs.js'
import { TRAINING_FOCUSES, attrGroups, attrLabel } from '../src/data/labels.js'
import { LEAGUES, LEAGUE_BY_ID } from '../src/data/leagues.js'
import { MAX_LEFTIES, bodyOf, bodyRange } from '../src/data/physique.js'
import { FIELD_ATTRS, KEEPER_ATTRS, WEIGHTS, attrsOf } from '../src/data/positions.js'
import { DEFAULT_TACTICS } from '../src/data/tactics.js'
import { FOCUS_IDS } from '../src/data/training.js'
import { goalChance } from '../src/engine/decisions.js'
import { MatchEngine } from '../src/engine/matchEngine.js'
import { blockEdge, duel, lobEdge, penaltySave, penaltyShot, saveSkill } from '../src/engine/skills.js'
import { drainAgent, maxSpeed } from '../src/engine/stamina.js'
import { autoLineup, matchSquad, slotScore, teamStrength } from '../src/world/lineup.js'
import { squadOf } from '../src/world/squads.js'
import { make } from './helpers.js'

const worlds = [make(), make({ seed: 7 }), make({ seed: 99 })]
const players = worlds.flatMap((c) => Object.values(c.players))
const mean = (list, f) => list.reduce((s, x) => s + f(x), 0) / list.length

test('תכונות: 9 לשחקן שדה, 6 לשוער, עם תווית לכל אחת ומשקלים שמסתכמים ל-1', () => {
  assert.equal(FIELD_ATTRS.length, 9)
  assert.equal(KEEPER_ATTRS.length, 6)
  for (const [position, w] of Object.entries(WEIGHTS)) {
    assert.deepEqual(Object.keys(w).sort(), [...attrsOf(position)].sort())
    assert.ok(Math.abs(Object.values(w).reduce((s, x) => s + x, 0) - 1) < 1e-9, position)
    assert.deepEqual(attrGroups(position).flatMap((g) => g.keys).sort(), [...attrsOf(position)].sort())
    for (const key of attrsOf(position)) assert.ok(attrLabel(key, position))
  }
  assert.equal(attrGroups('CF').length, 3)
  for (const p of players) assert.deepEqual(Object.keys(p.attrs), attrsOf(p.position))
  assert.deepEqual(TRAINING_FOCUSES.map((f) => f.id), FOCUS_IDS)
  assert.equal(FOCUS_IDS.length, 10)
})

test('יד חזקה: 12%-15% שמאליים, עד 3 בסגל, ובעיקר בצד ימין', () => {
  const share = mean(players, (p) => p.hand === 'left')
  assert.ok(share > 0.11 && share < 0.155, `${share}`)
  for (const c of worlds) for (const club of CLUBS) assert.ok(squadOf(c, club.id).filter((p) => p.hand === 'left').length <= MAX_LEFTIES)
  const of = (list) => mean(players.filter((p) => list.includes(p.position)), (p) => p.hand === 'left')
  assert.ok(of(['RW', 'RD']) > of(['LW', 'LD']) * 3)
})

test('גוף: לפי לאום ועמדה, עם מעט חריגים, וצעירים שמתמלאים עד גיל 22', () => {
  const inside = (p) => {
    const [h0, h1, w0, w1] = bodyRange(p.nationality, p.position)
    return p.height >= h0 && p.height <= h1 && p.weight >= w0 && p.weight <= w1
  }
  const share = mean(players, inside)
  assert.ok(share > 0.92 && share < 0.98, `${share}`)
  const field = (nation) => players.filter((p) => p.nationality === nation && !['GK', 'CF'].includes(p.position))
  assert.ok(mean(field('srb'), (p) => p.weight) - mean(field('isr'), (p) => p.weight) > 12)
  assert.ok(mean(field('cro'), (p) => p.height) - mean(field('esp'), (p) => p.height) > 5)
  assert.deepEqual(bodyOf({ height: 190, weight: 90, age: 22 }), { height: 190, weight: 90 })
  assert.deepEqual(bodyOf({ height: 190, weight: 90, age: 16 }), { height: 186, weight: 81 })
  assert.ok(bodyOf({ height: 190, weight: 90, age: 19 }).weight < 90)
  const young = [14, 15, 16, 17, 18, 22].map((age) => bodyOf({ height: 190, weight: 90, age }))
  assert.ok(young.every((b, i) => i === 0 || (b.height >= young[i - 1].height && b.weight > young[i - 1].weight)))
  assert.deepEqual(young[0], { height: 179, weight: 70 })

  const israelis = players.filter((p) => p.nationality === 'isr' && p.position !== 'GK')
  const gap = (list) => mean(list, (p) => p.attrs.speed + p.attrs.endurance - 2 * p.attrs.strength)
  assert.ok(gap(israelis) > gap(players.filter((p) => p.nationality !== 'isr' && p.position !== 'GK')) + 6)
})

// ---------- השפעה על המנוע ----------

const career = make()
const side = (id) => {
  const squad = squadOf(career, id)
  const lineup = autoLineup(squad)
  return { club: career.clubs[id], players: matchSquad(squad, lineup), lineup, tactics: { ...DEFAULT_TACTICS } }
}
// תוקף במרחק נתון מהשער, עם שומר צמוד
function scene(slot = 'LD', depth = 6.5) {
  const m = new MatchEngine({ home: side('hun-3'), away: side('hun-4'), seed: 3 })
  const at = (team, s) => m.agents.find((a) => a.team === team && a.slot === s)
  for (const a of m.agents) a.x = a.team === 0 ? 1 : 19
  const shooter = at(0, slot)
  const guard = at(1, 'CB')
  const keeper = at(1, 'GK')
  Object.assign(shooter, { x: 9, y: depth })
  Object.assign(guard, { x: 9, y: depth - 1.3 })
  for (const a of [shooter, guard, keeper]) a.p = { ...a.p, attrs: { ...a.p.attrs }, hand: 'right', height: 191, weight: 92, stamina: 100 }
  m.clock = 300
  return { m, shooter, guard, keeper }
}
// הסיכוי לשער אחרי שינוי, יחסית לפני
function effect(change, slot, depth, setup = () => {}) {
  const s = scene(slot, depth)
  setup(s)
  const before = goalChance(s.m, s.shooter)
  change(s)
  return goalChance(s.m, s.shooter) / before
}
const plus = (who, key, by = 15) => (s) => (s[who].p.attrs[key] += by)

test('מנוע: תכונות הזורק והשומר משנות את הסיכוי לשער בכיוון הנכון', () => {
  for (const key of ['power', 'technique', 'strength', 'speed']) assert.ok(effect(plus('shooter', key)) > 1.01, key)
  assert.ok(effect(plus('shooter', 'power'), 'LD', 7) > effect(plus('shooter', 'power'), 'LD', 3)) // עוצמה חשובה יותר מרחוק
  assert.ok(effect(plus('shooter', 'strength'), 'CF', 3) > effect(plus('shooter', 'strength'), 'LW', 3)) // כוח חשוב יותר לסנטר
  for (const key of ['marking', 'blocking']) assert.ok(effect(plus('guard', key)) < 0.99, key)
})

test('מנוע: כל תכונות השוער עוצרות, לפי סוג הזריקה', () => {
  for (const key of ['reflexes', 'angles', 'reach']) assert.ok(effect(plus('keeper', key), 'LD', 7) < 0.99, key)
  assert.ok(effect(plus('keeper', 'oneOnOne'), 'LD', 3) < 0.99)
  const { keeper, shooter } = scene()
  const value = (f, key) => {
    const before = f()
    keeper.p.attrs[key] += 15
    const after = f()
    keeper.p.attrs[key] -= 15
    return after - before
  }
  assert.ok(value(() => penaltySave(keeper), 'oneOnOne') > 5)
  assert.ok(value(() => penaltySave(keeper), 'composure') > 1)
  assert.ok(value(() => lobEdge(shooter, keeper), 'reach') < -5)
  const calm = penaltyShot(shooter)
  shooter.p.attrs.composure += 15
  assert.ok(penaltyShot(shooter) > calm)
})

test('מנוע: קור רוח משפיע רק ברגעי הכרעה', () => {
  assert.equal(effect(plus('shooter', 'composure')), 1)
  assert.ok(effect(plus('shooter', 'composure'), 'LD', 6.5, ({ m }) => (m.shotClock = 3)) > 1.03)
  assert.ok(effect(plus('keeper', 'composure'), 'LD', 6.5, ({ m }) => (m.shotClock = 3)) < 0.97)
})

test('מנוע: שמאלי מרוויח בצד ימין ומפסיד בצד שמאל, ויותר מכך ב-6 על 5', () => {
  const lefty = (s) => (s.shooter.p.hand = 'left')
  assert.ok(effect(lefty, 'RW', 6.5) > 1.08)
  assert.ok(effect(lefty, 'RD', 6.5) > 1.06)
  assert.ok(effect(lefty, 'LW', 6.5) < 0.95)
  assert.equal(effect(lefty, 'CF', 6.5), 1)
  const short = ({ m }) => (m.agents.find((a) => a.team === 1 && a.slot === 'LW').state = 'excluded')
  assert.ok(effect(lefty, 'RW', 6.5, short) > effect(lefty, 'RW', 6.5))
  const p = { ...squadOf(career, 'hun-3').find((x) => x.position === 'RW'), injury: null }
  assert.ok(slotScore({ ...p, hand: 'left' }, 'RW') > slotScore({ ...p, hand: 'right' }, 'RW'))
})

test('מנוע: משקל מחזק במאבק ומאט, גובה עוזר בזריקה, בחסימה ובהצלה', () => {
  const { m, shooter, guard, keeper } = scene()
  const measure = () => ({ duel: duel(shooter), speed: maxSpeed(shooter), block: blockEdge(guard, shooter), far: saveSkill(keeper, true), lob: lobEdge(shooter, keeper) })
  const tired = () => {
    shooter.p.stamina = 100
    drainAgent(m, shooter, 1, 10)
    const left = shooter.p.stamina
    shooter.p.stamina = 100
    return left
  }
  const before = { ...measure(), stamina: tired() }
  shooter.p.weight += 15
  guard.p.height += 10
  keeper.p.height += 10
  const after = { ...measure(), stamina: tired() }
  assert.ok(after.duel > before.duel)
  assert.ok(after.speed < before.speed && after.speed > before.speed * 0.95)
  assert.ok(after.stamina < before.stamina)
  assert.ok(after.block > before.block && after.far > before.far && after.lob < before.lob)
  assert.ok(effect((s) => (s.shooter.p.height += 10)) > 1.01)
})

test('מנוע: תרגול אחד פחות מקטין את הסיכוי ביתרון מספרי בלבד', () => {
  const drill = ({ m }) => (m.teams[1].mandown = 100)
  const short = ({ m }) => (m.agents.find((a) => a.team === 1 && a.slot === 'LW').state = 'excluded')
  assert.ok(effect(drill, 'LD', 6.5, short) < 0.9)
  assert.equal(effect(drill), 1)
})

test('סימולציה מהירה: גוף ויד משפיעים על חוזק הקבוצה', () => {
  const squad = squadOf(career, 'hun-3')
  const lineup = autoLineup(squad)
  const base = teamStrength(squad, lineup)
  const taller = teamStrength(squad.map((p) => ({ ...p, height: p.height + 10 })), lineup)
  assert.ok(taller.defense > base.defense && taller.keeper > base.keeper)
  const rw = lineup.starters.RW
  const hand = (h) => teamStrength(squad.map((p) => (p.id === rw ? { ...p, hand: h } : p)), lineup).attack
  assert.ok(hand('left') > hand('right'))
})

// ---------- תצוגה ----------

test('דגלים: כיוון וסדר הצבעים הנכונים לכל מדינה', () => {
  const colors = (id) => LEAGUE_BY_ID[id].flag.stripes.map(([c]) => c)
  assert.deepEqual(LEAGUES.filter((l) => l.flag.vertical).map((l) => l.id), ['ita']) // רק איטליה אנכית
  assert.deepEqual(colors('srb'), ['#c6363c', '#0c4076', '#ffffff']) // אדום, כחול, לבן
  assert.deepEqual(colors('cro'), ['#e0332b', '#ffffff', '#1b2f92'])
  assert.deepEqual(colors('hun'), ['#cd2a3e', '#ffffff', '#436f4d'])
  assert.deepEqual(colors('ita'), ['#00924a', '#ffffff', '#ce2b37'])
  assert.equal(colors('gre').length, 9)
})

test('כובעים: לבן לשדה, אדום לשוער, כחול לחוץ, ומספר קריא בכל צבעי המועדונים', () => {
  const white = capOf({ position: 'CF', side: 'home' }).fill
  const red = capOf({ position: 'GK', side: 'home' }).fill
  const blue = capOf({ position: 'CF', side: 'away' }).fill
  assert.equal(new Set([white, red, blue]).size, 3)
  assert.equal(capOf({ position: 'GK', side: 'away' }).fill, red)
  const dark = (hex) => [1, 3, 5].reduce((s, i, k) => s + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0) < 150
  for (const { colors } of CLUBS) {
    assert.equal(capOf({ position: 'LW', colors }).fill, white)
    assert.equal(capOf({ position: 'GK', colors }).fill, red)
    assert.ok(dark(capOf({ position: 'LW', colors }).text), colors.join())
  }
})
