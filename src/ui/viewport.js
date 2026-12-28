// הגובה שבאמת נראה, במשתנה ‎--app-height. באנדרואיד, כששורת הסטטוס גלויה, 100dvh יכול להיות גבוה מהמסך,
// ואז תחתית כל העמודות נחתכת ואי אפשר לגלול אליה. לוקחים את הקטן מבין המידות שהדפדפן מדווח.
export function visibleHeight(win, doc) {
  const { visualViewport: v } = win
  const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(doc.activeElement?.tagName)
  // בהגדלה או כשהמקלדת פתוחה visualViewport קטן מהמסך, וזה לא אומר שצריך לכווץ את המשחק
  const seen = v && v.scale < 1.01 && !typing ? v.height : Infinity
  return Math.floor(Math.min(win.innerHeight, seen))
}

export function trackHeight(win = window, doc = document) {
  const update = () => doc.documentElement.style.setProperty('--app-height', `${visibleHeight(win, doc)}px`)
  const targets = [[win, 'resize'], [win, 'orientationchange'], [win, 'pageshow'], [doc, 'fullscreenchange'], [doc, 'visibilitychange'], [doc, 'focusout'], [win.visualViewport, 'resize']].filter(([t]) => t)
  for (const [t, type] of targets) t.addEventListener(type, update)
  update()
  return () => targets.forEach(([t, type]) => t.removeEventListener(type, update))
}
