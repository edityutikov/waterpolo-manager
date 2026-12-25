import { POOL } from '../engine/rules.js'

const DURATION = { splash: 0.8, goal: 1.9, whistle: 0.7 }
const TAU = Math.PI * 2

// אפקטים קצרים בזמן אמת. still: בלי תנועה, למי שביקש להפחית אנימציות.
export function createEffects(still) {
  let active = []

  function consume(fx, now) {
    for (const f of fx) active.push({ ...f, start: now, spin: (f.x * 7 + f.y * 13) % TAU })
    active = active.filter((f) => now - f.start < DURATION[f.type])
  }

  const each = (now, paint) => {
    for (const f of active) paint(f, (now - f.start) / DURATION[f.type])
  }

  return {
    consume,
    drawUnder: (ctx, v, now) => each(now, (f, k) => f.type !== 'whistle' && ripples(ctx, v, f, k)),
    drawOver: (ctx, v, now) =>
      each(now, (f, k) => {
        if (f.type === 'whistle') return whistleRing(ctx, v, f, k)
        if (!still) drops(ctx, v, f, k)
        if (f.type === 'goal') goalText(ctx, v, k)
      }),
    // תנודה דועכת של הרשת בצד שבו הובקע השער
    netShake(y, now) {
      const goal = !still && active.find((f) => f.type === 'goal' && Math.abs(f.y - y) < POOL.L / 2)
      if (!goal) return 0
      const t = now - goal.start
      return Math.exp(-t * 2.6) * Math.cos(t * 15) * 0.75
    },
  }
}

function ripples(ctx, v, f, k) {
  const X = v.X(f.y)
  const Y = v.Y(f.x)
  // קצף במרכז
  ctx.fillStyle = `rgba(244, 253, 255, ${Math.max(0, 1 - k * 2.2) * 0.6})`
  ctx.beginPath()
  ctx.ellipse(X, Y, (0.4 + k) * f.size * v.sx, (0.4 + k) * f.size * v.sy, 0, 0, TAU)
  ctx.fill()
  for (let i = 0; i < 4; i++) {
    const r = Math.max(0, k - i * 0.13) * 3.6 * f.size
    if (r <= 0) continue
    ctx.strokeStyle = `rgba(240, 252, 255, ${(1 - k) * (0.75 - i * 0.13)})`
    ctx.lineWidth = v.unit * (0.16 - i * 0.025)
    ctx.beginPath()
    ctx.ellipse(X, Y, r * v.sx, r * v.sy, 0, 0, TAU)
    ctx.stroke()
  }
}

function drops(ctx, v, f, k) {
  const count = f.type === 'goal' ? 26 : 14
  for (let i = 0; i < count; i++) {
    const angle = f.spin + (i / count) * TAU
    const speed = 0.4 + ((i * 37) % 10) / 9
    const dist = speed * k * 2.1 * f.size
    const lift = Math.sin(Math.PI * Math.min(1, k * 1.15)) * (0.7 + ((i * 53) % 7) / 6) * f.size
    const r = v.unit * 0.17 * (1 - k * 0.6) * (0.7 + speed * 0.3)
    ctx.fillStyle = `rgba(255, 255, 255, ${(1 - k) * 0.95})`
    ctx.beginPath()
    ctx.arc(v.X(f.y + Math.cos(angle) * dist), v.Y(f.x + Math.sin(angle) * dist) - lift * v.unit, r, 0, TAU)
    ctx.fill()
  }
}

function whistleRing(ctx, v, f, k) {
  const r = 0.8 + k * 2.4
  ctx.strokeStyle = `rgba(255, 75, 69, ${1 - k})`
  ctx.lineWidth = v.unit * 0.18
  ctx.beginPath()
  ctx.ellipse(v.X(f.y), v.Y(f.x), r * v.sx, r * v.sy, 0, 0, TAU)
  ctx.stroke()
}

function goalText(ctx, v, k) {
  const scale = k < 0.12 ? 0.6 + (k / 0.12) * 0.4 : 1
  ctx.save()
  ctx.globalAlpha = k > 0.75 ? (1 - k) * 4 : 1
  ctx.translate(v.X(POOL.L / 2), v.Y(POOL.W / 2))
  ctx.scale(scale * v.unit, scale * v.unit)
  ctx.font = '700 4.6px "Segoe UI", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.direction = 'rtl'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 0.8
  ctx.strokeStyle = '#06202f'
  ctx.strokeText('שער!', 0, 0)
  ctx.fillStyle = '#ffd23f'
  ctx.fillText('שער!', 0, 0)
  ctx.restore()
}
