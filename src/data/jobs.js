// שוק המאמנים: כל המספרים והטקסטים, בלי לוגיקה (world/jobs.js).

export const CHANCES = {
  high: { name: 'גבוה', from: 0.7 },
  mid: { name: 'בינוני', from: 0.35 },
  low: { name: 'נמוך', from: 0 },
}
export const VACANCY_REASONS = { sacked: 'המאמן הקודם פוטר', contract: 'החוזה של המאמן הקודם הסתיים' }

export const VACANCY_MAX = 20 // פתוחות יחד בעולם
export const OFFER_KINDS = ['poach', 'rescue'] // פנייה למאמן מועסק, והצעה למאמן פנוי

// סיכוי לקבל משרה: margin הוא הציון שלי פחות מה שהמועדון מחפש
export const ODDS = { base: 0.5, span: 12, min: 0.03, max: 0.97, weekDrop: 1, maxDrop: 5, trophy: 2, maxTrophies: 6, league: 2 }
export const INTEREST = { base: 60, perMargin: 3, min: 35, max: 90, rescue: 60 }

export const SEASON_SACK = { week: 30, played: 6, gap: 2, chance: 0.018, max: 6, weeks: [3, 5] }
export const COOLDOWN_WEEKS = 19

// סוף העונה: פיטורים לפי הפער, חוזים שנגמרים, ומינימום ומקסימום בעולם
export const SEASON_END = { gap: 2, perGap: 0.12, maxSack: 0.7, contract: 0.03, min: 5, bottom: 2, max: 12, until: [2, 3] }

export const RESCUE = { wait: 21, days: 21, perLeague: 2, world: 4 }

export const POACH = {
  trust: 65, step: [3, 20], margin: -2, perSeason: 2, gapDays: 42, weeks: [2, 3],
  winter: [15, 20], spring: 28, chance: 0.085, endChance: 0.3, nextWeek: 1,
}

export const JOB = { loyalTrust: 2, maxCalls: 10, maxLog: 20, recentDays: 364 }

export const JOB_TEXT = {
  notJobless: 'אפשר להגיש מועמדות רק כשאתה בלי מועדון',
  noVacancy: 'אין כרגע משרה פתוחה במועדון הזה',
  answered: 'כבר קיבלת תשובה על המשרה הזו',
  otherTalk: 'יש לך כבר משא ומתן פתוח עם מועדון אחר',
  recent: 'עזבת את המועדון הזה לפני פחות משנה',
  noTalk: 'אין משא ומתן פתוח',
  gaveUp: 'ויתרת על התפקיד',
  accepted: (club) => `${club} בחרו בך. עכשיו סוגרים את תנאי החוזה.`,
  tooLow: (club, reputation, score, required) =>
    `${club} בחרו מועמד אחר. המוניטין שלך היום ${reputation}, עם תארים וניסיון ${score}, והם חיפשו ${required}.`,
  beaten: (club, score, required) =>
    `המספרים שלך הספיקו (${score} מול ${required} שחיפשו), אבל ${club} העדיפו מועמד אחר.`,
  rescue: (club) => `${club} מציעים לך את תפקיד המאמן.`,
  poach: (club) => `${club} רוצים אותך כמאמן שלהם. אפשר לפתוח משא ומתן או לדחות.`,
  offerExpired: (club) => `ההצעה של ${club} פגה.`,
  talkExpired: (club) => `המשא ומתן עם ${club} נסגר: התפקיד כבר אויש.`,
}
