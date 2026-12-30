const RADIUS = 0.66
const TAU = Math.PI * 2

const CAPS = {
  home: { fill: '#f7fbfd', shade: '#c3d3da', edge: '#8fa5b0', text: '#0b2230', ear: '#dfe9ed' },
  away: { fill: '#2a62dd', shade: '#143a9a', edge: '#0d2c78', text: '#ffffff', ear: '#1c4fc4' },
  keeper: { fill: '#e8414a', shade: '#a81c25', edge: '#7f1319', text: '#ffffff', ear: '#c92a33' },
}

const staminaColor = (v) => (v > 60 ? '#5be08f' : v > 35 ? '#ffd23f' : '#ff5a52')
const lerp = (a, b, k) => a + (b - a) * k

export function drawActors(ctx, v, engine, alpha, now) {
  const points = engine.agents.map((a) => {
    const X = v.X(lerp(a.py, a.y, alpha))
    const Y = v.Y(lerp(a.px, a.x, alpha))
    return { a, X, Y, X0: X, Y0: Y }
  })
  spread(points, VISIBLE_GAP * v.unit)
  points.sort((p, q) => p.Y - q.Y) // הקרובים למצלמה מעל הרחוקים
  for (const p of points) drawWake(ctx, v, p, now)
  for (const p of points) drawPlayer(ctx, v, p, engine, now)
  // הכדור צמוד למיקום המצויר של המחזיק
  const held = points.find((p) => p.a === engine.ball.holder)
  drawBall(ctx, v, engine.ball, alpha, held ? held.X - held.X0 : 0, held ? held.Y - held.Y0 : 0)
}

// הרחקה חזותית בלבד בין שחקנים צמודים, כדי שמספרי הכובעים יישארו קריאים
const VISIBLE_GAP = 1.5
function spread(points, gap) {
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const dx = points[j].X - points[i].X
        const dy = points[j].Y - points[i].Y
        const d = Math.sqrt(dx * dx + dy * dy)
        if (d >= gap || d < 0.1) continue
        const push = (gap - d) / 2 / d
        points[i].X -= dx * push
        points[i].Y -= dy * push
        points[j].X += dx * push
        points[j].Y += dy * push
      }
    }
  }
}

// שובל אדוות וקצף מאחורי שחקן שוחה מהר. מצויר במטרים על פני המים.
function drawWake(ctx, v, { a, X, Y }, now) {
  const speed = Math.sqrt(a.vx * a.vx + a.vy * a.vy)
  if (speed < 0.7) return
  const nx = -a.vy / speed
  const ny = a.vx / speed
  const angle = Math.atan2(ny, nx)
  const strength = Math.min(1, (speed - 0.7) / 1.1)
  ctx.save()
  ctx.translate(X, Y)
  ctx.scale(v.sx, v.sy)
  for (let i = 0; i < 4; i++) {
    const k = (i + ((now * 2.2 + a.phase) % 1)) / 4
    const dist = 0.5 + k * 2.2
    ctx.strokeStyle = `rgba(240, 253, 255, ${(1 - k) * 0.7 * strength})`
    ctx.lineWidth = 0.13 * (1 - k * 0.5)
    ctx.beginPath()
    ctx.arc(nx * dist, ny * dist, 0.35 + k * 0.8, angle - 0.95, angle + 0.95)
    ctx.stroke()
  }
  ctx.restore()
}

function circle(ctx, x, y, r) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
}

function drawPlayer(ctx, v, { a, X, Y }, engine, now) {
  const cap = a.slot === 'GK' ? CAPS.keeper : a.team === 0 ? CAPS.home : CAPS.away
  const excluded = a.state === 'excluded'
  const flat = v.sy / v.sx
  ctx.save()
  ctx.translate(X, Y)
  ctx.scale(v.unit, v.unit)

  // צל ואדוות מתחת לשחקן
  ctx.fillStyle = 'rgba(3, 40, 60, 0.3)'
  ctx.beginPath()
  ctx.ellipse(0.06, 0.34, RADIUS * 1.45, RADIUS * 1.45 * flat, 0, 0, TAU)
  ctx.fill()
  const bob = Math.sin(now * 2.1 + a.phase * 3)
  ctx.strokeStyle = `rgba(236, 251, 255, ${0.28 + bob * 0.1})`
  ctx.lineWidth = 0.07
  ctx.beginPath()
  ctx.ellipse(0, 0.3, 1.12 + bob * 0.06, (1.12 + bob * 0.06) * flat, 0, 0, TAU)
  ctx.stroke()
  // כתפיים מעל קו המים
  ctx.fillStyle = '#d99f78'
  ctx.beginPath()
  ctx.ellipse(0, 0.42, 0.78, 0.36, 0, 0, TAU)
  ctx.fill()

  if (engine.ball.holder === a) {
    ctx.strokeStyle = 'rgba(255, 210, 63, 0.95)'
    ctx.lineWidth = 0.15
    circle(ctx, 0, 0, RADIUS + 0.38)
    ctx.stroke()
  }

  // כובע עם מגני אוזניים
  ctx.lineWidth = 0.08
  ctx.strokeStyle = cap.edge
  ctx.fillStyle = cap.ear
  for (const side of [-1, 1]) {
    circle(ctx, side * RADIUS * 0.95, 0.12, 0.2)
    ctx.fill()
    ctx.stroke()
  }
  const dome = ctx.createRadialGradient(-0.2, -0.28, 0.08, 0, 0, RADIUS)
  dome.addColorStop(0, '#ffffff')
  dome.addColorStop(0.35, cap.fill)
  dome.addColorStop(1, cap.shade)
  ctx.fillStyle = a.team === 0 && a.slot !== 'GK' ? cap.fill : dome
  circle(ctx, 0, 0, RADIUS)
  ctx.fill()
  ctx.stroke()

  // טבעת הרעננות
  const ring = RADIUS + 0.14
  ctx.lineWidth = 0.15
  ctx.strokeStyle = 'rgba(4, 30, 44, 0.6)'
  circle(ctx, 0, 0, ring)
  ctx.stroke()
  ctx.strokeStyle = staminaColor(a.p.stamina)
  ctx.beginPath()
  ctx.arc(0, 0, ring, -Math.PI / 2, -Math.PI / 2 + TAU * (a.p.stamina / 100))
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.direction = 'ltr'
  ctx.font = '700 0.86px system-ui, sans-serif'
  if (cap.text === '#ffffff') {
    ctx.strokeStyle = cap.shade
    ctx.lineWidth = 0.16
    ctx.lineJoin = 'round'
    ctx.strokeText(String(a.p.number), 0, 0.05)
  }
  ctx.fillStyle = cap.text
  ctx.fillText(String(a.p.number), 0, 0.05)

  // C ליד הכובע של הקפטן
  if (engine.teams[a.team].captainId === a.p.id) {
    ctx.fillStyle = '#ffd23f'
    ctx.strokeStyle = '#071723'
    ctx.lineWidth = 0.07
    circle(ctx, 0.74, -0.62, 0.36)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#071723'
    ctx.font = '800 0.54px system-ui, sans-serif'
    ctx.fillText('C', 0.74, -0.59)
  }

  if (excluded) {
    const pulse = 0.5 + 0.5 * Math.sin(now * 6)
    ctx.strokeStyle = `rgba(255, 75, 69, ${0.55 + pulse * 0.45})`
    ctx.lineWidth = 0.2
    circle(ctx, 0, 0, RADIUS + 0.42 + pulse * 0.2)
    ctx.stroke()
    // ספירה לאחור מעל השחקן
    ctx.fillStyle = '#d92f36'
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 0.09
    ctx.beginPath()
    ctx.roundRect(-0.85, -2.35, 1.7, 1.2, 0.32)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.font = '700 0.95px system-ui, sans-serif'
    ctx.fillText(String(Math.ceil(a.timer)), 0, -1.72)
  }
  ctx.restore()
}

function drawBall(ctx, v, ball, alpha, dx, dy) {
  const x = lerp(ball.px, ball.x, alpha)
  const y = lerp(ball.py, ball.y, alpha)
  const z = ball.z
  const flat = v.sy / v.sx
  ctx.save()
  ctx.translate(v.X(y) + dx, v.Y(x) + dy)
  ctx.scale(v.unit, v.unit)
  ctx.fillStyle = `rgba(3, 30, 45, ${0.45 - Math.min(0.25, z * 0.1)})`
  ctx.beginPath()
  ctx.ellipse(0.08, 0.2, 0.36 + z * 0.06, (0.36 + z * 0.06) * flat, 0, 0, TAU)
  ctx.fill()
  ctx.translate(0, -z * 0.85)
  const r = 0.36 + z * 0.06
  const shade = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r)
  shade.addColorStop(0, '#fff6bf')
  shade.addColorStop(0.4, '#ffd92e')
  shade.addColorStop(1, '#e3a800')
  ctx.fillStyle = shade
  ctx.strokeStyle = '#7a4e00'
  ctx.lineWidth = 0.07
  circle(ctx, 0, 0, r)
  ctx.fill()
  ctx.stroke()
  ctx.lineWidth = 0.05
  ctx.beginPath()
  ctx.moveTo(-r, 0)
  ctx.quadraticCurveTo(0, r * 0.55, r, 0)
  ctx.moveTo(0, -r)
  ctx.quadraticCurveTo(r * 0.5, 0, 0, r)
  ctx.stroke()
  ctx.restore()
}
