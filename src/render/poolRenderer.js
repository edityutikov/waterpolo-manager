import { POOL } from '../engine/rules.js'
import { drawActors } from './actorsRenderer.js'
import { createEffects } from './effects.js'

const MARGIN_X = 0.9
const MARGIN_Y = 1.7
const GOAL_LEFT = (POOL.W - POOL.GOAL_W) / 2
const GOAL_DEPTH = 1.1

// הבריכה לאורך: x לרוחב המסך, y לגובה. קורא את מצב המנוע בלבד.
export function createPoolRenderer(canvas) {
  const ctx = canvas.getContext('2d')
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const effects = createEffects()
  let view = null
  let base = null

  function resize() {
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    const s = Math.min(width / (POOL.W + MARGIN_X * 2), height / (POOL.L + MARGIN_Y * 2))
    view = { s, dpr, ox: (width - POOL.W * s) / 2, oy: (height - POOL.L * s) / 2, width, height }
    base = document.createElement('canvas')
    base.width = canvas.width
    base.height = canvas.height
    const b = base.getContext('2d')
    b.scale(dpr, dpr)
    drawBase(b, view)
  }

  function draw(engine, alpha, now) {
    if (!view) resize()
    if (!view) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(base, 0, 0)
    ctx.setTransform(view.dpr * view.s, 0, 0, view.dpr * view.s, view.dpr * view.ox, view.dpr * view.oy)
    drawWater(ctx, still ? 0 : now)
    drawLines(ctx)
    effects.consume(engine, now)
    effects.draw(ctx, now, 'under')
    drawActors(ctx, engine, alpha, now)
    effects.draw(ctx, now, 'over')
  }

  return { resize, draw }
}

function drawBase(ctx, { s, ox, oy, width, height }) {
  ctx.fillStyle = '#0a1c29'
  ctx.fillRect(0, 0, width, height)
  ctx.translate(ox, oy)
  ctx.scale(s, s)
  // שפת הבריכה
  ctx.fillStyle = '#c9d9de'
  ctx.fillRect(-0.5, -1.45, POOL.W + 1, POOL.L + 2.9)
  const water = ctx.createLinearGradient(0, 0, 0, POOL.L)
  water.addColorStop(0, '#1592b8')
  water.addColorStop(0.5, '#1ba6c9')
  water.addColorStop(1, '#1592b8')
  ctx.fillStyle = water
  ctx.fillRect(-0.2, -1.2, POOL.W + 0.4, POOL.L + 2.4)
  // פסי קרקעית
  ctx.fillStyle = 'rgba(6, 60, 92, 0.16)'
  for (let i = 1; i < 6; i++) ctx.fillRect((POOL.W / 6) * i - 0.16, 0.8, 0.32, POOL.L - 1.6)
}

function drawWater(ctx, t) {
  ctx.lineWidth = 0.07
  for (let i = 0; i < 16; i++) {
    const y0 = (i + 0.5) * (POOL.L / 16)
    ctx.strokeStyle = `rgba(214, 246, 255, ${0.09 + 0.05 * Math.sin(t * 0.7 + i * 1.9)})`
    ctx.beginPath()
    for (let x = 0; x <= POOL.W; x += 1) {
      const y = y0 + Math.sin(x * 0.75 + t * 0.9 + i * 2.1) * 0.26 + Math.sin(x * 0.33 - t * 0.55 + i) * 0.3
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
}

function line(ctx, y, color, width, dash) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.setLineDash(dash)
  ctx.beginPath()
  ctx.moveTo(0, y)
  ctx.lineTo(POOL.W, y)
  ctx.stroke()
  ctx.setLineDash([])
}

const ropeColor = (y) => {
  const d = Math.min(y, POOL.L - y)
  return d < 2 ? '#ff4b45' : d < 5 ? '#ffd23f' : '#f2fbff'
}

function drawLines(ctx) {
  line(ctx, POOL.L / 2, 'rgba(255,255,255,0.55)', 0.08, [])
  for (const flip of [false, true]) {
    const at = (d) => (flip ? POOL.L - d : d)
    line(ctx, at(0), 'rgba(255,255,255,0.8)', 0.09, [])
    line(ctx, at(2), 'rgba(255,75,69,0.9)', 0.1, [0.5, 0.3])
    line(ctx, at(5), 'rgba(255,210,63,0.9)', 0.1, [0.5, 0.3])
    drawGoal(ctx, flip)
  }
  // חבלי צד: צבע המצופים מסמן את המרחק מהשער
  for (const x of [-0.2, POOL.W + 0.2]) {
    for (let y = 0.25; y < POOL.L; y += 0.5) {
      ctx.fillStyle = ropeColor(y)
      ctx.beginPath()
      ctx.arc(x, y, 0.17, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

function drawGoal(ctx, flip) {
  const y = flip ? POOL.L : 0
  const back = flip ? GOAL_DEPTH : -GOAL_DEPTH
  ctx.fillStyle = 'rgba(4, 32, 48, 0.45)'
  ctx.fillRect(GOAL_LEFT, Math.min(y, y + back), POOL.GOAL_W, GOAL_DEPTH)
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.lineWidth = 0.04
  ctx.beginPath()
  for (let i = 0; i <= 10; i++) {
    const x = GOAL_LEFT + (POOL.GOAL_W / 10) * i
    ctx.moveTo(x, y)
    ctx.lineTo(x, y + back)
  }
  for (let i = 1; i <= 3; i++) {
    ctx.moveTo(GOAL_LEFT, y + (back / 3) * i)
    ctx.lineTo(GOAL_LEFT + POOL.GOAL_W, y + (back / 3) * i)
  }
  ctx.stroke()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 0.2
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(GOAL_LEFT, y + back * 0.35)
  ctx.lineTo(GOAL_LEFT, y)
  ctx.lineTo(GOAL_LEFT + POOL.GOAL_W, y)
  ctx.lineTo(GOAL_LEFT + POOL.GOAL_W, y + back * 0.35)
  ctx.stroke()
  ctx.lineCap = 'butt'
}
