import { MAN_DOWN } from '../data/labels.js'
import { withTactic } from './coachAI.js'
import { surname } from './commentary.js'
import { canPull } from './pullKeeper.js'
import { BEST_MAN_DOWN } from './rules.js'

// המלצות חיות של עוזר המאמן, רק לקבוצה של המשתמש. לפי זמן משחק (gameTime), בלי מספרים אקראיים.
// smart: כל סוגי ההמלצות. בלי זה רק שחקן שלך שעייף או על 2 עבירות.
export const TIP_LEVELS = [
  { max: 0, gap: Infinity, smart: false },
  { max: 2, gap: 300, smart: false },
  { max: 2, gap: 300, smart: false },
  { max: 4, gap: 180, smart: true },
  { max: 5, gap: 150, smart: true },
  { max: 5, gap: 150, smart: true },
]
export const TIP = {
  first: 120, // לא לפני שתי דקות של משחק
  seconds: 60, // זמן תצוגה בשניות משחק
  hold: 11, // ולפחות כמה שניות אמת, גם ב-x4
  lastMinute: 60,
  tired: 50,
}
const TEXT_LIMIT = 14 // שם ארוך מתקצר, כדי שהמשפט ייכנס בשורה אחת

export const createTips = (level = 0) => ({ level, muted: false, current: null, count: 0, nextAt: TIP.first, seen: new Set() })

const nameOf = (p) => {
  const name = surname(p)
  return name.length > TEXT_LIMIT ? `${name.slice(0, TEXT_LIMIT - 1)}…` : name
}
const marginOf = (m, team) => team.score - m.teams[1 - team.idx].score
const inWater = (m, teamIdx) => m.agents.filter((a) => a.team === teamIdx && a.slot !== 'GK' && a.state === 'play')
const still = (m, a, p) => a.p === p && a.state === 'play' && !a.subIn

// ---------- הסוגים. כל אחד מחזיר המלצה, או null. valid: האם היא עדיין רלוונטית. ----------

function pullTip(m, team) {
  const ok = () => canPull(m, team) && !team.pull && marginOf(m, team) >= -2
  return m.clock <= TIP.lastMinute && ok() ? { id: 'pull', text: 'דקה אחרונה ואנחנו בפיגור. לשלוף את השוער?', action: { type: 'pull' }, valid: ok } : null
}

function runTip(m, team) {
  const last = m.goals.slice(-3)
  if (last.length < 3 || last.some((g) => g.team === team.idx) || m.gameTime - last[2].at > 60) return null
  const stop = team.timeouts > 0 && !team.timeoutPending
  return {
    id: 'run',
    text: stop ? '3 שערים ברצף נגדנו. כדאי לקחת פסק זמן' : '3 שערים ברצף נגדנו. כדאי לדבר עם הקבוצה',
    action: stop ? { type: 'timeout' } : { type: 'tab', tab: 'talk' },
    valid: () => m.goals.at(-1).team !== team.idx && !team.timeoutPending,
  }
}

const tacticTip = (id, text, patch, valid) => ({ id, text, action: { type: 'tactics', patch }, valid })

// רצף ספיגות מאותו מקום: מהיתרון המספרי, מבחוץ או מהסנטר
function leakTip(m, team) {
  const against = m.goals.filter((g) => g.team !== team.idx)
  const recent = (list) => list.length > 0 && m.gameTime - list.at(-1).at <= 60
  const power = against.slice(-3).filter((g) => g.kind === 'power')
  const answer = BEST_MAN_DOWN[m.teams[1 - team.idx].tactics.manUp]
  if (power.length >= 2 && recent(power) && team.tactics.manDown !== answer) {
    return tacticTip('short', `היריבה מנצלת את ה-6 על 5. לעבור ל${MAN_DOWN.find((x) => x.id === answer).name}?`, { manDown: answer }, () => team.tactics.manDown !== answer)
  }
  const open = against.filter((g) => g.kind === 'open').slice(-4)
  const { defense } = team.tactics
  const far = open.filter((g) => g.far)
  if (far.length >= 3 && recent(far) && !defense.includes('press')) {
    return tacticTip('outside', 'היריבה כובשת שוב ושוב מבחוץ. לעלות ללחץ?', { defense: withTactic(defense, 'press') }, () => !team.tactics.defense.includes('press'))
  }
  const center = open.filter((g) => g.slot === 'CF')
  if (center.length >= 2 && recent(center) && !defense.includes('double')) {
    return tacticTip('center', 'הסנטר שלהם כובש ברצף. להוסיף שמירה כפולה?', { defense: withTactic(defense, 'double') }, () => !team.tactics.defense.includes('double'))
  }
  return null
}

// שחקן מפתח של היריבה על 2 עבירות: הסנטר ומי ששומר עליו, או אחד משלושת הטובים בסגל
function rivalTip(m, team, seen) {
  const rival = m.teams[1 - team.idx]
  const stars = new Set([...rival.roster].sort((a, b) => b.overall - a.overall).slice(0, 3))
  for (const a of inWater(m, rival.idx)) {
    const { p } = a
    const id = `rival:${p.id}`
    const plan = a.slot === 'CB' ? 'center' : 'drive'
    if (p.fouls !== 2 || seen.has(id) || team.tactics.attack.includes(plan) || !(a.slot === 'CB' || a.slot === 'CF' || stars.has(p))) continue
    const text = `${nameOf(p)} (מס׳ ${p.number}) שלהם על 2 עבירות. ${plan === 'center' ? 'לשחק לסנטר' : 'לתקוף בחיתוכים'}?`
    return tacticTip(id, text, { attack: withTactic(team.tactics.attack, plan) }, () => still(m, a, p) && p.fouls === 2 && !team.tactics.attack.includes(plan))
  }
  return null
}

function foulsTip(m, team, seen) {
  const a = inWater(m, team.idx).find(({ p, subIn }) => p.fouls === 2 && !subIn && !seen.has(`fouls:${p.id}`))
  if (!a) return null
  const { p } = a
  return { id: `fouls:${p.id}`, text: `${nameOf(p)} על 2 עבירות. להרגיע או להחליף?`, action: { type: 'calm', playerId: p.id }, valid: () => still(m, a, p) }
}

function tiredTip(m, team, seen) {
  const planned = new Set(team.pendingSubs.map((s) => s.outId))
  const list = inWater(m, team.idx).filter(({ p, subIn }) => p.stamina < TIP.tired && !subIn && !planned.has(p.id) && !seen.has(`tired:${p.id}`))
  const a = list.sort((x, y) => x.p.stamina - y.p.stamina)[0]
  if (!a || !((m.bestBench(team, a.slot)?.stamina ?? 0) > a.p.stamina + 15)) return null
  const { p } = a
  return { id: `tired:${p.id}`, text: `${nameOf(p)} עייף מאוד (${Math.round(p.stamina)}%). כדאי להחליף`, action: { type: 'tab', tab: 'subs' }, valid: () => still(m, a, p) && !team.pendingSubs.some((s) => s.outId === p.id) }
}

// ---------- ניהול ----------

function pick(m, team, tips) {
  const { smart, max, gap } = TIP_LEVELS[tips.level]
  const { seen } = tips
  const fresh = (tip) => (tip && !seen.has(tip.id) ? tip : null)
  if (smart) {
    const pull = fresh(pullTip(m, team))
    if (pull) return pull
    // לקראת הדקה האחרונה בפיגור 1-2 שומרים את המקום לתזכורת על השוער
    const diff = marginOf(m, team)
    if (m.quarter === 4 && m.clock <= TIP.lastMinute + gap && (diff === -1 || diff === -2)) return null
    if (tips.count >= max - 1) return null
    const tip = fresh(runTip(m, team)) ?? fresh(leakTip(m, team)) ?? rivalTip(m, team, seen)
    if (tip) return tip
  }
  return foulsTip(m, team, seen) ?? tiredTip(m, team, seen)
}

// פעם בשנייה של משחק חי
export function updateTips(m) {
  const { tips } = m
  const team = m.teams[m.userTeam]
  const { current } = tips
  if (current) {
    if (current.valid() && (m.gameTime < current.until || current.shown < TIP.hold)) return
    tips.current = null
  }
  const { max, gap } = TIP_LEVELS[tips.level]
  if (tips.muted || tips.count >= max || m.gameTime < tips.nextAt) return
  const tip = pick(m, team, tips)
  if (!tip) return
  tips.current = { ...tip, until: m.gameTime + TIP.seconds, shown: 0 }
  tips.count++
  tips.nextAt = m.gameTime + gap
  tips.seen.add(tip.id)
}

const calmReady = (m, playerId) => {
  const team = m.teams[m.userTeam]
  return m.gameTime >= team.talkReady && m.agentOf(playerId)?.state === 'play'
}

// מבצע את ההמלצה. מחזיר לשונית שצריך לפתוח, או null.
export function applyTip(m) {
  const { current } = m.tips
  if (!current) return null
  m.tips.current = null
  const { action } = current
  const idx = m.userTeam
  if (action.type === 'tab') return action.tab
  if (action.type === 'tactics') m.setTactics(idx, action.patch)
  else if (action.type === 'timeout') m.requestTimeout(idx)
  else if (action.type === 'pull') m.setPull(idx, true)
  else if (!m.talk(idx, 'calm', action.playerId)) return 'subs'
  return null
}

const TAB_LABELS = { subs: 'לחילופים', talk: 'לשיחה' }
export function tipView(m) {
  const { current, muted, level } = m.tips
  const label = (a) => (a.type === 'tab' ? TAB_LABELS[a.tab] : a.type === 'calm' ? (calmReady(m, a.playerId) ? 'הרגע' : TAB_LABELS.subs) : a.type === 'timeout' ? 'פסק זמן' : 'יישם')
  return { level, muted, current: current && { id: current.id, text: current.text, label: label(current.action) } }
}
