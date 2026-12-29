import { useEffect, useReducer, useState } from 'react'
import { gameReducer, initialState } from './gameReducer.js'
import { resumeLast, saveCareer } from './saves.js'
import { GameContext } from './useGame.js'

export function GameProvider({ children }) {
  const [resumed] = useState(() => resumeLast()) // הקריירה והמסך שבהם עצרו בפעם הקודמת
  const [state, dispatch] = useReducer(gameReducer, resumed ? { ...initialState, slot: resumed.slot, career: resumed.career } : initialState)
  const [saveFailed, setSaveFailed] = useState(false)
  const { slot, career } = state

  // שמירה אוטומטית אחרי כל שינוי
  useEffect(() => {
    if (!career) return
    try {
      saveCareer(slot, career)
      // oxlint-disable-next-line react/set-state-in-effect -- תוצאת הכתיבה ל-localStorage ידועה רק כאן
      setSaveFailed(false)
    } catch {
      setSaveFailed(true)
    }
  }, [slot, career])

  return <GameContext value={{ slot, career, stop: state.stop, dispatch, saveFailed, resumed }}>{children}</GameContext>
}
