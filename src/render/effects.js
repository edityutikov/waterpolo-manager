const DURATION = { splash: 0.6, goal: 1.7, whistle: 0.7 }

// אפקטים קצרים בזמן אמת, מוזנים מתור engine.fx
export function createEffects() {
  let active = []

  function consume(engine, now) {
    for (const fx of engine.fx.splice(0)) active.push({ ...fx, start: now, spin: (fx.x * 7 + fx.y * 13) % 6.28 })
    active = active.filter((fx) => now - fx.start < DURATION[fx.type])
  }

  function draw(ctx, now, layer) {
    for (const fx of active) {
      const k = (now - fx.start) / DURATION[fx.type]
      if (layer === 'under') {
        if (fx.type !== 'whistle') ripples(ctx, fx, k)
      } else if (fx.type === 'whistle') {
        ctx.strokeStyle = `rgba(255, 75, 69, ${1 - k})`
        ctx.lineWidth = 0.16
        ctx.beginPath()
        ctx.arc(fx.x, fx.y, 0.8 + k * 2.4, 0, Math.PI * 2)
        ctx.stroke()
      } else {
        drops(ctx, fx, k)
        if (fx.type === 'goal') goalText(ctx, k)
      }
    }
  }

  return { consume, draw }
}

function ripples(ctx, fx, k) {
  for (let i = 0; i < 3; i++) {
    const r = Math.max(0, k - i * 0.14) * 3.2 * fx.size
    if (r <= 0) continue
    ctx.strokeStyle = `rgba(240, 252, 255, ${(1 - k) * 0.6})`
    ctx.lineWidth = 0.1
    ctx.beginPath()
    ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2)
    ctx.stroke()
  }
}

function drops(ctx, fx, k) {
  ctx.fillStyle = `rgba(255, 255, 255, ${(1 - k) * 0.9})`
  const count = fx.type === 'goal' ? 16 : 9
  for (let i = 0; i < count; i++) {
    const angle = fx.spin + (i / count) * Math.PI * 2
    const dist = (0.4 + ((i * 37) % 10) / 9) * k * 1.9 * fx.size
    const lift = Math.sin(Math.PI * k) * 0.7 * fx.size
    ctx.beginPath()
    ctx.arc(fx.x + Math.cos(angle) * dist, fx.y + Math.sin(angle) * dist * 0.8 - lift, 0.13 * (1 - k * 0.6), 0, Math.PI * 2)
    ctx.fill()
  }
}

function goalText(ctx, k) {
  const scale = k < 0.15 ? 0.6 + (k / 0.15) * 0.4 : 1
  ctx.save()
  ctx.globalAlpha = k > 0.75 ? (1 - k) * 4 : 1
  ctx.translate(10, 12.5)
  ctx.scale(scale, scale)
  ctx.font = '700 4.4px "Segoe UI", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.direction = 'rtl'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 0.7
  ctx.strokeStyle = '#06202f'
  ctx.strokeText('שער!', 0, 0)
  ctx.fillStyle = '#ffd23f'
  ctx.fillText('שער!', 0, 0)
  ctx.restore()
}
