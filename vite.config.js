import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { PORTRAIT_CACHE } from './src/art/portraits.js'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

// https://vite.dev/config/
export default defineConfig({
  base: './', // נתיבים יחסיים, כדי לעבוד גם תחת תת-תיקייה ב-GitHub Pages
  define: { __APP_VERSION__: JSON.stringify(version) }, // הגרסה מנוהלת רק ב-package.json
  build: {
    rolldownOptions: {
      output: {
        // שלושה קבצים שנטענים יחד: ספריות, עולם המשחק, ומסכים
        codeSplitting: {
          groups: [
            { name: 'vendor', test: /node_modules/, priority: 2 },
            { name: 'game', test: /[\\/]src[\\/](world|engine|data|state|art)[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt', // גרסה חדשה נכנסת רק באישור המשתמש
      manifest: false, // קובץ סטטי: public/manifest.webmanifest
      injectRegister: false, // נרשם מתוך UpdateToast
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'], // בלי webp: הפורטרטים לא מכבידים על ההתקנה
        cleanupOutdatedCaches: true,
        runtimeCaching: [{ urlPattern: /\/portraits\/\w+\.webp$/, handler: 'CacheFirst', options: { cacheName: PORTRAIT_CACHE, cacheableResponse: { statuses: [200] } } }],
      },
    }),
  ],
})
