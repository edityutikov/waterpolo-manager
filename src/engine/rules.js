// כל קבועי החוקים והקצב במקום אחד. מרחקים במטרים, זמנים בשניות משחק.
export const POOL = { W: 20, L: 25, GOAL_W: 3 }

export const RULES = {
  QUARTERS: 4,
  QUARTER_SECONDS: 8 * 60,
  SHOT_CLOCK: 28,
  SHOT_CLOCK_SECOND: 18, // ריבאונד התקפי או הרחקה: לפחות 18 (לא מקצר שעון גבוה יותר)
  EXCLUSION_SECONDS: 20,
  MAX_FOULS: 3,
  TIMEOUTS: 2,
}

// צעד סימולציה קבוע, והאצה: רבע של 8:00 נמשך כ-3 דקות אמת ב-x1
export const DT = 0.1
export const REAL_SECONDS_PER_QUARTER = 180
// הזמן המת (שערים, הרחקות, פנדלים) תופס כעשירית מהרבע, ולכן ההאצה מעט גבוהה מ-480/180
export const GAME_SPEED = (RULES.QUARTER_SECONDS / REAL_SECONDS_PER_QUARTER) * 1.12

// הכרעה בפנדלים: 5 לכל צד, ואז אחד-אחד עד הכרעה
export const SHOOTOUT_ROUNDS = 5

// 5 לכל צד עם עצירה מוקדמת כשהפער לא ניתן לסגירה, ואז מוות פתאומי בזוגות
export function shootoutDecided([a, b], [ga, gb]) {
  const leftA = Math.max(0, SHOOTOUT_ROUNDS - a.length)
  const leftB = Math.max(0, SHOOTOUT_ROUNDS - b.length)
  if (leftA + leftB > 0) return ga > gb + leftB || gb > ga + leftA
  return a.length === b.length && ga !== gb
}

export const DEAD_TIME = { shootout: 6, goal: 5, whistle: 0.9, penalty: 4.5, timeout: 4, break: 4 }

// קצב איבודי הכדור. אלה המספרים שקובעים כמה חטיפות יש במשחק.
export const TURNOVERS = {
  passBase: 0.998, // סיכוי הצלחה למסירה קצרה לשחקן פנוי
  passDistance: 0.0011, // ירידה לכל מטר
  passPressure: 0.006, // ירידה כשהמקבל שמור צמוד
  passToCenter: 0.032, // ירידה במסירה לסנטר
  centerTactic: 0.35, // כמה מהשפעת ההגנה על המסירה לסנטר נספרת
  intercept: 0.7, // חלק מהמסירות הכושלות שנחטפות (השאר: כדור חופשי)
  stealInside: 0.015, // סיכוי לחטיפה בכל החלטה של המחזיק, ליד השער
  stealSet: 0.003, // בהתקפה מסודרת
  stealTransition: 0.003, // במעבר
}

// איכות הזריקה: סיכוי הבסיס ליד השער, הירידה לכל מטר, והשפעת הפער מול השוער ומול השומר הקרוב
// nerve: פער קור הרוח ברגעי הכרעה. block, lob: יתרון החוסם, ויתרון הזורק בלוב.
export const SHOOTING = { base: 0.675, perMeter: 0.058, skill: 0.012, marking: 0.008, nerve: 0.005, block: 0.02, lob: 0.008, lobRate: 0.16 }

// סיכוי להרחקה בכל החלטה של המחזיק: ליד השער, בהתקפה מסודרת, במעבר
export const FOULS = { inside: 0.078, set: 0.014, transition: 0.003 }

export const INTENSITY = {
  // shot: כמה קל לזרוק מול הגנה בעצימות הזאת
  calm: { steal: 0.65, foul: 0.72, drain: 0.8, gap: 1.3, shot: 1.1 },
  balanced: { steal: 1, foul: 1, drain: 1, gap: 1, shot: 1 },
  aggressive: { steal: 1.7, foul: 1.45, drain: 1.25, gap: 0.85, shot: 0.91 },
}

// outside: כמה זריקה מחוץ ל-5 מ' קלה יותר מול ההגנה הזאת
export const DEFENSE = {
  press: { steal: 1.2, foul: 1.02, drain: 1.12, gap: 0.9, centerPass: 0, transition: 1, outside: 1 },
  zone: { steal: 0.85, foul: 0.72, drain: 0.92, gap: 1.85, centerPass: -0.13, transition: 1, outside: 1.04 },
  double: { steal: 0.95, foul: 0.92, drain: 1.04, gap: 1, centerPass: -0.17, transition: 1, outside: 1.12 },
  retreat: { steal: 0.7, foul: 0.72, drain: 0.96, gap: 1.6, centerPass: 0, transition: 1.14, outside: 1 },
}

export const ATTACK = {
  normal: { center: 0.03, outside: 1, drain: 1, transition: 1 },
  center: { center: 0.17, outside: 0.85, drain: 1, transition: 1 },
  outside: { center: -0.04, outside: 1.1, drain: 0.97, transition: 1 },
  counter: { center: 0, outside: 1, drain: 1.12, transition: 1.22 },
}
