import { createContext, use } from 'react'

export const GameContext = createContext(null)
export const useGame = () => use(GameContext)
