import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { play, unlock } from './audio/sound.js'
import { GameProvider } from './state/GameContext.jsx'

// הדפדפן מרשה סאונד רק אחרי מגע. pointerup ולא pointerdown, כי iOS מחשיב רק אותו.
for (const type of ['pointerup', 'keydown']) window.addEventListener(type, unlock, { capture: true })
window.addEventListener('click', (e) => e.target.closest?.('button, select, input[type=checkbox]') && play('click'), { capture: true })

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <GameProvider>
      <App />
    </GameProvider>
  </StrictMode>,
)
