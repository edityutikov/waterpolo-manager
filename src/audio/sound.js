// סאונד מסונתז ב-Web Audio, בלי קבצים. עובד אופליין.
const KEY = 'wpm-muted'
const MIN_GAP = { splash: 0.12, whistle: 0.5, crowd: 0.8, horn: 1, click: 0.04 } // שניות בין שני צלילים זהים

const readMuted = () => {
  try {
    return globalThis.localStorage?.getItem(KEY) === '1'
  } catch {
    return false
  }
}

let muted = readMuted()
let ctx = null
let master = null
let noise = null
const listeners = new Set()
const lastAt = {}

export const isMuted = () => muted

export function setMuted(next) {
  muted = next
  try {
    globalThis.localStorage?.setItem(KEY, next ? '1' : '0')
  } catch {
    // אין גישה לאחסון: ההשתקה תקפה עד סגירת הדף
  }
  if (master) master.gain.setTargetAtTime(next ? 0 : 0.8, ctx.currentTime, 0.01)
  for (const fn of listeners) fn()
}

export function subscribeMuted(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// נקרא מתוך מגע או מקש: רק אז הדפדפן מרשה להשמיע. ב-iOS גם אחרי שיחה או נעילה.
export function unlock() {
  const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext
  if (!Audio) return
  if (!ctx) {
    ctx = new Audio()
    const limiter = ctx.createDynamicsCompressor()
    master = ctx.createGain()
    master.gain.value = muted ? 0 : 0.8
    master.connect(limiter).connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {})
}

// מעטפת עוצמה: עלייה מהירה, החזקה ודעיכה
function envelope(t, { peak, attack = 0.01, hold = 0, release }) {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + attack)
  g.gain.setValueAtTime(peak, t + attack + hold)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release)
  g.connect(master)
  return { node: g, end: t + attack + hold + release + 0.02 }
}

function tone(t, type, freq, env, vibrato) {
  const { node, end } = envelope(t, env)
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.value = freq
  if (vibrato) {
    const lfo = ctx.createOscillator()
    const depth = ctx.createGain()
    lfo.frequency.value = vibrato.rate
    depth.gain.value = vibrato.depth
    lfo.connect(depth).connect(osc.frequency)
    lfo.start(t)
    lfo.stop(end)
  }
  osc.connect(node)
  osc.start(t)
  osc.stop(end)
}

function hiss(t, filterType, from, to, q, env) {
  const { node, end } = envelope(t, env)
  const src = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  src.buffer = noise
  src.loop = true
  filter.type = filterType
  filter.Q.value = q
  filter.frequency.setValueAtTime(from, t)
  filter.frequency.exponentialRampToValueAtTime(to, end)
  src.connect(filter).connect(node)
  src.start(t, Math.random() * 1.5)
  src.stop(end)
}

const SOUNDS = {
  whistle(t, { long = false }) {
    const env = { peak: 0.16, attack: 0.015, hold: long ? 0.55 : 0.2, release: 0.09 }
    const trill = { rate: 34, depth: 130 }
    tone(t, 'sine', 2850, env, trill)
    tone(t, 'triangle', 3120, { ...env, peak: 0.07 }, trill)
    hiss(t, 'bandpass', 3000, 2900, 3, { ...env, peak: 0.05 })
  },
  horn(t, { long = false }) {
    const env = { peak: 0.13, attack: 0.03, hold: long ? 0.9 : 0.35, release: 0.18 }
    for (const f of [208, 262, 311]) tone(t, 'sawtooth', f, { ...env, peak: 0.07 })
    tone(t, 'square', 104, env)
  },
  splash(t, { size = 0.6 }) {
    const loud = Math.min(0.3, 0.1 + size * 0.12)
    hiss(t, 'bandpass', 1900, 420, 0.8, { peak: loud, attack: 0.012, release: 0.22 + size * 0.2 })
    hiss(t + 0.05, 'highpass', 3200, 5200, 0.5, { peak: loud * 0.25, attack: 0.02, release: 0.2 })
  },
  // happy: תשואות מלאות לשער שלנו, רחש קצר לשער של היריב
  crowd(t, { happy = true }) {
    const env = happy ? { peak: 0.3, attack: 0.14, hold: 0.7, release: 1.3 } : { peak: 0.13, attack: 0.2, hold: 0.15, release: 0.8 }
    hiss(t, 'bandpass', happy ? 750 : 520, happy ? 1150 : 360, 0.9, env)
    if (!happy) return
    hiss(t, 'bandpass', 1700, 2300, 1.4, { ...env, peak: 0.12 })
    for (let i = 0; i < 22; i++) hiss(t + 0.15 + Math.random() * 1.6, 'bandpass', 1500, 1200, 1.5, { peak: 0.09, attack: 0.002, release: 0.05 })
  },
  click(t) {
    tone(t, 'sine', 880, { peak: 0.05, attack: 0.002, release: 0.045 })
  },
}

export function play(name, options = {}) {
  if (muted || !ctx || ctx.state !== 'running') return
  const t = ctx.currentTime
  if (t - (lastAt[name] ?? -9) < MIN_GAP[name]) return
  lastAt[name] = t
  SOUNDS[name](t, options)
}
