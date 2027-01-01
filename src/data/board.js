// מצבי המשחק, ההנהלה והמוניטין. כל המספרים והטקסטים, בלי לוגיקה (world/manager.js, board.js, boardDeals.js).

export const MODES = [
  { id: 'owner', name: 'מאמן ובעלים', short: 'בעלים', hint: 'שליטה מלאה בקופה, בלי פיטורים' },
  { id: 'manager', name: 'מאמן בלבד', short: 'מאמן', hint: 'תקציב, יעדים ואמון מההנהלה' },
]
export const DEFAULT_NAME = "קואץ'"

// ---------- אמון ואולטימטום ----------

export const START_TRUST = 62
export const WARN_TRUST = 35
export const ULTIMATUM_TRUST = 25
export const FLOOR_TRUST = 15 // מתחתיו, אחרי אזהרה, מפוטרים בסוף העונה
export const SAFE_TRUST = 40 // האמון אחרי עמידה באולטימטום
export const REST_TRUST = 60
export const SUMMER_DRIFT = 0.25 // כמה מהדרך ל-REST_TRUST עוברים בקיץ

export const MIN_PLAYED = 6 // משחקים רשמיים לפני אולטימטום ראשון
export const ULTIMATUM_GAMES = 3
export const GRACE_GAMES = 6
export const TARGETS = [[3.5, 3], [5.5, 4], [Infinity, 6]] // [נקודות צפויות עד, נקודות שצריך להשיג]

export const MATCH = { k: 4, scale: 4.5, home: 1.2, big: 1.25, streak: 1, streakFrom: 3, rout: -1.5, routBy: 6, pace: 0.5, behind: -0.7, paceFrom: 5 }
export const SEASON = { leagueMet: 10, leagueNear: -6, leagueFar: -12, cupMet: 5, cupMissed: -5, extraMet: 4, extraMissed: -4 }
export const TROPHY_TRUST = { league: 10, cup: 8, euro: 10 }

// ---------- תקציב ויעדים ----------

export const BUDGET = { share: 0.35, perTrust: 0.4, maxShare: 0.75, wageRoom: 0.25, wageCash: 0.25, staff: 1.3 }
export const YOUTH_AGE = 21
export const YOUTH_GOAL = { each: 12, players: 4, min: 8 } // הופעות לכל צעיר בסגל, עד 4 צעירים

export const REASONS = {
  strongWin: 'ניצחונות על יריבות חזקות',
  win: 'ניצחונות',
  draw: 'תיקו',
  loss: 'הפסדים',
  weakLoss: 'הפסדים ליריבות חלשות',
  streakUp: 'רצף ניצחונות',
  streakDown: 'רצף הפסדים',
  rout: 'תבוסה בבית',
  onPace: 'עומדים ביעד הליגה',
  behind: 'מתחת ליעד הליגה',
  cupMet: 'עמידה ביעד הגביע',
  cupMissed: 'הדחה מוקדמת בגביע',
  euroMet: 'עמידה ביעד באירופה',
  euroMissed: 'הדחה מוקדמת באירופה',
  leagueMet: 'עמידה ביעד הליגה',
  leagueMissed: 'החמצת יעד הליגה',
  extraMet: 'עמידה ביעד הנוסף',
  extraMissed: 'החמצת היעד הנוסף',
  trophy: 'זכייה בתואר',
  ultimatumMet: 'עמידה באולטימטום',
  loyal: 'נאמנות למועדון',
}

export const END_REASONS = {
  ultimatum: 'פוטרת אחרי אולטימטום', season: 'פוטרת בסוף העונה', contract: 'החוזה הסתיים',
  resigned: 'התפטרת', moved: 'עברת למועדון אחר',
}

// ---------- מוניטין ----------

export const REPUTATION = {
  base: 15, from: 45, slope: 0.75, place: 1, maxPlace: 4, goal: 2,
  trophies: { league: 5, cup: 3, euro: 8 },
  upset: 0.5, upsetGap: 6, fired: -6, resigned: -2, reach: 25, span: 40, minGrow: 0.15,
}

// ---------- בקשות להנהלה ----------

export const REQUESTS = [
  { id: 'transfer', name: 'תקציב העברות', trust: 50, hint: 'תוספת לתקציב ההעברות מהעודף בקופה' },
  { id: 'wages', name: 'תקרת שכר', trust: 50, hint: 'העלאה של תקרת השכר השבועית' },
  { id: 'convert', name: 'המרה בין התקציבים', trust: 35, hint: 'העברה בין תקציב ההעברות לתקרת השכר' },
  { id: 'training', name: 'מתקני אימון', trust: 55, hint: 'שדרוג מתקני האימון ברמה אחת' },
  { id: 'academy', name: 'אקדמיית נוער', trust: 45, hint: 'שדרוג אקדמיית הנוער ברמה אחת' },
]
export const REQUEST_GAP = 6 // שבועות בין שתי בקשות כלשהן
export const TYPE_GAP = 19 // שבועות בין שתי בקשות מאותו סוג
export const PACE_TRUST = 8
export const GRANT = { base: 0.3, perTrust: 0.5, min: 2000, wageShare: 0.1, wageCash: 0.5, wageMin: 50 }

// ---------- חוזה המאמן ----------

export const COACH = {
  years: 2, offerWeek: 20, noticeWeek: 30, trust: 45, maxYears: 3, maxRounds: 3,
  maxBonus: 30, step: 5, goalBonus: [0, 6, 14], trustBonus: 12, luck: 4, yearCost: 5,
}
export const COACH_GOALS = [
  { id: 0, name: 'מתון' },
  { id: 1, name: 'רגיל' },
  { id: 2, name: 'שאפתני' },
]
