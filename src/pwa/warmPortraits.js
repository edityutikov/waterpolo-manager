import { PORTRAIT_CACHE, PORTRAIT_NAMES } from '../art/portraits.js'

const BATCH = 8
const idle = () => new Promise((done) => (window.requestIdleCallback ? requestIdleCallback(done, { timeout: 5000 }) : setTimeout(done, 500)))

// מוריד ברקע את הפורטרטים שעוד לא במטמון, כדי שיהיו זמינים אופליין גם לפני שהוצגו. לא מתחרה בטעינה הראשונה.
export async function warmPortraits() {
  if (!('caches' in window) || navigator.connection?.saveData) return
  try {
    const cache = await caches.open(PORTRAIT_CACHE)
    const known = new Set((await cache.keys()).map((r) => r.url))
    const missing = PORTRAIT_NAMES.map((name) => new URL(`${import.meta.env.BASE_URL}portraits/${name}.webp`, document.baseURI).href).filter((url) => !known.has(url))
    for (let i = 0; i < missing.length; i += BATCH) {
      await idle()
      await cache.addAll(missing.slice(i, i + BATCH))
    }
  } catch {
    // אין רשת או אין מקום: ננסה שוב בפתיחה הבאה, ובינתיים כל תמונה נשמרת כשהיא מוצגת
  }
}
