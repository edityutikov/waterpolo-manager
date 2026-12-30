import { SLOTS, positionFit } from '../data/positions.js'
import { TALKS } from '../data/talks.js'
import { DEFAULT_TACTICS, ZONES, droppedSlots } from '../data/tactics.js'
import { freshFactor, injuryFactor, sharpFactor } from '../world/condition.js'
import { clamp, createRng } from '../world/rng.js'
import { runCoachAI, watchManUp } from './coachAI.js'
import { describe } from './commentary.js'
import { DOUBT_FORM } from '../world/squads.js'
import { HAND } from '../data/hands.js'
import { bodyOf } from '../data/physique.js'
import { decide, goalChance, isFouledOut, passSuccess, shotOutcome } from './decisions.js'
import { fieldAdvantage, hyp, isActive, keeperUp, manAdvantage, moveAgents, nearestOpponent, placeRestart, startLinePosition, toWorld, updateTargets } from './movement.js'
import { bestOrder, enterShooters, legalOrder, orderSize, penaltyChance, penaltyTakers, saveLevel, shootoutKeepers, shootoutPool, shotLevel } from './penalties.js'
import { canPull, emptyChance, emptyOutcome, sendHome, settlePull, tryEmptyNet, updateExposed } from './pullKeeper.js'
import { ATTACK, CONTACT, DEAD_TIME, DEFENSE, DIST, DROP, DT, NO_DRILLS, POOL, RULES, SHOOTING, TURNOVERS, blend, matchup, shootoutDecided } from './rules.js'
import { lobEdge, passing, quickRelease } from './skills.js'
import { BENCH_RECOVERY, maxSpeed, recover } from './stamina.js'
import { NEUTRAL_MIND, TALK, aiTalk, deliverTalk, moodOf, refreshMind } from './talks.js'
import { applyTip, createTips, tipView, updateTips } from './tips.js'
import { counterTargets, decideCounter, openCounter } from './transition.js'

// תכונות המשחק: מי ששובץ בספק חלש יותר, ועוזר המאמן מוסיף קור רוח
function matchAttrs({ attrs, injury }, composure) {
  if (!injury && !composure) return attrs
  const next = Object.fromEntries(Object.entries(attrs).map(([key, v]) => [key, injury ? v * DOUBT_FORM : v]))
  return { ...next, composure: Math.min(99, next.composure + composure) }
}
const TALK_IDS = new Set(TALKS.map((t) => t.id))
const isOut = (p) => isFouledOut(p) || p.hurt

// seconds: זמן במים בשניות שעון משחק, בלי עצירות, ספסל והרחקה.
// drawn: הרחקות ופנדלים שסחט. turnovers: כדורים שעברו ליריב בגללו, בלי זריקות.
// saves ו-conceded: רק מזריקות למסגרת, ורק לשוער שעמד בשער. פנדלים של הכרעה לא נספרים.
const newStats = () => ({ goals: 0, shots: 0, assists: 0, drawn: 0, steals: 0, blocks: 0, turnovers: 0, saves: 0, conceded: 0, seconds: 0 })

/**
 * מנוע המשחק. לא מכיר React, DOM או Canvas.
 * phase: swimoff | live | whistle | goal | penalty | timeout | break | shootout | finished
 * big: משחק גביע, אירופה או פלייאוף. מאמן המחשב מהמר בו מוקדם יותר.
 * knockout: תיקו בתום 4 רבעים מוכרע בפנדלים
 * awaiting: 'break' | 'timeout' | 'penalty' | 'shootout' | null - המתנה להחלטת המאמן (רק כשיש userTeam)
 * autoPenalty: בחירת הזורק בפנדל של המשתמש אוטומטית, בלי לעצור
 */
export class MatchEngine {
  constructor({ home, away, seed, userTeam = null, knockout = false, big = false }) {
    this.big = big
    this.knockout = knockout
    this.shootout = null
    this.rng = createRng(seed)
    this.talkRng = createRng(seed ^ 0x9e3779b9)
    this.hurtRng = createRng(seed ^ 0x3c6ef372)
    this.coachRng = createRng(seed ^ 0x51ed270b)
    this.autoPenalty = false
    this.gameTime = 0 // שניות משחק מתחילת המשחק, בלי עצירות
    this.restart = false // הכדור אצל השוער בקו האמצע, אחרי פסק זמן
    this.hurt = [] // מי שיצא מהמשחק בפציעת מגע
    this.userTeam = userTeam
    this.quarter = 1
    this.clock = RULES.QUARTER_SECONDS
    this.shotClock = RULES.SHOT_CLOCK
    this.time = 0
    this.possession = null
    this.awaiting = null
    this.events = []
    this.goals = [] // יומן השערים, להמלצות העוזר: { team, slot, far, kind, at }
    this.tips = createTips(userTeam === null ? 0 : [home, away][userTeam].assistant)
    this.fx = []
    this.lastPasser = null
    this.penalty = null
    this.counter = null // מתפרצת פעילה, ראה transition.js
    this.sprinters = []
    this.coachTimer = 0
    this.driveTimer = 0
    this.ball = { x: 10, y: 12.5, px: 10, py: 12.5, z: 0, vx: 0, vy: 0, mode: 'dead', holder: null, flight: null, decisionT: 0, protectedUntil: 0, only: null }

    this.teams = [home, away].map((t, idx) => ({
      idx,
      club: t.club,
      dir: idx === 0 ? -1 : 1, // -1: תוקפת למעלה (y=0)
      score: 0,
      quarters: [0, 0, 0, 0],
      tactics: { ...DEFAULT_TACTICS, ...t.tactics },
      baseTactics: { ...t.tactics },
      timeouts: RULES.TIMEOUTS,
      timeoutPending: false,
      pull: false, // המאמן שלף את השוער
      exposed: false, // השוער רחוק והשער ריק
      setPlay: null,
      nextSetPlay: null,
      watch: { manUp: { id: null, n: 0, quarter: 0 }, manDown: { id: null, n: 0, quarter: 0 } }, // מה מאמן המחשב ראה, ומתי הגיב
      pendingSubs: [],
      captainId: t.captainId ?? null,
      lead: 0, // המנהיגות של הקפטן כשהוא במים, 0-1
      talkReady: 0, // מתי מותר לדבר שוב במשחק החי, לפי gameTime
      spoken: { team: false, solo: false }, // מה כבר נאמר בעצירה הנוכחית
      lastTalk: null,
      powerplay: t.powerplay ?? 50, // רמת אימון 0-100, 50 = ממוצע
      mandown: t.mandown ?? 50,
      cohesion: t.cohesion ?? 50,
      zonal: t.zonal ?? 50,
      drills: { ...NO_DRILLS, ...t.drills }, // התקפה, הגנה ומשחק סנטר
      drain: t.drain ?? 1,
      hurtable: t.hurtable ?? new Set(), // ריק: בלי פציעות מגע (כיול ובדיקות)
      isAI: idx !== userTeam,
      lockTactics: t.lockTactics ?? false, // לכיול: המאמן האוטומטי לא משנה טקטיקה
      stats: { shots: 0, powerPlays: 0, powerGoals: 0, steals: 0, counters: 0, counterGoals: 0, penalties: 0, penaltyGoals: 0, emptyGoals: 0 },
      roster: t.players.map((p) => ({
        id: p.id,
        name: p.name,
        number: p.number,
        position: p.position,
        overall: p.overall,
        age: p.age,
        hand: p.hand,
        ...bodyOf(p),
        attrs: matchAttrs(p, t.composure ?? 0),
        stamina: p.stamina,
        sharpness: p.sharpness,
        morale: p.morale,
        experience: p.experience,
        leadership: p.leadership,
        mental: 0,
        mood: 0, // שיחות שעבדו פחות שיחות שנכשלו
        talks: { team: null, solo: null },
        mind: NEUTRAL_MIND,
        fouls: 0,
        hurt: false,
        doubt: Boolean(p.injury), // שובץ למרות שהוא בספק
        stats: newStats(),
      })),
    }))
    this.applyTactics()

    this.agents = this.teams.flatMap((team, i) =>
      SLOTS.map((slot, k) => {
        const p = team.roster.find((x) => x.id === [home, away][i].lineup.starters[slot])
        const pos = startLinePosition(team, slot)
        return {
          key: `${i}-${slot}`, team: i, slot, p, state: 'play', timer: 0, subIn: null,
          x: pos.x, y: pos.y, px: pos.x, py: pos.y, vx: 0, vy: 0, tx: pos.x, ty: pos.y,
          pace: 0.5, driveUntil: 0, phase: k * 1.7 + i * 0.8, phaseIndex: Math.max(0, k - 1),
        }
      }),
    )
    refreshMind(this)
    this.startQuarter()
  }

  // ---------- לולאה ----------

  step() {
    if (this.awaiting || this.phase === 'finished') return
    for (const a of this.agents) {
      a.px = a.x
      a.py = a.y
    }
    this.ball.px = this.ball.x
    this.ball.py = this.ball.y
    this.time += DT

    if (this.phase === 'live' || this.phase === 'swimoff') this.tickLive()
    else {
      this.timer -= DT
      if (this.timer <= 0) this.endDeadPhase()
    }
    if (this.awaiting || this.phase === 'finished') return

    updateTargets(this)
    counterTargets(this)
    moveAgents(this, DT)
    updateExposed(this)
    this.updateRoster()
    this.updateBall()
  }

  tickLive() {
    const tick = Math.min(DT, this.clock)
    this.clock -= tick
    const second = Math.floor(this.gameTime)
    this.gameTime += tick
    if (Math.floor(this.gameTime) > second) {
      refreshMind(this, 1)
      if (this.tips.level) updateTips(this)
    }
    for (const a of this.agents) if (isActive(a)) a.p.stats.seconds += tick
    const inShot = this.ball.mode === 'shot'
    if (this.clock <= 0 && !inShot) return this.endQuarter()

    for (const a of this.agents) if (a.state === 'excluded') a.timer = Math.max(0, a.timer - DT)

    const inWater = new Set(this.agents.map((a) => a.p))
    for (const team of this.teams) {
      for (const p of team.roster) if (!inWater.has(p)) recover(p, BENCH_RECOVERY * DT)
      if (team.setPlay?.type === 'powerplay') {
        const on = fieldAdvantage(this, team.idx) > 0
        if (on) team.setPlay.active = true
        else if (team.setPlay.active) team.setPlay = null
      }
    }

    if (this.phase !== 'live') return
    if (!inShot && this.possession !== null) {
      this.shotClock = Math.max(0, this.shotClock - DT)
      if (this.shotClock <= 0 && this.ball.mode !== 'loose') return this.shotClockViolation()
    }

    this.coachTimer -= DT
    if (this.coachTimer <= 0) {
      this.coachTimer = 6
      for (const team of this.teams) if (team.isAI) runCoachAI(this, team)
    }
    this.driveTimer -= DT
    if (this.driveTimer <= 0) {
      this.driveTimer = 1
      this.startDrives()
    }
    for (const team of this.teams) this.tryTimeout(team)
  }

  // חיתוך לכיוון השער בלי כדור
  startDrives() {
    if (this.possession === null || manAdvantage(this, this.possession) > 0) return
    for (const a of this.agents) {
      if (a.team !== this.possession || a === this.ball.holder || !['LD', 'RD', 'CB'].includes(a.slot)) continue
      if (this.time > a.driveUntil + 4 && this.rng.chance(0.09 * this.teams[a.team].att.drives)) a.driveUntil = this.time + 2.6
    }
  }

  endDeadPhase() {
    if (this.phase === 'whistle') this.phase = 'live'
    else if (this.phase === 'penalty') this.readyPenalty()
    else if (this.phase === 'shootout') {
      if (this.shootout.started) this.nextShootoutShot()
      else if (this.userTeam !== null) this.awaiting = 'shootout'
      else this.beginShootout()
    }
    else if (this.phase === 'goal') {
      if (this.clock <= 0) this.endQuarter()
      else this.restartAfterGoal()
    } else if (this.phase === 'timeout') {
      if (this.timeoutTeam === this.userTeam) this.awaiting = 'timeout'
      else this.finishTimeout(this.teams[this.timeoutTeam].nextSetPlay)
    } else if (this.phase === 'break') {
      if (this.userTeam !== null) this.awaiting = 'break'
      else this.startQuarter()
    }
  }

  // המאמן ממשיך. choice: תרגיל אחרי פסק זמן, מזהה הזורק בפנדל, או { order, keeper } בדו-קרב. null = ברירת המחדל.
  resume(choice = null) {
    const reason = this.awaiting
    this.awaiting = null
    if (reason === 'break') this.startQuarter()
    else if (reason === 'timeout') this.finishTimeout(choice)
    else if (reason === 'penalty') this.choosePenalty(choice)
    else if (reason === 'shootout') this.beginShootout(choice)
  }

  // ---------- רבעים ----------

  startQuarter() {
    this.clock = RULES.QUARTER_SECONDS
    this.shotClock = RULES.SHOT_CLOCK
    this.possession = null
    this.phase = 'swimoff'
    Object.assign(this.ball, { x: 10, y: POOL.L / 2, px: 10, py: POOL.L / 2, z: 0, mode: 'dead', holder: null, lostBy: null, only: null })
    this.sprinters = this.teams.map((team) =>
      this.agents
        .filter((a) => a.team === team.idx && a.slot !== 'GK' && isActive(a))
        .sort((a, b) => maxSpeed(b) - maxSpeed(a))[0],
    )
    this.say('start')
  }

  endQuarter() {
    this.tips.current = null
    this.counter = null
    const last = this.quarter >= RULES.QUARTERS
    if (last && this.knockout && this.teams[0].score === this.teams[1].score) return this.startShootout()
    this.say(last ? 'final' : 'quarterEnd')
    this.addFx('whistle', 10, 12.5)
    this.ball.mode = 'dead'
    this.ball.holder = null
    this.possession = null
    if (last) {
      this.phase = 'finished'
      return
    }
    for (const a of this.agents) if (a.state === 'excluded') a.timer = 0
    for (const team of this.teams) {
      team.setPlay = null
      for (const p of team.roster) recover(p, this.quarter === 2 ? 9 : 5)
      if (this.quarter === 2) team.dir *= -1 // החלפת צדדים במחצית
    }
    this.quarter++
    this.clock = RULES.QUARTER_SECONDS
    this.shotClock = RULES.SHOT_CLOCK
    this.phase = 'break'
    this.timer = DEAD_TIME.break
    this.applyPendingSubs()
    this.openTalks()
  }

  // ---------- פנדלים להכרעה ----------

  startShootout() {
    this.tips.current = null
    for (const team of this.teams) team.pull = false
    this.ball.mode = 'dead'
    this.ball.holder = null
    this.possession = null
    this.shootout = { shots: [[], []], goals: [0, 0], turn: this.rng.chance(0.5) ? 0 : 1, started: false, order: [[], []] }
    for (const a of this.agents) if (a.state === 'excluded') a.timer = 0
    for (const team of this.teams) team.setPlay = null
    this.applyPendingSubs()
    this.phase = 'shootout'
    this.timer = DEAD_TIME.shootout
    this.say('shootoutStart')
  }

  // הסדר נקבע לפני הזריקה הראשונה ולא משתנה. choice: הבחירה של המשתמש, { order, keeper }.
  beginShootout(choice = null) {
    const s = this.shootout
    s.started = true
    for (const team of this.teams) {
      const picked = legalOrder(team, team.idx === this.userTeam ? choice : null)
      s.order[team.idx] = picked.order
      enterShooters(this, team, picked)
    }
    refreshMind(this)
    this.nextShootoutShot()
  }

  // חמשת הזורקים לפי הסדר, וגם במוות פתאומי: אותם חמישה, באותו סדר
  nextShootoutShot() {
    const s = this.shootout
    const order = s.order[s.turn]
    this.penalty = { shooter: this.agentOf(order[s.shots[s.turn].length % order.length]), wait: 0 }
    Object.assign(this.ball, { mode: 'held', holder: this.penalty.shooter, flight: null })
    this.phase = 'penalty'
    this.timer = DEAD_TIME.shootout
  }

  landShootoutShot(f) {
    const s = this.shootout
    const team = f.by.team
    const scored = f.outcome === 'goal'
    s.shots[team].push(scored)
    if (scored) s.goals[team]++
    this.addFx(scored ? 'goal' : 'splash', this.ball.x, this.ball.y, scored ? 1.6 : 0.9, team)
    this.say(scored ? 'shootoutGoal' : 'shootoutMiss', { player: f.by.p, team })
    this.ball.mode = 'dead'
    this.ball.holder = null
    if (shootoutDecided(s.shots, s.goals)) {
      this.say('shootoutEnd', { team: s.goals[0] > s.goals[1] ? 0 : 1 })
      this.phase = 'finished'
      return
    }
    s.turn = 1 - team
    this.phase = 'shootout'
    this.timer = 2
  }

  // ---------- כדור ----------

  updateBall() {
    const b = this.ball
    if (this.phase === 'swimoff') {
      const first = this.sprinters.find((a) => a && hyp(a.x - b.x, a.y - b.y) < 0.8)
      if (first) {
        this.phase = 'live'
        this.gain(first)
        this.say('swimoff', { player: first.p, team: first.team })
      }
      return
    }
    if (b.mode === 'held') {
      const h = b.holder
      const dir = this.teams[h.team].dir
      b.x += (h.x + 0.35 - b.x) * 0.5
      b.y += (h.y + dir * 0.45 - b.y) * 0.5
      b.z = 0
      if (this.phase !== 'live') return
      b.decisionT -= DT
      if (b.decisionT > 0) return
      if (this.restart) return this.restartPass(h)
      if (tryEmptyNet(this, h)) return
      if (this.counter?.team === h.team) decideCounter(this, h)
      else decide(this, h)
    } else if (b.mode === 'pass' || b.mode === 'shot') {
      const f = b.flight
      f.t += DT
      const k = Math.min(1, f.t / f.duration)
      const to = f.target ?? f.to
      b.x = f.from.x + (to.x - f.from.x) * k
      b.y = f.from.y + (to.y - f.from.y) * k
      b.z = Math.sin(Math.PI * k) * f.height
      if (k >= 1) {
        b.z = 0
        if (b.mode === 'pass') this.landPass(f)
        else this.landShot(f)
      }
    } else if (b.mode === 'loose') {
      b.x = clamp(b.x + b.vx * DT, 0.4, POOL.W - 0.4)
      b.y = clamp(b.y + b.vy * DT, 0.4, POOL.L - 0.4)
      b.vx *= 0.88
      b.vy *= 0.88
      let best = null
      let dist = 0.85
      for (const a of this.agents) {
        if (b.only === 1 - a.team) continue
        const d = hyp(a.x - b.x, a.y - b.y)
        if (isActive(a) && d < dist) {
          dist = d
          best = a
        }
      }
      if (best) this.gain(best, { rebound: b.reboundTeam === best.team, cause: b.cause })
    }
  }

  // שחקן מקבל שליטה בכדור. cause: הסיבה לחילוף ההחזקה, כשהיא יכולה לפתוח מתפרצת.
  gain(agent, { rebound = false, cause = null } = {}) {
    const b = this.ball
    this.restart = false
    b.mode = 'held'
    b.holder = agent
    b.flight = null
    b.reboundTeam = null
    b.cause = null
    b.only = null
    if (b.lostBy && b.lostBy.team !== agent.team) b.lostBy.p.stats.turnovers++
    b.lostBy = null
    b.mustPass = false
    b.decisionT = (0.45 + this.rng.next() * 0.45) * (quickRelease(agent) ? HAND.release : 1)
    if (agent.team !== this.possession) {
      const team = this.teams[agent.team]
      const other = this.teams[1 - agent.team]
      this.possession = agent.team
      this.shotClock = RULES.SHOT_CLOCK
      this.lastPasser = null
      b.protectedUntil = this.time + 0.8
      // הקבוצה חזרה להחזקה: המורחק שלה רשאי להיכנס
      for (const a of this.agents) if (a.team === agent.team && a.state === 'excluded') a.timer = 0
      if (other.setPlay?.active) other.setPlay = null
      if (team.setPlay && team.setPlay.type !== 'powerplay') team.setPlay.active = true
      this.counter = null
      if (cause) openCounter(this, agent, cause)
    } else if (rebound) {
      this.shotClock = Math.max(this.shotClock, RULES.SHOT_CLOCK_SECOND)
      this.lastPasser = null
    }
  }

  // חטיפה מידי המחזיק
  stealFrom(def, holder) {
    def.p.stats.steals++
    holder.p.stats.turnovers++
    this.say('steal', { player: def.p, other: holder.p, team: def.team })
    this.addFx('splash', def.x, def.y, 0.5)
    this.gain(def, { cause: 'steal' })
  }

  // lostBy: המוסר של מסירה שלא הגיעה. אם היריב יגיע אליה ראשון, זה איבוד שלו.
  setLoose(x, y, vx, vy, reboundTeam = null, cause = null, lostBy = null) {
    this.counter = null
    Object.assign(this.ball, { lostBy, cause, only: null, mode: 'loose', holder: null, flight: null, x, y, vx, vy, z: 0, reboundTeam })
  }

  fly(mode, from, flight) {
    const b = this.ball
    b.mode = mode
    b.holder = null
    b.flight = { from: { x: b.x, y: b.y }, t: 0, team: from.team, by: from, ...flight }
  }

  startPass(from, to, success) {
    const dist = hyp(from.x - to.x, from.y - to.y)
    const flight = { duration: 0.4 + dist / 9, height: 0.5 + dist * 0.12, receiver: to, target: to }
    if (!this.rng.chance(success)) {
      const near = nearestOpponent(this, to)
      if (near.agent && near.dist < 4 && this.rng.chance(TURNOVERS.intercept)) {
        flight.target = near.agent
        flight.interceptor = near.agent
      } else {
        flight.target = null
        flight.to = {
          x: clamp(to.x + this.rng.range(-2.5, 2.5), 0.5, POOL.W - 0.5),
          y: clamp(to.y + this.rng.range(-2.5, 2.5), 0.5, POOL.L - 0.5),
        }
      }
    }
    this.fly('pass', from, flight)
  }

  landPass(f) {
    if (f.interceptor && isActive(f.interceptor)) {
      f.interceptor.p.stats.steals++
      f.by.p.stats.turnovers++
      this.say('intercept', { player: f.interceptor.p, other: f.by.p, team: f.interceptor.team })
      this.gain(f.interceptor, { cause: 'steal' })
    } else if (f.target === f.receiver && isActive(f.receiver)) {
      this.gain(f.receiver)
      this.lastPasser = f.by
    } else this.setLoose(this.ball.x, this.ball.y, 0, 0, null, null, f.by)
  }

  startShot(shooter, q, { isPenalty = false, direct = false, counter = null } = {}) {
    const team = this.teams[shooter.team]
    const rng = this.rng
    const goalY = team.dir < 0 ? 0 : POOL.L
    const keeper = this.agents.find((a) => a.team !== shooter.team && a.slot === 'GK')
    const blocker = nearestOpponent(this, shooter).agent
    const empty = !isPenalty && this.teams[keeper.team].exposed
    const lob = !empty && !isPenalty && !counter && rng.chance(SHOOTING.lobRate)
    const chance = lob ? clamp(q * Math.exp(lobEdge(shooter, keeper) * SHOOTING.lob), 0.02, 0.88) : q
    const outcome = empty ? emptyOutcome(this, shooter, Math.max(q, emptyChance(this, shooter))) : shotOutcome(this, shooter, chance, { isPenalty, lob })
    const sign = rng.chance(0.5) ? 1 : -1
    const to = {
      goal: { x: 10 + sign * rng.range(0.35, 1.3), y: goalY + team.dir * 0.6 },
      save: { x: keeper.x + sign * 0.5, y: keeper.y },
      rebound: { x: keeper.x + sign * 0.6, y: keeper.y },
      corner: { x: keeper.x + sign * 0.8, y: keeper.y },
      miss: { x: 10 + sign * rng.range(1.9, 3.4), y: goalY + team.dir * 0.5 },
      post: { x: 10 + sign * 1.5, y: goalY },
      block: { x: (shooter.x + blocker.x) / 2, y: (shooter.y + blocker.y) / 2 },
    }[outcome]
    const dist = hyp(shooter.x - to.x, shooter.y - to.y)
    this.counter = null
    shooter.p.stats.shots++
    team.stats.shots++
    this.addFx('splash', shooter.x, shooter.y, 0.6)
    this.fly('shot', shooter, {
      to, outcome, keeper, blocker, isPenalty, lob, direct, counter, empty,
      far: Math.abs(shooter.y - goalY) > DIST.six,
      powerPlay: !isPenalty && fieldAdvantage(this, shooter.team) > 0,
      seven: !isPenalty && keeperUp(this, shooter.team),
      assist: isPenalty ? null : this.lastPasser,
      duration: lob ? 0.7 + dist / 7 : 0.25 + dist / 13,
      height: lob ? 2.4 : empty && dist > 9 ? 1.6 : 0.5,
    })
  }

  landShot(f) {
    if (this.shootout) return this.landShootoutShot(f)
    const { by, keeper, blocker, outcome } = f
    const def = 1 - by.team
    const b = this.ball
    if (outcome === 'goal') return this.scoreGoal(f)
    this.addFx('splash', b.x, b.y, 0.9)
    const back = -this.teams[by.team].dir
    const scatter = () => [this.rng.range(-4, 4), back * this.rng.range(3, 8)]
    if (outcome === 'save' || outcome === 'rebound' || outcome === 'corner') {
      keeper.p.stats.saves++
      this.say(f.isPenalty ? 'penaltySave' : f.counter ? 'counterSave' : outcome, { player: keeper.p, other: by.p, team: def })
      if (outcome === 'save') this.gain(keeper, { cause: 'save' })
      else if (outcome === 'rebound') this.setLoose(b.x, keeper.y + back * 0.9, ...scatter(), by.team)
      else this.giveCorner(by.team, b.x)
    } else if (outcome === 'miss' && f.empty) {
      // אין שוער שיאסוף: כדור שער, והמגן הקרוב שוחה אליו
      this.say('emptyMiss', { player: by.p, team: by.team })
      this.setLoose(b.x, clamp(b.y, 0.6, POOL.L - 0.6), 0, 0)
      this.ball.only = def
    } else if (outcome === 'miss') {
      this.say('miss', { player: by.p, team: by.team })
      this.gain(keeper)
    } else if (outcome === 'post') {
      this.say('post', { player: by.p, team: by.team })
      this.setLoose(b.x, clamp(b.y + back * 0.9, 0.5, POOL.L - 0.5), ...scatter(), by.team)
    } else {
      blocker.p.stats.blocks++
      this.say('block', { player: blocker.p, other: by.p, team: def })
      this.setLoose(b.x, b.y, this.rng.range(-5, 5), this.rng.range(-5, 5), by.team, 'block')
      this.tryHurt(blocker, 'hurtBlock', CONTACT.block)
    }
  }

  giveCorner(teamIdx, x) {
    const slotSide = this.agents
      .filter((a) => a.team === teamIdx && isActive(a) && a.slot !== 'GK')
      .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))
    const team = this.teams[teamIdx]
    const goalY = team.dir < 0 ? 0 : POOL.L
    const taker = slotSide.sort((a, b) => Math.abs(a.y - goalY) - Math.abs(b.y - goalY))[0]
    this.gain(taker, { rebound: true })
    this.ball.protectedUntil = this.time + 1.5
  }

  scoreGoal(f) {
    const team = this.teams[f.by.team]
    team.score++
    team.quarters[this.quarter - 1]++
    f.by.p.stats.goals++
    if (f.empty) team.stats.emptyGoals++ // לא נזקף לשוער שלא היה בשער
    else f.keeper.p.stats.conceded++
    if (f.isPenalty) team.stats.penaltyGoals++
    const assist = f.assist && f.assist !== f.by ? f.assist : null
    if (assist) assist.p.stats.assists++
    if (f.powerPlay) team.stats.powerGoals++
    if (f.counter) team.stats.counterGoals++
    this.goals.push({ team: team.idx, slot: f.by.slot, far: f.far, kind: f.isPenalty ? 'penalty' : f.empty ? 'empty' : f.counter ? 'counter' : f.powerPlay ? 'power' : 'open', at: this.gameTime })
    const type = f.isPenalty ? 'goalPenalty' : f.empty ? 'goalEmpty' : f.counter ? 'goalCounter' : f.powerPlay ? 'goalPower' : f.seven ? 'goalSeven' : f.far ? 'goalFar' : assist ? 'goalAssist' : 'goal'
    this.say(type, { player: f.by.p, other: assist?.p, team: team.idx })
    this.addFx('goal', this.ball.x, this.ball.y, 1.6, team.idx)
    f.by.p.morale = Math.min(100, f.by.p.morale + 2)
    settlePull(this)

    for (const a of this.agents) if (a.state === 'excluded') a.timer = 0 // שער מחזיר את המורחק
    this.ball.mode = 'dead'
    this.ball.holder = null
    this.restartTeam = 1 - team.idx
    this.possession = null
    if (team.setPlay?.active) team.setPlay = null
    this.phase = 'goal'
    this.timer = DEAD_TIME.goal
    this.applyPendingSubs()
  }

  restartAfterGoal() {
    const mine = this.agents.filter((a) => a.team === this.restartTeam && isActive(a) && a.slot !== 'GK')
    const starter = mine.find((a) => a.slot === 'CB') ?? mine[0]
    this.phase = 'live'
    Object.assign(this.ball, { x: starter.x, y: starter.y, px: starter.x, py: starter.y })
    this.gain(starter)
  }

  shotClockViolation() {
    const team = this.possession
    this.say('shotClock', { team })
    const late = this.ball.holder ?? this.ball.flight?.by
    if (late) late.p.stats.turnovers++
    this.addFx('whistle', this.ball.x, this.ball.y)
    const from = this.ball
    const taker = this.agents
      .filter((a) => a.team !== team && isActive(a))
      .sort((a, b) => hyp(a.x - from.x, a.y - from.y) - hyp(b.x - from.x, b.y - from.y))[0]
    this.gain(taker)
    this.whistle()
  }

  whistle() {
    this.counter = null
    this.phase = 'whistle'
    this.timer = DEAD_TIME.whistle
  }

  // ---------- עבירות ----------

  callExclusion(def, victim) {
    def.p.fouls++
    victim.p.stats.drawn++
    const team = this.teams[def.team]
    this.teams[victim.team].stats.powerPlays++
    watchManUp(this, victim.team)
    def.state = 'excluded'
    def.timer = RULES.EXCLUSION_SECONDS
    this.say('exclusion', { player: def.p, team: def.team, count: def.p.fouls })
    this.addFx('whistle', def.x, def.y)
    if (isFouledOut(def.p)) {
      this.say('foulOut', { player: def.p, team: def.team })
      def.subIn ??= this.bestBench(team, def.slot)
    }
    this.shotClock = Math.max(this.shotClock, RULES.SHOT_CLOCK_SECOND)
    this.ball.protectedUntil = this.time + 2.2
    this.whistle()
    this.tryHurt(victim, 'hurtDuel', CONTACT.foul)
  }

  // פציעת מגע מאלצת חילוף מיידי במחליף הטוב ביותר. עד אחת לקבוצה במשחק, ורק כשיש מי שייכנס.
  tryHurt(agent, line, chance) {
    const team = this.teams[agent.team]
    const { p } = agent
    if (!this.hurtRng.chance(chance * injuryFactor(p.stamina)) || agent.slot === 'GK' || !team.hurtable.has(p.id)) return
    const fresh = agent.subIn ?? this.bestBench(team, agent.slot)
    if (!fresh) return
    p.hurt = true
    team.hurtable = new Set()
    this.hurt.push(p.id)
    this.replace(agent, fresh)
    this.say(line, { player: p, other: fresh, team: agent.team }) // אחרי הודעת החילוף, כדי שתהיה הכותרת
    team.pendingSubs = team.pendingSubs.filter((s) => s.outId !== p.id)
  }

  callPenalty(def, victim) {
    this.counter = null
    def.p.fouls++
    victim.p.stats.drawn++
    this.teams[victim.team].stats.penalties++
    this.say('penalty', { player: def.p, team: def.team })
    this.addFx('whistle', def.x, def.y)
    if (isFouledOut(def.p)) {
      this.say('foulOut', { player: def.p, team: def.team })
      const fresh = def.subIn ?? this.bestBench(this.teams[def.team], def.slot)
      if (fresh) this.replace(def, fresh)
      else this.agents = this.agents.filter((a) => a !== def)
    }
    const shooter = this.agentOf(penaltyTakers(this, victim.team)[0].id)
    this.penalty = { shooter, wait: 0 }
    Object.assign(this.ball, { mode: 'held', holder: shooter, flight: null })
    this.phase = 'penalty'
    this.timer = DEAD_TIME.penalty
    if (victim.team === this.userTeam && !this.autoPenalty) this.awaiting = 'penalty'
  }

  setAutoPenalty(on) {
    this.autoPenalty = on
  }

  // הזורק שהמאמן בחר, מתוך מי שבמים. בלי בחירה נשאר הזורק הטוב ביותר.
  choosePenalty(playerId) {
    if (!penaltyTakers(this, this.userTeam).some((p) => p.id === playerId)) return
    this.penalty.shooter = this.agentOf(playerId)
    this.ball.holder = this.penalty.shooter
  }

  // זורקים רק כשהזורק התייצב על קו 5 המטר
  readyPenalty() {
    const { shooter } = this.penalty
    if (hyp(shooter.x - shooter.tx, shooter.y - shooter.ty) > 0.7) {
      if (this.penalty.wait++ < 25) {
        this.timer = 0.2
        return
      }
      Object.assign(shooter, { x: shooter.tx, y: shooter.ty })
    }
    this.shootPenalty()
  }

  shootPenalty() {
    const { shooter } = this.penalty
    const keeper = this.agents.find((a) => a.team !== shooter.team && a.slot === 'GK')
    const q = penaltyChance(shooter.p, keeper.p, this.teams[shooter.team].lead)
    if (this.shootout) {
      this.phase = 'shootout'
      this.timer = Infinity // עד שהכדור נוחת
    } else this.phase = 'live'
    sendHome(this, this.teams[keeper.team])
    this.startShot(shooter, q, { isPenalty: true })
    this.penalty = null
  }

  // ---------- שליפת שוער ----------

  // ביטול אפשרי תמיד. false = אי אפשר לשלוף עכשיו.
  setPull(teamIdx, on) {
    const team = this.teams[teamIdx]
    if (team.pull === on || (on && !canPull(this, team))) return false
    team.pull = on
    this.say(on ? 'pullOn' : 'pullOff', { player: this.agents.find((a) => a.team === teamIdx && a.slot === 'GK').p, team: teamIdx })
    return true
  }

  // ---------- המלצות העוזר ----------

  applyTip = () => applyTip(this)

  dismissTip() {
    this.tips.current = null
  }

  muteTips(on) {
    this.tips.muted = on
    if (on) this.tips.current = null
  }

  // כמה זמן אמת ההמלצה כבר על המסך. נקרא מלולאת התצוגה, רק כשהמשחק רץ.
  showTip(seconds) {
    if (this.tips.current) this.tips.current.shown += seconds
  }

  // ---------- פסקי זמן ----------

  requestTimeout(teamIdx) {
    const team = this.teams[teamIdx]
    if (this.shootout || team.timeouts <= 0 || team.timeoutPending || this.phase === 'finished') return false
    team.timeoutPending = true
    return true
  }

  cancelTimeout(teamIdx) {
    this.teams[teamIdx].timeoutPending = false
  }

  // פסק זמן ניתן רק לקבוצה שמחזיקה בכדור
  tryTimeout(team) {
    if (!team.timeoutPending || this.phase !== 'live') return
    if (this.possession !== team.idx || this.ball.mode !== 'held') return
    team.timeoutPending = false
    team.timeouts--
    this.counter = null
    this.tips.current = null
    this.timeoutTeam = team.idx
    this.phase = 'timeout'
    this.timer = DEAD_TIME.timeout
    for (const p of team.roster) {
      recover(p, 6)
      p.morale = Math.min(100, p.morale + 4)
    }
    for (const p of this.teams[1 - team.idx].roster) recover(p, 3)
    this.say('timeout', { team: team.idx })
    this.addFx('whistle', this.ball.x, this.ball.y)
    this.applyPendingSubs()
    // הכדור עובר לשוער, שעולה לקו האמצע. השעונים נשארים בדיוק איפה שעצרו.
    this.restart = true
    this.ball.holder = this.agents.find((a) => a.team === team.idx && a.slot === 'GK')
    this.openTalks()
  }

  finishTimeout(setPlay) {
    const team = this.teams[this.timeoutTeam]
    if (setPlay) team.setPlay = { type: setPlay, active: setPlay !== 'powerplay' }
    team.nextSetPlay = null
    placeRestart(this)
    this.phase = 'live'
    this.ball.decisionT = 0.4
  }

  // מסירת הפתיחה: השוער מוציא לשחקן החוץ הפנוי ביותר, וחוזר לשער (keeperTarget)
  restartPass(keeper) {
    this.restart = false
    const mates = this.agents.filter((a) => a.team === keeper.team && isActive(a) && a.slot !== 'GK')
    const outside = manAdvantage(this, keeper.team) > 0 ? ['LD', 'RD'] : ['LD', 'RD', 'CB']
    const list = mates.filter((a) => outside.includes(a.slot))
    const open = (a) => nearestOpponent(this, a).dist + passing(a) / 100
    const to = (list.length ? list : mates).reduce((best, a) => (open(a) > open(best) ? a : best))
    this.ball.protectedUntil = this.time + 2.5
    this.startPass(keeper, to, clamp(Math.max(passSuccess(this, keeper, to), 0.985), 0.96, 0.998))
  }

  // ---------- שיחות מאמן ----------

  // עצירה חדשה: אפשר לדבר שוב. מאמן המחשב מדבר מיד.
  openTalks() {
    for (const team of this.teams) {
      team.spoken = { team: false, solo: false }
      team.lastTalk = null
      if (team.isAI) aiTalk(this, team)
    }
  }

  isTalkStop = () => this.awaiting === 'break' || this.awaiting === 'timeout'

  // מסר לכל הקבוצה, או לשחקן אחד שבמים. false = אי אפשר עכשיו.
  talk(teamIdx, id, playerId = null) {
    const team = this.teams[teamIdx]
    const slot = playerId ? 'solo' : 'team'
    const stop = this.isTalkStop()
    if (this.phase === 'finished' || this.shootout || !TALK_IDS.has(id)) return false
    if (stop ? team.spoken[slot] : this.gameTime < team.talkReady) return false
    const agent = playerId && this.agentOf(playerId)
    if (playerId && (agent?.team !== teamIdx || agent.state === 'excluded')) return false
    const { tone, counts } = deliverTalk(this, team, id, playerId, stop ? TALK.stop : TALK.live)
    team.spoken[slot] = true
    team.talkReady = this.gameTime + TALK.cooldown
    team.lastTalk = { id, tone, counts, playerId }
    const type = `${playerId ? 'solo' : 'talk'}${{ good: 'Good', meh: 'Meh', bad: 'Bad' }[tone]}`
    this.say(type, { team: teamIdx, player: agent?.p, talk: id })
    return true
  }

  // ---------- חילופים ----------

  agentOf = (playerId) => this.agents.find((a) => a.p.id === playerId)

  bench(team) {
    return team.roster.filter((p) => !isOut(p) && !this.agentOf(p.id))
  }

  bestBench(team, slot) {
    const planned = new Set([
      ...team.pendingSubs.map((s) => s.inId),
      ...this.agents.filter((a) => a.subIn).map((a) => a.subIn.id),
    ])
    const score = (p) => p.overall * positionFit(p.position, slot) * freshFactor(p.stamina) * sharpFactor(p.sharpness) * (p.fouls === 2 ? 0.93 : 1)
    return this.bench(team).filter((p) => !planned.has(p.id) && positionFit(p.position, slot) > 0).sort((a, b) => score(b) - score(a))[0] ?? null
  }

  // mode: 'stoppage' = בעצירה הבאה, 'fly' = תוך כדי משחק דרך אזור החילופים
  requestSub(teamIdx, outId, inId, mode = 'stoppage') {
    const team = this.teams[teamIdx]
    const agent = this.agentOf(outId)
    const incoming = this.bench(team).find((p) => p.id === inId)
    if (this.shootout?.started) return false // הסדר והשוער ננעלו
    if (!agent || agent.team !== teamIdx || !incoming || this.phase === 'finished') return false
    if (positionFit(incoming.position, agent.slot) === 0) return false
    // תכנון קודם של אחד מהשניים מתבטל
    this.cancelSub(teamIdx, outId)
    for (const a of this.agents) if (a.subIn?.id === inId) this.cancelSub(teamIdx, a.p.id)
    team.pendingSubs = team.pendingSubs.filter((s) => s.inId !== inId)

    if (agent.state === 'excluded') agent.subIn = incoming // נכנס בתום ההרחקה
    else if (this.isStoppage()) this.replace(agent, incoming)
    else if (mode === 'fly' && agent.slot !== 'GK') agent.subIn = incoming
    else team.pendingSubs.push({ outId, inId })
    return true
  }

  cancelSub(teamIdx, outId) {
    const team = this.teams[teamIdx]
    team.pendingSubs = team.pendingSubs.filter((s) => s.outId !== outId)
    const agent = this.agentOf(outId)
    if (agent?.subIn && !isFouledOut(agent.p)) {
      agent.subIn = null
      if (agent.state === 'leaving') agent.state = 'play'
    }
  }

  isStoppage = () => ['goal', 'break', 'timeout'].includes(this.phase) || Boolean(this.shootout)

  applyPendingSubs() {
    for (const team of this.teams) {
      const subs = team.pendingSubs
      team.pendingSubs = []
      for (const s of subs) this.requestSub(team.idx, s.outId, s.inId)
      for (const a of this.agents) {
        if (a.team === team.idx && a.subIn && a.state !== 'excluded') this.replace(a, a.subIn)
      }
    }
  }

  replace(agent, incoming) {
    const out = agent.p
    agent.p = incoming
    agent.subIn = null
    if (agent.state === 'leaving') agent.state = 'play'
    this.say('sub', { player: incoming, other: out, team: agent.team })
  }

  // יציאה לאזור החילופים, וחזרה של מורחקים
  updateRoster() {
    for (const a of [...this.agents]) {
      if (a.state === 'play' && a.subIn && a !== this.ball.holder && this.phase === 'live') a.state = 'leaving'
      else if (a.state === 'leaving' && a.x < 1.1 && Math.abs(a.y - a.ty) < 1) this.replace(a, a.subIn)
      else if (a.state === 'excluded' && a.timer <= 0) {
        const atCorner = hyp(a.x - a.tx, a.y - a.ty) < 1.6
        if (!atCorner && !this.isStoppage()) continue
        if (a.subIn) {
          a.state = 'play'
          this.replace(a, a.subIn)
        } else if (isFouledOut(a.p)) {
          const fresh = this.bestBench(this.teams[a.team], a.slot)
          if (!fresh) {
            this.agents = this.agents.filter((x) => x !== a) // אין מחליפים: ממשיכים בחיסרון
            continue
          }
          a.state = 'play'
          this.replace(a, fresh)
        } else {
          a.state = 'play'
          this.say('reenter', { player: a.p, team: a.team })
        }
      }
    }
  }

  setTactics(teamIdx, patch) {
    Object.assign(this.teams[teamIdx].tactics, patch)
    this.applyTactics()
  }

  // הטקטיקות של שתי הקבוצות הופכות למספרים שהמנוע קורא: פרופיל התקפה, פרופיל הגנה ומי שנסוג פנימה
  applyTactics() {
    for (const t of this.teams) {
      const { attack, defense } = t.tactics
      t.att = blend(ATTACK, attack)
      t.def = blend(DEFENSE, defense)
      t.dropped = droppedSlots(t.tactics)
      t.drop = DROP[defense.find((id) => DROP[id])] ?? null
      t.zonalDefense = defense.some((id) => ZONES.has(id))
    }
    for (const t of this.teams) t.edge = matchup(t.tactics.attack, this.teams[1 - t.idx].tactics.defense)
  }

  // ---------- פלט ----------

  say(type, data = {}) {
    if (type === 'steal' || type === 'intercept') this.teams[data.team].stats.steals++
    this.events.push({
      id: this.events.length,
      type,
      team: data.team ?? null,
      quarter: this.quarter,
      clock: this.clock,
      text: describe(this, type, data),
    })
  }

  addFx(type, x, y, size = 1, team = null) {
    this.fx.push({ type, x, y, size, team })
    if (this.fx.length > 40) this.fx.shift()
  }

  chanceNow = (agent) => goalChance(this, agent)

  // תמונת מצב קלה לממשק React
  snapshot() {
    return {
      phase: this.phase,
      awaiting: this.awaiting,
      quarter: this.quarter,
      clock: this.clock,
      shotClock: this.shotClock,
      possession: this.possession,
      shootout: this.shootout && { shots: this.shootout.shots.map((x) => [...x]), goals: [...this.shootout.goals] },
      penalty: this.awaiting === 'penalty' ? { takers: penaltyTakers(this, this.userTeam).map(shotView) } : null,
      order: this.awaiting === 'shootout' ? this.orderView(this.teams[this.userTeam]) : null,
      events: this.events.slice(-30),
      tip: tipView(this),
      teams: this.teams.map((t) => ({
        club: t.club,
        score: t.score,
        quarters: [...t.quarters],
        timeouts: t.timeouts,
        timeoutPending: t.timeoutPending,
        tactics: { ...t.tactics },
        setPlay: t.setPlay?.type ?? null,
        pull: { on: t.pull, can: canPull(this, t), up: keeperUp(this, t.idx), exposed: t.exposed },
        captainId: t.captainId,
        talk: { stop: this.isTalkStop(), wait: Math.max(0, Math.ceil(t.talkReady - this.gameTime)), spoken: { ...t.spoken }, last: t.lastTalk },
        stats: totals(t),
        roster: t.roster.map(view),
        pendingSubs: [...t.pendingSubs],
        exclusions: this.agents
          .filter((a) => a.team === t.idx && a.state === 'excluded')
          .map((a) => ({ number: a.p.number, name: a.p.name, timer: a.timer })),
        pool: this.agents
          .filter((a) => a.team === t.idx)
          .map((a) => ({ slot: a.slot, state: a.state, timer: a.timer, subIn: a.subIn?.id ?? null, player: view(a.p) })),
        bench: t.roster.filter((p) => !this.agentOf(p.id)).map(view),
      })),
    }
  }

  orderView = (team) => ({ size: orderSize(team), pool: shootoutPool(team).map(shotView), keepers: shootoutKeepers(team).map((p) => ({ ...view(p), save: Math.min(99, Math.round(saveLevel(p))) })), best: bestOrder(team) })

  result() {
    const players = {}
    for (const team of this.teams) {
      for (const p of team.roster) {
        players[p.id] = { ...statLine(p), seconds: Math.floor(p.stats.seconds), stamina: Math.round(p.stamina), mood: moodOf(p) }
      }
    }
    const [h, a] = this.teams
    return {
      home: h.score,
      away: a.score,
      quarters: h.quarters.map((g, i) => [g, a.quarters[i]]),
      shootout: this.shootout ? [...this.shootout.goals] : null,
      players,
      teamStats: [totals(h), totals(a)],
      hurt: [...this.hurt],
      tactics: this.teams.map(({ tactics: { attack, defense } }) => ({ attack: [...attack], defense: [...defense] })),
    }
  }
}

// שורת הסטטיסטיקה של שחקן, חיה ובסיום. ממנה נגזר גם ציון המשחק.
const statLine = (p) => ({ ...p.stats, exclusions: p.fouls, played: p.stats.seconds > 5 })

// הסטטיסטיקה הקבוצתית: מה שנספר לקבוצה, והסכומים של השחקנים
function totals(team) {
  const sum = (key) => team.roster.reduce((s, p) => s + p.stats[key], 0)
  return { ...team.stats, goals: team.score, blocks: sum('blocks'), turnovers: sum('turnovers'), saves: sum('saves'), conceded: sum('conceded'), fouls: team.roster.reduce((s, p) => s + p.fouls, 0) }
}

const view = (p) => ({
  id: p.id,
  name: p.name,
  number: p.number,
  position: p.position,
  overall: p.overall,
  stamina: p.stamina,
  sharpness: p.sharpness,
  fouls: p.fouls,
  mental: p.mental,
  experience: p.experience,
  stat: statLine(p),
  out: isOut(p),
  hurt: p.hurt,
  doubt: p.doubt,
})

const shotView = (p) => ({ ...view(p), shot: Math.min(99, Math.round(shotLevel(p))) })

// מריץ משחק שלם בלי תצוגה (לבדיקות ולכיול)
export function runHeadless(options) {
  const m = new MatchEngine({ ...options, userTeam: null })
  let guard = 0
  while (m.phase !== 'finished' && guard++ < 60000) m.step()
  return m
}

export { toWorld }
