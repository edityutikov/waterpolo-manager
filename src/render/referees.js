import { POOL } from '../engine/rules.js'

// שני שופטים בלבן על השפה: אחד בדופן הרחוקה (למעלה) ואחד בקרובה (למטה). קוראים את מצב המנוע בלבד.
const SIDES = [POOL.W + 1.0, -1.5] // המיקום לרוחב הבריכה של הרגליים, מחוץ למים
const LEAD = 3 // השופט המוביל לפני הכדור, לכיוון השער המותקף
const TRAIL = 5 // והאחורי מאחוריו
// מטרים לשנייה בזמן המשחק, כמו מהירות השחיינים (עד כ-2.6 בספרינט). ככה השופט עומד בקצב גם ב-x4.
export const SPEED = 4
const EASE = 2.5 // האטה רכה בחצי המטר האחרון
const BREAKAWAY = 1.5 // במתפרצת: כמה לפני הרץ הראשון
const LAG = 3
export const SIGNAL_SECONDS = 0.8
const SIZE = 0.9
export const REFEREE_HEIGHT = 1.5 * SIZE // ביחידות של ההיטל, כולל יד מורמת
const CALLS = new Set(['whistle', 'foul', 'goal']) // עבירה, הרחקה, פנדל, שער

const along = (y) => Math.max(1, Math.min(POOL.L - 1, y))

// לאן כל שופט רוצה להגיע. התפקידים מתחלפים עם כיוון ההתקפה.
export function refereeTargets(engine) {
  const { ball, possession, teams, counter, phase } = engine
  // אחרי שער חוזרים שניהם לקו האמצע, ומשם נפתח המשחק מחדש
  if (phase === 'goal') return [POOL.L / 2, POOL.L / 2]
  if (possession === null) return [along(ball.y), along(ball.y)]
  const { dir } = teams[possession]
  // המוביל רץ עם הראשון במתפרצת, ולא מחכה שהכדור יגיע אליו
  const front = counter?.runners.length ? Math.max(...counter.runners.map((a) => a.y * dir)) * dir + dir * BREAKAWAY : ball.y
  const lead = along(dir * Math.max((ball.y + dir * LEAD) * dir, front * dir))
  const trail = along(ball.y - dir * TRAIL)
  return dir < 0 ? [lead, trail] : [trail, lead]
}

export function createReferees(still) {
  const refs = SIDES.map((x) => ({ x, y: POOL.L / 2, walk: 0, moving: false, until: 0, since: 0 }))
  let last = null
  let time = 0

  // now: זמן אמת, לסימון ולאפקטים. clock: זמן המשחק, ולכן ההליכה מואצת ומושהית יחד איתו.
  function update(engine, fx, now, clock) {
    const dt = last === null ? 0 : Math.min(1.5, Math.max(0, clock - last))
    last = clock
    time = now
    const targets = refereeTargets(engine)
    for (const f of fx) {
      if (!CALLS.has(f.type)) continue
      // השופט הקרוב לאירוע עוצר ומסמן
      const gap = (r) => Math.hypot(r.x - f.x, r.y - f.y)
      const near = gap(refs[0]) <= gap(refs[1]) ? refs[0] : refs[1]
      near.since = now
      near.until = now + SIGNAL_SECONDS
    }
    refs.forEach((r, i) => {
      const gap = targets[i] - r.y
      const step = Math.min(Math.abs(gap), SPEED * dt, Math.abs(gap) * dt * EASE)
      // מסמנים בעמידה, אבל לא על חשבון המשחק: כשהוא מתרחק השופט ממשיך ללכת עם היד למעלה
      const free = now >= r.until || Math.abs(gap) > LAG
      r.moving = free && step > 0.004
      if (!r.moving) return
      r.y += Math.sign(gap) * step
      r.walk += step
    })
  }

  function draw(ctx, v) {
    for (const r of refs) drawReferee(ctx, v, r, time, still)
  }

  return { update, draw, refs }
}

// דמות עומדת. (0,0) בין הרגליים.
function drawReferee(ctx, v, r, now, still) {
  const signal = now < r.until
  const stride = r.moving && !still ? Math.sin(r.walk * 4.5) * 0.13 : 0
  ctx.save()
  ctx.translate(v.X(r.y), v.Y(r.x))
  ctx.scale(v.unit * SIZE, v.unit * SIZE)

  ctx.fillStyle = 'rgba(3, 28, 42, 0.35)'
  ctx.beginPath()
  ctx.ellipse(0, 0.04, 0.36, 0.13, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.lineCap = 'round'
  const limb = (x1, y1, x2, y2, width) => {
    for (const [style, extra] of [['#0b2c3f', 0.08], ['#ffffff', 0]]) {
      ctx.strokeStyle = style
      ctx.lineWidth = width + extra
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
    }
  }
  limb(-0.1, -0.55, -0.12 - stride, -0.05, 0.16)
  limb(0.1, -0.55, 0.12 + stride, -0.05, 0.16)
  limb(0, -0.92, 0, -0.58, 0.34) // חולצה
  limb(-0.2, -0.92, -0.3, -0.56, 0.12)
  // בסימון היד מורמת, אחרת היא לצד הגוף
  if (signal) limb(0.2, -0.95, 0.42, -1.45, 0.12)
  else limb(0.2, -0.92, 0.3, -0.56, 0.12)

  ctx.fillStyle = '#d99f78'
  ctx.strokeStyle = '#0b2c3f'
  ctx.lineWidth = 0.05
  ctx.beginPath()
  ctx.arc(0, -1.18, 0.17, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  // אפקט שריקה: שלוש קשתות קצרות ליד הראש
  if (signal) {
    const k = still ? 0.4 : (now - r.since) / SIGNAL_SECONDS
    ctx.strokeStyle = `rgba(255, 210, 63, ${1 - k})`
    ctx.lineWidth = 0.08
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.arc(-0.14, -1.15, 0.32 + i * 0.16 + k * 0.2, Math.PI * 0.85, Math.PI * 1.25)
      ctx.stroke()
    }
  }
  ctx.restore()
}
