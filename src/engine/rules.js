// כל קבועי החוקים והקצב במקום אחד. מרחקים במטרים, זמנים בשניות משחק.
// BEHIND: רוחב המים שמאחורי כל קו שער
export const POOL = { W: 20, L: 25, GOAL_W: 3, BEHIND: 2 }

// מרחקים מקו השער: קו 2 מ', נקודת הפנדל, וקו 6 מ' (זריקה ישירה אחרי עבירה רגילה, ופנדל על עבירה בתוכו)
export const DIST = { two: 2, penalty: 5, six: 6 }

// אזור ההרחקה: בפינה הקרובה (x=0), מאחורי קו השער של הקבוצה המגנה
export const REENTRY = { width: 2.4, x: 1.2, behind: 1 }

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
// סיכוי לפציעת מגע: למי שנעשתה עליו עבירת הרחקה, ולמי שחסם זריקה. יחד בערך אחת ל-6 משחקים.
export const CONTACT = { foul: 0.006, block: 0.006 }

// nerve: פער קור הרוח ברגעי הכרעה. block, lob: יתרון החוסם, ויתרון הזורק בלוב.
export const SHOOTING = { base: 0.632, perMeter: 0.058, skill: 0.012, marking: 0.008, nerve: 0.005, block: 0.02, lob: 0.008, lobRate: 0.16 }

// סיכוי להרחקה בכל החלטה של המחזיק: ליד השער, בהתקפה מסודרת, במעבר
export const FOULS = { inside: 0.078, set: 0.014, transition: 0.003 }

// זריקה חופשית אחרי עבירה רגילה: הסיכוי לזרוק ישר מחוץ ל-6 מ', ועד איזה מרחק זה הגיוני
export const FREE_THROW = { shoot: 0.3, range: 9.5 }

// מעבר מהגנה להתקפה. הקצב הוא חלק מהמהירות המרבית.
export const TRANSITION = {
  line: 8.5, // תוקף רחוק מזה מהשער: המגן שלו עדיין חוזר, ולא שומר צמוד
  set: 5, // בתוך המרחק הזה תמיד שומרים צמוד
  attack: 0.92, // קצב ההתקפה המסודרת
  chase: [0.95, 1.18], // מגן שנמצא מאחורי התוקף שלו
  match: [0.72, 1.12], // מגן שכבר בצד השער: מתאים את הקצב לתוקף
}

// מתפרצות. open: סיכוי בסיס לפי הסיבה. speed, pass: השפעת פער המהירות (כולל עייפות) והמסירה.
export const COUNTER = {
  open: { steal: 0.11, block: 0.11, save: 0.06 },
  speed: 5,
  pass: 0.018,
  mix: [0.2, 0.42, 0.38], // כמה רצים: 1, 2 או 3
  minClock: 14, // לא יוצאים למתפרצת בשניות האחרונות של הרבע
  react: [1.7, 2.9], // שניות עד שמגן שנתפס מסתובב
  sprint: 1.13, // קצב הרצים בלי כדור
  dribble: 1.03, // ועם כדור
  recover: 1.05, // וקצב המגנים הרודפים
  drain: 1.7, // ירידת הרעננות בספרינט
  half: 14, // המרחק מהשער שבו נקבע היתרון בפועל והכדור נמסר לרץ
  finish: { '1v0': 0.66, '2v1': 0.57, '3v2': 0.5 }, // סיכוי לשער מול שוער שווה, בלי לחץ
  behindFoul: 0.16, // עבירה מאחור של מגן רודף, בכל החלטה
  frontSteal: 0.05, // חטיפה של מגן שעומד מול הכדור
}

export const INTENSITY = {
  // shot: כמה קל לזרוק מול הגנה בעצימות הזאת
  calm: { steal: 0.65, foul: 0.72, drain: 0.8, gap: 1.3, shot: 1.1 },
  balanced: { steal: 1, foul: 1, drain: 1, gap: 1, shot: 1 },
  aggressive: { steal: 1.7, foul: 1.45, drain: 1.25, gap: 0.85, shot: 0.91 },
}

// counter: כמה קל לצאת למתפרצת מול הקבוצה הזאת. react: כמה מהר היא מסתובבת להגנה.
// outside: כמה זריקה מחוץ ל-6 מ' קלה יותר מול ההגנה הזאת
export const DEFENSE = {
  press: { steal: 1.2, foul: 1.02, drain: 1.12, gap: 0.9, centerPass: 0, transition: 1, counter: 1.35, react: 1, outside: 1 },
  zone: { steal: 0.85, foul: 0.72, drain: 0.92, gap: 1.85, centerPass: -0.13, transition: 1, counter: 0.95, react: 1, outside: 1.1 },
  double: { steal: 0.95, foul: 0.92, drain: 1.04, gap: 1, centerPass: -0.17, transition: 1, counter: 1, react: 1, outside: 1.02 },
  retreat: { steal: 0.7, foul: 0.72, drain: 0.96, gap: 1.6, centerPass: 0, transition: 1.14, counter: 0.35, react: 0.6, outside: 1 },
  wings: { steal: 0.92, foul: 0.86, drain: 0.99, gap: 1.05, centerPass: -0.06, transition: 1, counter: 1.08, react: 1, outside: 1.06 },
  side: { steal: 0.98, foul: 0.86, drain: 1, gap: 1, centerPass: -0.08, transition: 1, counter: 1.05, react: 1, outside: 1 },
  spot: { steal: 1.02, foul: 0.9, drain: 1.03, gap: 1, centerPass: -0.07, transition: 1, counter: 1.08, react: 1, outside: 1 },
}

// drives: תדירות החיתוכים. drawn: הרחקות שנסחטות מחוץ לסנטר. wide: זריקות מהכנפיים ושל שמאלי בצד ימין.
// farShot: זריקה מחוץ ל-6 מ'. patience: תוספת לסף הזריקה בתחילת השעון. risk: איבודי כדור. exposed: מתפרצות של היריבה.
export const ATTACK = {
  normal: { center: 0.03, outside: 1, drain: 1, transition: 1, counter: 1, drives: 1, drawn: 1, wide: 1, farShot: 1, patience: 0, risk: 1, exposed: 1, tempo: 1 },
  center: { center: 0.17, outside: 0.85, drain: 1, transition: 1, counter: 0.9, drives: 1, drawn: 1, wide: 1, farShot: 1, patience: 0, risk: 1, exposed: 1, tempo: 1 },
  outside: { center: -0.04, outside: 1.1, drain: 0.97, transition: 1, counter: 0.9, drives: 1, drawn: 1, wide: 1, farShot: 1.3, patience: 0, risk: 1, exposed: 1, tempo: 1 },
  counter: { center: 0, outside: 1, drain: 1.12, transition: 1.08, counter: 1.45, drives: 1, drawn: 1, wide: 1, farShot: 1, patience: 0, risk: 1, exposed: 1, tempo: 1 },
  drive: { center: 0.02, outside: 0.95, drain: 1.15, transition: 1.02, counter: 0.95, drives: 2, drawn: 1.35, wide: 1, farShot: 1, patience: 0, risk: 1.05, exposed: 1.05, tempo: 1 },
  wide: { center: -0.03, outside: 1.02, drain: 1.02, transition: 1, counter: 1, drives: 1, drawn: 1, wide: 1.13, farShot: 1, patience: 0, risk: 1, exposed: 1, tempo: 0.93 },
  patient: { center: 0.02, outside: 0.95, drain: 0.88, transition: 0.95, counter: 0.7, drives: 0.8, drawn: 1, wide: 1, farShot: 1, patience: 0.06, risk: 0.8, exposed: 0.75, tempo: 1.1 },
}

// איכות הזריקה כשטקטיקה פוגשת את ההגנה שהיא שוברת (מעבר למה שקורה במים מעצמו)
export const MATCHUP = { drive: { press: 1.08 }, wide: { zone: 1.06, double: 1.06, wings: 1.06 } }

// שתי טקטיקות: כל אחת פועלת ב-75% מהעוצמה, כדי שזוג יהיה פשרה ולא שדרוג חינם
export const PAIR_SHARE = 0.75
const SUMMED = new Set(['center', 'centerPass', 'patience'])
const MAX_GAP = 1.9
export function blend(table, ids) {
  if (ids.length === 1) return table[ids[0]]
  const out = {}
  for (const key in table[ids[0]]) {
    const base = SUMMED.has(key) ? 0 : 1
    out[key] = base + PAIR_SHARE * ids.reduce((s, id) => s + table[id][key] - base, 0)
  }
  if (out.gap) out.gap = Math.min(MAX_GAP, out.gap)
  return out
}
export function matchup(attack, defense) {
  const share = (list) => (list.length > 1 ? PAIR_SHARE : 1)
  let sum = 1
  for (const a of attack) for (const d of defense) sum += ((MATCHUP[a]?.[d] ?? 1) - 1) * share(attack) * share(defense)
  return sum
}

// יתרון מספרי: איכות הזריקה כשמערך התקפה פוגש מערך הגנה, מעבר למה שהמיקומים במים כבר עושים.
export const MAN_UP = {
  '4-2': { zone: 0.93, press: 1.05 },
  '3-3': { zone: 1.115, press: 1.01 },
}
// הגנה ב-5 על 6. ב-4 על 6 תמיד מכווצים. fail: מסירות כושלות של ההתקפה. drain: עייפות המגינים בזמן החיסרון.
export const MAN_DOWN = {
  zone: { fail: 1, steal: 1, block: 1, drain: 1 },
  press: { fail: 1.6, steal: 1.8, block: 0.85, drain: 1.15 },
}
// שליפת שוער. window: שניות לסיום. gap: הפיגור המרבי. away: מרחק מהשער שממנו הוא נחשב ריק. field: יכולת השוער כשחקן שדה, מתוך ההוצאה. shot: איכות הזריקה, כי המערך הזה פחות מתורגל.
export const PULL = { window: 120, gap: 3, ai: { gap: 2, big: 60, normal: 45 }, away: 4.5, sprint: 1.3, field: 0.8, shot: 0.78 }
// זריקה לשער ריק. shoot: הסיכוי שממנו זורקים. counter: מתפרצות מול שער ריק.
export const EMPTY = { base: 0.96, perMeter: 0.024, skill: 0.006, shoot: { field: 0.45, late: 0.3, keeper: 0.34 }, counter: 1.5 }

export const BEST_MAN_UP = { zone: '3-3', press: '4-2' }
export const BEST_MAN_DOWN = { '4-2': 'zone', '3-3': 'press' }

// תרגול "התקפה", "הגנה" ו"משחק סנטר" ב-6 על 6: כמה כל אחד משנה ברמה 100 לעומת 50.
// הסנטר נמדד מול תרגול הסנטר של היריבה, ולכן הוא עוזר גם לעצור את הסנטר שלה.
export const NO_DRILLS = { attack: 50, defense: 50, center: 50 }
export const DRILL = {
  attack: { pass: 0.2, shot: 0.055 }, // פחות מסירות כושלות, מצבי זריקה טובים יותר
  defense: { shot: 0.07, block: 0.2, steal: 0.16 }, // זריקות גרועות יותר ליריבה, חסימות, חטיפות
  center: { pass: 0.15, shot: 0.06, foul: 0.1 }, // מסירות עומק, סיומות מ-2 מ' וסחיטת הרחקות
}
export const drillEdge = (level, effect) => 1 + ((level - 50) / 50) * effect

// תרגול "אזורית" 0-100: איכות הזריקה מול ההגנה האזורית שלך, ושלך מול אזורית. 100 = 10%.
export const zonalEdge = (level) => (level - 50) / 500

// כמה מהדרך לסנטר יורד שומר שעוזב את השחקן שלו, וכמה כשהכדור אצל השחקן שעזב
export const DROP = {
  wings: { pull: 0.7, ball: 0.35, tight: 0.9 },
  side: { pull: 0.55, ball: 0.2, tight: 0.85 },
  spot: { pull: 0.7, ball: 0.35, tight: 0.85 },
}
