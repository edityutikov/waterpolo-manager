import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createUserMatch } from '../src/engine/createMatch.js'
import { reentrySpot } from '../src/engine/movement.js'
import { DIST, POOL } from '../src/engine/rules.js'
import { COLORS, CONES, FLOATS, GOAL_LINE, floatColor, reentryBox } from '../src/render/markings.js'
import { createProjection } from '../src/render/projection.js'
import { make, kickoff } from './helpers.js'

const { white, red, yellow } = COLORS

test('קונוסים: לבן בשער ובחצי, אדום ב-2 ו-5, צהוב ב-6, בשני הצדדים', () => {
  assert.deepEqual(DIST, { two: 2, penalty: 5, six: 6 })
  const at = Object.fromEntries(CONES.map((c) => [c.y, c.color]))
  assert.deepEqual(at, { 0: white, 2: red, 5: red, 6: yellow, 12.5: white, 19: yellow, 20: red, 23: red, 25: white })
  // ה-5 מ' זהה ל-2 מ': אותו קונוס, בלי ספרה
  const at5 = CONES.find((c) => c.y === 5)
  assert.deepEqual({ ...at5, y: 2 }, CONES.find((c) => c.y === 2))
})

test('מצופים: אדום עד 2, צהוב עד 6, לבן באמצע, ומצוף אדום רגיל בדיוק ב-5', () => {
  for (const [y, color] of [[0.1, red], [1.9, red], [2.1, yellow], [5.9, yellow], [6.1, white], [12.5, white], [18.9, white], [19.1, yellow], [23.1, red]]) {
    assert.equal(floatColor(y), color, `${y}`)
  }
  const reds = FLOATS.filter((f) => f.color === red).map((f) => f.y)
  assert.deepEqual(reds, [0, 0.5, 1, 1.5, 2, 5, 20, 23, 23.5, 24, 24.5, 25])
  assert.ok(FLOATS.every((f) => f.size === undefined), 'כולם באותו גודל')
})

test("קו השער מלמעלה למטה: אדום רק 2 מ' מכל צד של השער ו-2 מ' בחזית אזור ההרחקה", () => {
  assert.deepEqual(GOAL_LINE.map((s) => [s.x0, s.x1, s.color]), [[20, 13.5, white], [13.5, 11.5, red], [11.5, 8.5, white], [8.5, 6.5, red], [6.5, 2, white], [2, 0, red]])
  assert.equal(reentryBox({ dir: 1 }).x1, 2) // ההארה בדיוק מאחורי הקטע התחתון
})

test('אזור ההרחקה: מאחורי קו השער, בפינה הקרובה, בתוך המים ובתוך המסך', () => {
  for (const dir of [-1, 1]) {
    const box = reentryBox({ dir })
    const spot = reentrySpot({ dir })
    assert.ok(dir < 0 ? box.y0 >= POOL.L : box.y1 <= 0, 'מחוץ למגרש')
    assert.ok(box.y0 >= -POOL.BEHIND && box.y1 <= POOL.L + POOL.BEHIND)
    assert.ok(box.x0 === 0 && box.x1 < (POOL.W - POOL.GOAL_W) / 2, 'לא נוגע בשער')
    assert.ok(spot.x > box.x0 && spot.x < box.x1 && spot.y > box.y0 && spot.y < box.y1)
    for (const [w, h] of [[590, 318], [652, 358], [560, 258], [1056, 828]]) {
      const v = createProjection(w, h)
      const ring = 1.3 * v.unit // שחקן מורחק עם הטבעת המהבהבת
      assert.ok(v.X(spot.y) - ring >= 0 && v.X(spot.y) + ring <= w && v.Y(spot.x) + ring <= h, `${w}x${h}`)
      assert.ok(v.X(-POOL.BEHIND) >= 0 && v.X(POOL.L + POOL.BEHIND) <= w)
    }
  }
})

test('מורחק: שוחה לפינה מאחורי קו השער בלי לעבור בשער, ממתין שם, וחוזר למגרש משם', () => {
  const m = createUserMatch(kickoff(make()))
  const state = new Map()
  let waited = 0
  let returned = 0
  for (let i = 0; i < 60000 && m.phase !== 'finished'; i++) {
    if (m.awaiting) m.resume()
    m.step()
    for (const a of m.agents) {
      const own = m.teams[a.team].dir < 0 ? POOL.L : 0
      const out = own === 0 ? -a.y : a.y - own
      const before = state.get(a) ?? { state: 'play', out: -1 }
      if (out > 0) {
        assert.ok(a.x < 8, 'לא עובר דרך השער')
        assert.ok(out <= POOL.BEHIND)
        // מי שלא מורחק נמצא שם רק בדרך חזרה, ורק מתקרב למגרש (חוץ מהצעד שבו ההרחקה הסתיימה: בו הוא עוד שחה כמורחק)
        if (a.state !== 'excluded') assert.ok(before.state === 'excluded' || (before.out > 0 && out <= before.out + 1e-9))
        if (a.state === 'excluded' && Math.hypot(a.x - a.tx, a.y - a.ty) < 0.5) waited++
      }
      if (before.state === 'excluded' && a.state === 'play' && out > 0) returned++
      state.set(a, { state: a.state, out })
    }
  }
  assert.equal(m.phase, 'finished')
  assert.ok(waited > 50 && returned >= 3, `המתנה ${waited}, חזרות ${returned}`)
})
