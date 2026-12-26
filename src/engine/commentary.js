import { RULES } from './rules.js'

export const surname = (p) => p.name.split(' ').slice(1).join(' ') || p.name

// {p} שחקן, {o} שחקן נוסף, {t} הקבוצה, {r} היריבה
const LINES = {
  start: ['הכדור במרכז, הרבע ה{q} יוצא לדרך!', 'שורקים! רבע {q} מתחיל.'],
  swimoff: ['{p} מנצח בזינוק, הכדור אצל {t}.', '{p} ראשון לכדור!'],
  goal: ['שער! {p} מוצא את הרשת ל{t}!', 'גול של {p}! {score}', '{p} קורע את הרשת! {score}', 'שערררר! {p} לא מרחם. {score}'],
  goalAssist: ['מסירה נהדרת של {o}, ו{p} מסיים ברשת! {score}', '{o} מצא את {p}, וזה שער! {score}'],
  goalFar: ['{p} מפציץ מרחוק, שער אדיר! {score}', 'טיל של {p} מחוץ ל-5 מטר! {score}'],
  goalPower: ['{t} מנצלת את היתרון המספרי, {p} כובש! {score}', '6 על 5 מושלם, {p} מסיים. {score}'],
  goalPenalty: ['{p} לא מחמיץ מ-5 מטר! {score}', 'פנדל מדויק של {p}. {score}'],
  save: ['הצלה של {p}!', '{p} עולה גבוה ועוצר!', '{p} קורא את הזריקה של {o} ותופס.'],
  rebound: ['{p} הודף, הכדור חופשי!', 'הצלה חלקית של {p}, מאבק על הריבאונד!'],
  corner: ['{p} הודף לקרן, הכדור נשאר אצל {r}.'],
  penaltySave: ['{p} עוצר פנדל! איזו הצלה!'],
  miss: ['{p} זורק החוצה.', 'הזריקה של {p} חולפת ליד הקורה.'],
  post: ['קורה! {p} כמעט כבש.', 'הכדור של {p} פוגע בקורה!'],
  block: ['{p} חוסם את הזריקה של {o}!', 'ידיים למעלה, {p} חוסם!'],
  steal: ['{p} חוטף ל{o}!', 'חטיפה של {p}, {t} יוצאת קדימה.'],
  intercept: ['{p} קורא את המסירה וחוטף!', 'מסירה לא טובה של {o}, {p} שם.'],
  exclusion: [`הרחקה! {p} יוצא ל-${RULES.EXCLUSION_SECONDS} שניות (אישית {n}).`, 'השופט שורק: {p} מורחק. {r} ב-6 על 5.'],
  foulOut: ['דגל אדום! {p} עם 3 אישיות, סיים את המשחק.'],
  reenter: ['{p} חוזר למים, {t} שוב מלאה.'],
  penalty: ['פנדל ל{r}! עבירה של {p} בתוך 5 המטר.'],
  shotClock: [`${RULES.SHOT_CLOCK} שניות עברו! {t} מאבדת את הכדור.`],
  timeout: ['פסק זמן של {t}.'],
  sub: ['חילוף ב{t}: {p} נכנס במקום {o}.'],
  quarterEnd: ['סוף הרבע ה{q}. {score}'],
  shootoutStart: ['תיקו בתום 4 רבעים. הולכים לפנדלים!'],
  shootoutGoal: ['{p} כובש בפנדל!', '{p} שם אותו בפנים.'],
  shootoutMiss: ['{p} מחמיץ!', 'הפנדל של {p} לא נכנס.'],
  shootoutEnd: ['{t} מנצחת בפנדלים!'],
  final: ['המשחק נגמר! {score}'],
}

const ORDINAL = ['', 'ראשון', 'שני', 'שלישי', 'רביעי']

export function describe(m, type, { player, other, team, count } = {}) {
  const lines = LINES[type]
  const line = lines[Math.floor(m.talkRng.next() * lines.length)]
  const [home, away] = m.teams
  const values = {
    p: player && surname(player),
    o: other && surname(other),
    t: team !== undefined && m.teams[team].club.short,
    r: team !== undefined && m.teams[1 - team].club.short,
    q: ORDINAL[m.quarter],
    n: count,
    score: `${home.club.short} ${home.score}, ${away.club.short} ${away.score}`,
  }
  return line.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '')
}
