import { useCallback, useEffect, useRef, useState } from 'react'
import { soundsFor } from '../../audio/matchSounds.js'
import { play } from '../../audio/sound.js'
import { DT, GAME_SPEED } from '../../engine/rules.js'
import { createPoolRenderer } from '../../render/poolRenderer.js'

const UI_INTERVAL = 150 // React מתעדכן ~7 פעמים בשנייה, הציור בכל פריים

export function useMatchLoop(engine, canvasRef, speed, paused) {
  const [snap, setSnap] = useState(() => engine.snapshot())
  const control = useRef({ speed, paused })
  const heard = useRef(0) // כמה אירועים כבר הושמעו
  useEffect(() => {
    control.current = { speed, paused }
  }, [speed, paused])

  useEffect(() => {
    const canvas = canvasRef.current
    const renderer = createPoolRenderer(canvas)
    const observer = new ResizeObserver(() => renderer.resize())
    observer.observe(canvas)
    let raf = 0
    let last = performance.now()
    let lastUi = 0
    let pending = 0

    const frame = (now) => {
      // חסם על פער גדול (מעבר טאב), כדי שהמשחק לא "יקפוץ" קדימה
      const real = Math.min(0.1, Math.max(0, now - last) / 1000)
      last = now
      if (!control.current.paused && !engine.awaiting) {
        engine.showTip(real)
        pending += real * GAME_SPEED * control.current.speed
        while (pending >= DT) {
          engine.step()
          pending -= DT
        }
      }
      const fx = engine.fx.splice(0)
      if (fx.length || heard.current < engine.events.length) {
        for (const [name, options] of soundsFor(engine.events.slice(heard.current), fx, engine.userTeam)) play(name, options)
        heard.current = engine.events.length
      }
      renderer.draw(engine, pending / DT, now / 1000, fx)
      if (now - lastUi > UI_INTERVAL) {
        lastUi = now
        setSnap(engine.snapshot())
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [engine, canvasRef])

  const refresh = useCallback(() => setSnap(engine.snapshot()), [engine])
  return [snap, refresh]
}
