const RADIUS = 0.66

const CAPS = {
  home: { fill: '#f7fbfd', edge: '#aebfc8', text: '#0b2230' },
  away: { fill: '#1c4fc4', edge: '#0d2c78', text: '#ffffff' },
  keeper: { fill: '#d92f36', edge: '#7f1319', text: '#ffffff' },
}

const staminaColor = (v) => (v > 60 ? '#5be08f' : v > 35 ? '#ffd23f' : '#ff5a52')
const lerp = (a, b, k) => a + (b - a) * k

export function drawActors(ctx, engine, alpha, now) {
  const points = engine.agents.map((a) => ({ a, x: lerp(a.px, a.x, alpha), y: lerp(a.py, a.y, alpha) }))
  spread(points)
  for (const p of points) drawWake(ctx, p, now)
  for (const p of points) drawPlayer(ctx, p, engine, now)
  // הכדור צמוד למיקום המצויר של המחזיק
  const held = points.find((p) => p.a === engine.ball.holder)
  const shift = held ? { x: held.x - lerp(held.a.px, held.a.x, alpha), y: held.y - lerp(held.a.py, held.a.y, alpha) } : { x: 0, y: 0 }
  drawBall(ctx, engine.ball, alpha, shift)
}

// הרחקה חזותית בלבד בין שחקנים צמודים, כדי שמספרי הכובעים יישארו קריאים
const VISIBLE_GAP = 1.5
function spread(points) {
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const dx = points[j].x - points[i].x
        const dy = points[j].y - points[i].y
        const d = Math.sqrt(dx * dx + dy * dy)
        if (d >= VISIBLE_GAP || d < 0.01) continue
        const push = (VISIBLE_GAP - d) / 2 / d
        points[i].x -= dx * push
        points[i].y -= dy * push
        points[j].x += dx * push
        points[j].y += dy * push
      }
    }
  }
}

// שובל אדוות מאחורי שחקן שוחה מהר
function drawWake(ctx, { a, x, y }, now) {
  const speed = Math.sqrt(a.vx * a.vx + a.vy * a.vy)
  if (speed < 0.9) return
  const nx = -a.vx / speed
  const ny = -a.vy / speed
  const angle = Math.atan2(ny, nx)
  const strength = Math.min(1, (speed - 0.9) / 1.1)
  for (let i = 0; i < 3; i++) {
    const k = (i + ((now * 2.2 + a.phase) % 1)) / 3
    const dist = 0.5 + k * 1.7
    ctx.strokeStyle = `rgba(235, 251, 255, ${(1 - k) * 0.55 * strength})`
    ctx.lineWidth = 0.1
    ctx.beginPath()
    ctx.arc(x + nx * dist, y + ny * dist, 0.35 + k * 0.6, angle - 0.95, angle + 0.95)
    ctx.stroke()
  }
}

function drawPlayer(ctx, { a, x, y }, engine, now) {
  const cap = a.slot === 'GK' ? CAPS.keeper : a.team === 0 ? CAPS.home : CAPS.away
  const excluded = a.state === 'excluded'
  ctx.globalAlpha = excluded ? 0.85 : 1

  // צל ואדווה מתחת לשחקן
  ctx.fillStyle = 'rgba(3, 40, 60, 0.28)'
  ctx.beginPath()
  ctx.ellipse(x + 0.08, y + 0.16, RADIUS * 1.18, RADIUS * 1.08, 0, 0, Math.PI * 2)
  ctx.fill()

  if (engine.ball.holder === a) {
    ctx.strokeStyle = 'rgba(255, 210, 63, 0.95)'
    ctx.lineWidth = 0.13
    ctx.beginPath()
    ctx.arc(x, y, RADIUS + 0.36, 0, Math.PI * 2)
    ctx.stroke()
  }

  ctx.fillStyle = cap.fill
  ctx.strokeStyle = cap.edge
  ctx.lineWidth = 0.09
  ctx.beginPath()
  ctx.arc(x, y, RADIUS, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  // טבעת כושר
  const ring = RADIUS + 0.15
  ctx.lineWidth = 0.14
  ctx.strokeStyle = 'rgba(4, 30, 44, 0.55)'
  ctx.beginPath()
  ctx.arc(x, y, ring, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = staminaColor(a.p.stamina)
  ctx.beginPath()
  ctx.arc(x, y, ring, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (a.p.stamina / 100))
  ctx.stroke()

  ctx.fillStyle = cap.text
  ctx.font = '700 0.82px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.direction = 'ltr'
  ctx.fillText(String(a.p.number), x, y + 0.05)
  ctx.globalAlpha = 1

  if (excluded) {
    const pulse = 0.5 + 0.5 * Math.sin(now * 6)
    ctx.strokeStyle = `rgba(255, 75, 69, ${0.5 + pulse * 0.5})`
    ctx.lineWidth = 0.16
    ctx.beginPath()
    ctx.arc(x, y, RADIUS + 0.4 + pulse * 0.18, 0, Math.PI * 2)
    ctx.stroke()
    // ספירה לאחור צמודה לשחקן, בתוך גבולות הבריכה
    const tx = x + (x < 10 ? 1.9 : -1.9)
    ctx.fillStyle = '#d92f36'
    ctx.beginPath()
    ctx.roundRect(tx - 0.75, y - 0.55, 1.5, 1.1, 0.3)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.font = '700 0.85px system-ui, sans-serif'
    ctx.fillText(String(Math.ceil(a.timer)), tx, y + 0.05)
  }
}

function drawBall(ctx, ball, alpha, shift) {
  const x = lerp(ball.px, ball.x, alpha) + shift.x
  const y = lerp(ball.py, ball.y, alpha) + shift.y
  const z = ball.z
  ctx.fillStyle = `rgba(3, 30, 45, ${0.42 - Math.min(0.22, z * 0.08)})`
  ctx.beginPath()
  ctx.ellipse(x + 0.12 + z * 0.35, y + 0.16 + z * 0.5, 0.32 + z * 0.05, 0.26 + z * 0.05, 0, 0, Math.PI * 2)
  ctx.fill()
  const r = 0.34 + z * 0.1
  ctx.fillStyle = '#ffd92e'
  ctx.strokeStyle = '#8a5a00'
  ctx.lineWidth = 0.07
  ctx.beginPath()
  ctx.arc(x, y - z * 0.25, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, y - z * 0.25, r, 0.5, 2.4)
  ctx.arc(x, y - z * 0.25, r * 0.35, 2.4, 0.5, true)
  ctx.stroke()
}
