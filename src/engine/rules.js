// כל קבועי החוקים והקצב במקום אחד. מרחקים במטרים, זמנים בשניות משחק.
export const POOL = { W: 20, L: 25, GOAL_W: 3 }

export const RULES = {
  QUARTERS: 4,
  QUARTER_SECONDS: 8 * 60,
  SHOT_CLOCK: 30,
  SHOT_CLOCK_SECOND: 20, // ריבאונד התקפי או הרחקה: לפחות 20 (לא מקצר שעון גבוה יותר)
  EXCLUSION_SECONDS: 20,
  MAX_FOULS: 3,
  TIMEOUTS: 2,
}

// צעד סימולציה קבוע, והאצה: רבע של 8:00 נמשך כ-3 דקות אמת ב-x1
export const DT = 0.1
export const REAL_SECONDS_PER_QUARTER = 180
// הזמן המת (שערים, הרחקות, פנדלים) תופס כעשירית מהרבע, ולכן ההאצה מעט גבוהה מ-480/180
export const GAME_SPEED = (RULES.QUARTER_SECONDS / REAL_SECONDS_PER_QUARTER) * 1.12

export const DEAD_TIME = { goal: 5, whistle: 0.9, penalty: 4.5, timeout: 4, break: 4 }

export const INTENSITY = {
  // shot: כמה קל לזרוק מול הגנה בעצימות הזאת
  calm: { steal: 0.65, foul: 0.72, drain: 0.8, gap: 1.3, shot: 1.1 },
  balanced: { steal: 1, foul: 1, drain: 1, gap: 1, shot: 1 },
  aggressive: { steal: 1.7, foul: 1.45, drain: 1.25, gap: 0.85, shot: 0.91 },
}

export const DEFENSE = {
  press: { steal: 1.2, foul: 1.02, drain: 1.12, gap: 0.9, centerPass: 0, transition: 1 },
  zone: { steal: 0.85, foul: 0.72, drain: 0.92, gap: 1.85, centerPass: -0.13, transition: 1 },
  double: { steal: 1.05, foul: 0.8, drain: 1, gap: 1, centerPass: -0.17, transition: 1 },
  retreat: { steal: 0.7, foul: 0.72, drain: 0.96, gap: 1.6, centerPass: 0, transition: 1.14 },
}

export const ATTACK = {
  normal: { center: 0.03, outside: 1, drain: 1, transition: 1 },
  center: { center: 0.17, outside: 0.85, drain: 1, transition: 1 },
  outside: { center: -0.04, outside: 1.2, drain: 0.97, transition: 1 },
  counter: { center: 0, outside: 1, drain: 1.12, transition: 1.22 },
}
