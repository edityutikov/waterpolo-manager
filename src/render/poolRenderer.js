import { DIST, POOL } from '../engine/rules.js'
import { drawActors } from './actorsRenderer.js'
import { createCausticsTile } from './caustics.js'
import { createEffects } from './effects.js'
import { COLORS, CONES, FLOATS, reentryBox } from './markings.js'
import { createProjection } from './projection.js'
import { createReferees } from './referees.js'

const GOAL_LEFT = (POOL.W - POOL.GOAL_W) / 2
const GOAL_DEPTH = 1.1
const GOAL_HEIGHT = 0.95
const B = POOL.BEHIND // המים נמשכים אל מאחורי קווי השער
const CAUSTIC_METERS = 9 // רוחב אריח האור במטרים

// תצוגת שידור לרוחב. קורא את מצב המנוע בלבד.
export function createPoolRenderer(canvas) {
  const ctx = canvas.getContext('2d')
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const effects = createEffects(still)
  const referees = createReferees(still)
  const light = [0.6, 23].map((t) => ctx.createPattern(createCausticsTile(t), 'repeat'))
  let view = null
  let dpr = 1
  let base = null

  function resize() {
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    view = createProjection(width, height)
    base = document.createElement('canvas')
    base.width = canvas.width
    base.height = canvas.height
    const b = base.getContext('2d')
    b.scale(dpr, dpr)
    drawBase(b, view)
  }

  // fx: האפקטים שהמנוע הוציא מאז הפריים הקודם
  function draw(engine, alpha, now, fx) {
    if (!view) resize()
    if (!view) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(base, 0, 0)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    drawWater(ctx, view, light, still ? 0 : now)
    drawLines(ctx, view, still ? 0 : now)
    drawExclusionZones(ctx, view, engine, still ? 0 : now)
    referees.update(engine, fx, now)
    effects.consume(fx, now)
    effects.drawUnder(ctx, view, now)
    drawActors(ctx, view, engine, alpha, still ? 0 : now)
    for (const y of [0, POOL.L]) drawGoal(ctx, view, y, effects.netShake(y, now))
    referees.draw(ctx, view)
    effects.drawOver(ctx, view, now)
  }

  return { resize, draw }
}

// מצייר במטרים על פני המים: ציר ראשון לאורך הבריכה (y), ציר שני לרוחבה מהשפה הרחוקה (W - x)
function onWater(ctx, v, paint) {
  ctx.save()
  ctx.translate(v.ox, v.oy)
  ctx.scale(v.sx, v.sy)
  paint()
  ctx.restore()
}

function drawBase(ctx, v) {
  const { L, W } = POOL
  // רצפת האולם
  const floor = ctx.createLinearGradient(0, 0, 0, v.height)
  floor.addColorStop(0, '#0c2434')
  floor.addColorStop(1, '#123548')
  ctx.fillStyle = floor
  ctx.fillRect(0, 0, v.width, v.height)

  onWater(ctx, v, () => {
    // משטח אריחים סביב הבריכה
    const x0 = -v.ox / v.sx
    const x1 = (v.width - v.ox) / v.sx
    const y0 = -v.oy / v.sy
    const y1 = (v.height - v.oy) / v.sy
    ctx.fillStyle = '#8fb0bd'
    ctx.fillRect(x0, -2.6, x1 - x0, W + 5.2)
    const tile = 0.62
    for (let i = Math.floor(x0 / tile); i * tile < x1; i++) {
      for (let j = Math.floor(Math.max(y0, -2.6) / tile); j * tile < Math.min(y1, W + 2.6); j++) {
        const shade = ((i * 73856093) ^ (j * 19349663)) & 7
        ctx.fillStyle = `rgba(${shade > 4 ? '255,255,255' : '8,44,62'}, ${0.03 + (shade % 4) * 0.022})`
        ctx.fillRect(i * tile + 0.03, j * tile + 0.03, tile - 0.06, tile - 0.06)
      }
    }
    // תעלת ניקוז ושפה
    ctx.fillStyle = '#3e6474'
    ctx.fillRect(-B - 0.25, -0.86, L + 2 * B + 0.5, W + 1.72)
    ctx.fillStyle = 'rgba(255,255,255,0.16)'
    for (let x = -B - 0.2; x < L + B + 0.2; x += 0.3) {
      ctx.fillRect(x, -0.82, 0.12, 0.2)
      ctx.fillRect(x, W + 0.62, 0.12, 0.2)
    }
    ctx.fillStyle = '#eef6f8'
    ctx.fillRect(-B - 0.1, -0.58, L + 2 * B + 0.2, W + 1.16)
    // אריחי קו המים
    for (let x = -B; x < L + B - 0.05; x += 0.5) {
      ctx.fillStyle = Math.round(x * 2) % 2 ? '#0f6f9c' : '#2a9cc4'
      ctx.fillRect(x, -0.36, 0.44, 0.24)
    }

    const water = ctx.createLinearGradient(0, 0, 0, W)
    water.addColorStop(0, '#0f86ad')
    water.addColorStop(0.45, '#17a0c6')
    water.addColorStop(1, '#23b3d4')
    ctx.fillStyle = water
    ctx.fillRect(-B, -0.14, L + 2 * B, W + 0.44)
    // צל הדופן הרחוקה
    const wall = ctx.createLinearGradient(0, -0.14, 0, 1.7)
    wall.addColorStop(0, 'rgba(3, 40, 66, 0.5)')
    wall.addColorStop(1, 'rgba(3, 40, 66, 0)')
    ctx.fillStyle = wall
    ctx.fillRect(-B, -0.14, L + 2 * B, 1.84)
    // פסי קרקעית
    ctx.fillStyle = 'rgba(4, 52, 84, 0.2)'
    for (let i = 1; i < 6; i++) ctx.fillRect(0.9, (W / 6) * i - 0.16, L - 1.8, 0.32)
  })
  drawDeckMarks(ctx, v)
}

// קונוסים על שתי השפות. הספרה 5 מבדילה את סימון הפנדל מסימון ה-2 מ'.
function drawDeckMarks(ctx, v) {
  const s = v.unit
  for (const { y, color, label } of CONES) {
    for (const x of [POOL.W + 1.25, -1.15]) {
      const X = v.X(y)
      const Y = v.Y(x)
      ctx.fillStyle = 'rgba(3, 28, 42, 0.35)'
      ctx.beginPath()
      ctx.ellipse(X, Y + s * 0.3, s * 0.42, s * 0.16, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = color
      ctx.strokeStyle = 'rgba(3, 28, 42, 0.55)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(X - s * 0.38, Y + s * 0.3)
      ctx.lineTo(X - s * (label ? 0.26 : 0.11), Y - s * 0.5)
      ctx.lineTo(X + s * (label ? 0.26 : 0.11), Y - s * 0.5)
      ctx.lineTo(X + s * 0.38, Y + s * 0.3)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      if (!label) continue
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.direction = 'ltr'
      ctx.font = `700 ${s * 0.8}px system-ui, sans-serif`
      ctx.fillText(label, X, Y - s * 0.06)
    }
  }
}

function drawWater(ctx, v, light, t) {
  const scale = CAUSTIC_METERS / 192
  onWater(ctx, v, () => {
    ctx.beginPath()
    ctx.rect(-B, -0.14, POOL.L + 2 * B, POOL.W + 0.44)
    ctx.clip()
    light.forEach((pattern, i) => {
      const dir = i ? -1 : 1
      const size = scale * (i ? 1.35 : 1)
      pattern.setTransform(new DOMMatrix([size, 0, 0, size, t * 0.32 * dir + Math.sin(t * 0.4) * 0.5, t * 0.17 * dir + i * 3]))
      ctx.globalAlpha = i ? 0.2 : 0.3
      ctx.fillStyle = pattern
      ctx.fillRect(-B, -0.14, POOL.L + 2 * B, POOL.W + 0.44)
    })
    // ברק רך שנע לאורך הבריכה
    const shine = ((t * 1.1) % (POOL.L + 16)) - 8
    const glow = ctx.createLinearGradient(shine - 5, 0, shine + 5, 4)
    glow.addColorStop(0, 'rgba(255,255,255,0)')
    glow.addColorStop(0.5, 'rgba(255,255,255,0.09)')
    glow.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.globalAlpha = 1
    ctx.fillStyle = glow
    ctx.fillRect(-B, -0.14, POOL.L + 2 * B, POOL.W + 0.44)
  })
}

function drawLines(ctx, v, t) {
  const cross = (y, color, width, dash) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width * v.unit
    ctx.setLineDash(dash.map((n) => n * v.unit))
    ctx.beginPath()
    ctx.moveTo(v.X(y), v.Y(POOL.W))
    ctx.lineTo(v.X(y), v.Y(0))
    ctx.stroke()
    ctx.setLineDash([])
  }
  cross(POOL.L / 2, 'rgba(255,255,255,0.5)', 0.09, [])
  for (const at of [(d) => d, (d) => POOL.L - d]) {
    cross(at(0), 'rgba(255,255,255,0.75)', 0.1, [])
    cross(at(DIST.two), 'rgba(255,75,69,0.8)', 0.1, [0.5, 0.35])
    cross(at(DIST.six), 'rgba(255,210,63,0.8)', 0.1, [0.5, 0.35])
    // נקודת הפנדל, בלי קו מלא שיצטופף עם קו ה-6 מ'
    ctx.fillStyle = COLORS.red
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.lineWidth = v.unit * 0.08
    ctx.beginPath()
    ctx.ellipse(v.X(at(DIST.penalty)), v.Y(POOL.W / 2), 0.24 * v.sx, 0.24 * v.sy, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  // חבלי מצופים לאורך השוליים: הצבע מסמן את המרחק מהשער
  for (const x of [POOL.W + 0.12, -0.12]) {
    ctx.strokeStyle = 'rgba(3, 44, 66, 0.5)'
    ctx.lineWidth = v.unit * 0.08
    ctx.beginPath()
    ctx.moveTo(v.X(0), v.Y(x))
    ctx.lineTo(v.X(POOL.L), v.Y(x))
    ctx.stroke()
  }
  drawFloats(ctx, v, t)
}

const ROPES = [POOL.W + 0.12, -0.12].flatMap((x) => FLOATS.map((f) => ({ ...f, x })))
const FLOAT_LAYERS = [...new Set(FLOATS.map((f) => f.color))].map((color) => [color, ROPES.filter((f) => f.color === color)])

// כל צבע במסלול אחד: 5 מילויים בפריים במקום 300
function drawFloats(ctx, v, t) {
  const r = v.unit * 0.21
  const layer = (style, list, dx, dy, radius) => {
    ctx.fillStyle = style
    ctx.beginPath()
    for (const { x, y, size } of list) {
      const X = v.X(y) + dx * size
      const Y = v.Y(x) + Math.sin(t * 1.6 + y * 0.9 + x) * v.unit * 0.05 + dy * size
      ctx.moveTo(X + radius * size, Y)
      ctx.arc(X, Y, radius * size, 0, Math.PI * 2)
    }
    ctx.fill()
  }
  layer('rgba(3, 44, 66, 0.35)', ROPES, 0, r * 0.45, r)
  // המצופים הגדולים (5 מ') אחרונים, מעל הצהובים שלידם
  for (const big of [false, true]) for (const [color, list] of FLOAT_LAYERS) layer(color, list.filter((f) => f.size > 1 === big), 0, 0, r)
  layer('rgba(255,255,255,0.55)', ROPES, -r * 0.3, -r * 0.35, r * 0.3)
}

// אזור ההרחקה בפינה הקרובה, מאחורי קו השער של הקבוצה. מופיע רק כשיש מורחק.
function drawExclusionZones(ctx, v, engine, t) {
  for (const team of engine.teams) {
    if (!engine.agents.some((a) => a.team === team.idx && a.state === 'excluded')) continue
    const { y0, y1, x0, x1 } = reentryBox(team)
    const pulse = 0.5 + 0.5 * Math.sin(t * 5)
    ctx.fillStyle = `rgba(255, 75, 69, ${0.22 + pulse * 0.16})`
    ctx.strokeStyle = `rgba(255, 120, 112, ${0.65 + pulse * 0.35})`
    ctx.lineWidth = v.unit * 0.12
    ctx.beginPath()
    ctx.roundRect(v.X(y0), v.Y(x1), (y1 - y0) * v.sx, (x1 - x0) * v.sy, v.unit * 0.25)
    ctx.fill()
    ctx.stroke()
  }
}

// שער עומד עם רשת. shake: עוצמת התנודה אחרי הבקעה, 0 במנוחה.
function drawGoal(ctx, v, y, shake) {
  const out = y === 0 ? -1 : 1
  const at = (x, depth, z) => [v.X(y + out * depth), v.Y(x, z)]
  const right = GOAL_LEFT + POOL.GOAL_W
  // נקודה ברשת: k=0 בקורה, k=1 בקצה האחורי על המים
  const net = (i, k) => {
    const x = GOAL_LEFT + (POOL.GOAL_W * i) / 12
    const belly = Math.sin((Math.PI * i) / 12) * Math.sin(Math.PI * Math.min(1, k * 0.8 + 0.1))
    return at(x, GOAL_DEPTH * Math.sqrt(k) + belly * (0.12 + shake), GOAL_HEIGHT * (1 - k * k) + belly * shake * 0.35)
  }
  const path = (points) => {
    ctx.beginPath()
    points.forEach(([X, Y], i) => (i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y)))
  }

  path([at(GOAL_LEFT, 0, 0), at(GOAL_LEFT, GOAL_DEPTH, 0), at(right, GOAL_DEPTH, 0), at(right, 0, 0)])
  ctx.fillStyle = 'rgba(2, 34, 54, 0.4)'
  ctx.fill()

  ctx.strokeStyle = 'rgba(255,255,255,0.62)'
  ctx.lineWidth = Math.max(0.7, v.unit * 0.045)
  for (let i = 0; i <= 12; i++) {
    path([0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => net(i, k)))
    ctx.stroke()
  }
  for (const k of [0.2, 0.4, 0.6, 0.8, 1]) {
    path(Array.from({ length: 13 }, (_, i) => net(i, k)))
    ctx.stroke()
  }

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const frame = [at(GOAL_LEFT, 0, 0), at(GOAL_LEFT, 0, GOAL_HEIGHT), at(right, 0, GOAL_HEIGHT), at(right, 0, 0)]
  path(frame)
  ctx.strokeStyle = 'rgba(4, 34, 52, 0.55)'
  ctx.lineWidth = v.unit * 0.34
  ctx.stroke()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = v.unit * 0.22
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
}
