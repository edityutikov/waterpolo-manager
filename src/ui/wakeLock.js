// המסך לא נכבה כל עוד האפליקציה בחזית. הדפדפן משחרר את הנעילה בכל הסתרה, ולכן היא מתבקשת שוב בכל חזרה.
// מחזיר פונקציית ניקוי. בדפדפן בלי תמיכה לא קורה כלום.
export function keepAwake(nav = navigator, doc = document, win = window) {
  if (!nav.wakeLock) return () => {}
  let lock = null
  let pending = false
  let stopped = false
  const allowed = () => !stopped && doc.visibilityState === 'visible'

  const release = () => {
    lock?.release().catch(() => {})
    lock = null
  }
  const request = async () => {
    if (pending || !allowed() || (lock && !lock.released)) return
    pending = true
    try {
      lock = await nav.wakeLock.request('screen')
    } catch {
      lock = null // סוללה חלשה, או דפדפן שדורש קודם מגע: ננסה שוב במגע הבא
    }
    pending = false
    if (!allowed()) release() // האפליקציה הוסתרה בזמן ההמתנה
  }
  const onVisibility = () => (doc.visibilityState === 'visible' ? request() : release())

  doc.addEventListener('visibilitychange', onVisibility)
  win.addEventListener('pagehide', release)
  win.addEventListener('pageshow', request)
  win.addEventListener('pointerup', request) // אם הנעילה כבר פעילה, לא קורה כלום
  request()
  return () => {
    stopped = true
    doc.removeEventListener('visibilitychange', onVisibility)
    win.removeEventListener('pagehide', release)
    win.removeEventListener('pageshow', request)
    win.removeEventListener('pointerup', request)
    release()
  }
}
