import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  base: './', // נתיבים יחסיים, כדי לעבוד גם תחת תת-תיקייה ב-GitHub Pages
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt', // גרסה חדשה נכנסת רק באישור המשתמש
      manifest: false, // קובץ סטטי: public/manifest.webmanifest
      injectRegister: false, // נרשם מתוך UpdateToast
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'], cleanupOutdatedCaches: true },
    }),
  ],
})
