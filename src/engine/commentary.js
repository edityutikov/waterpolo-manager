import { RULES } from './rules.js'

export const surname = (p) => p.name.split(' ').slice(1).join(' ') || p.name

// {p} שחקן, {o} שחקן נוסף, {t} הקבוצה, {r} היריבה
const LINES = {
  start: ['הכדור במרכז, הרבע ה{q} יוצא לדרך!', 'שורקים! רבע {q} מתחיל.'],
  swimoff: ['{p} מנצח בזינוק, הכדור אצל {t}.', '{p} ראשון לכדור!'],
  goal: ['שער! {p} מוצא את הרשת ל{t}!', 'גול של {p}! {score}', '{p} קורע את הרשת! {score}', 'שערררר! {p} לא מרחם. {score}'],
  goalAssist: ['מסירה נהדרת של {o}, ו{p} מסיים ברשת! {score}', '{o} מצא את {p}, וזה שער! {score}'],
  goalFar: ['{p} מפציץ מרחוק, שער אדיר! {score}', 'טיל של {p} מחוץ ל-6 מטר! {score}'],
  goalPower: ['{t} מנצלת את היתרון המספרי, {p} כובש! {score}', '6 על 5 מושלם, {p} מסיים. {score}'],
  goalCounter: ['{p} מסיים את המתפרצת ברשת! {score}', 'מתפרצת קטלנית של {t}, {p} כובש! {score}'],
  goalSeven: ['ההימור משתלם! {t} עם שחקן שביעי, ו{p} כובש! {score}', 'אין מי שישמור על כולם, {p} פנוי וכובש! {score}'],
  goalEmpty: ['אין שוער ב{r}! {p} שולח לשער הריק וכובש! {score}', '{p} מעניש את {r}, שער לרשת ריקה! {score}'],
  emptyShot: ['{p} רואה שער ריק ומנסה מרחוק!', 'השער של {r} ריק, {p} זורק מרחוק!'],
  emptyMiss: ['{p} מחמיץ את השער הריק! {r} ניצלת.', 'הכדור של {p} חולף ליד השער הריק!'],
  pullOn: ['{t} מוציאה את השוער! {p} עולה להתקפה כשחקן שביעי.'],
  pullOff: ['{t} מחזירה את השוער, {p} חוזר לשער.'],
  pullAuto: ['{t} כבר לא בפיגור, ו{p} חוזר לשמור על השער.'],
  pullLost: ['הפער גדל, ו{t} מחזירה את {p} לשער.'],
  goalPenalty: ['{p} לא מחמיץ מ-5 מטר! {score}', 'פנדל מדויק של {p}. {score}'],
  save: ['הצלה של {p}!', '{p} עולה גבוה ועוצר!', '{p} קורא את הזריקה של {o} ותופס.'],
  rebound: ['{p} הודף, הכדור חופשי!', 'הצלה חלקית של {p}, מאבק על הריבאונד!'],
  corner: ['{p} הודף לקרן, הכדור נשאר אצל {r}.'],
  counterSave: ['{p} עוצר את המתפרצת! הצלה ענקית מול {o}!', '{p} גדול מול {o} ומציל את {t}!'],
  penaltySave: ['{p} עוצר פנדל! איזו הצלה!'],
  miss: ['{p} זורק החוצה.', 'הזריקה של {p} חולפת ליד הקורה.'],
  post: ['קורה! {p} כמעט כבש.', 'הכדור של {p} פוגע בקורה!'],
  block: ['{p} חוסם את הזריקה של {o}!', 'ידיים למעלה, {p} חוסם!'],
  steal: ['{p} חוטף ל{o}!', 'חטיפה של {p}, {t} יוצאת קדימה.'],
  intercept: ['{p} קורא את המסירה וחוטף!', 'מסירה לא טובה של {o}, {p} שם.'],
  direct: ['עבירה על {p} מחוץ ל-6 מטר, והוא זורק ישר!', 'זריקה ישירה של {p} מחוץ ל-6 מטר!'],
  counter1v0: ['מתפרצת 1 על 0! {p} לבד מול השוער!', '{p} בורח לכולם, 1 על 0!'],
  counter2v1: ['מתפרצת 2 על 1! {p} ו{o} מול מגן אחד!', '{t} יוצאת מהר, 2 על 1!'],
  counter3v2: ['מתפרצת 3 על 2 של {t}!', '{t} רצה קדימה ביתרון, 3 על 2!'],
  counterStopped: ['{t} חזרה בזמן ובלמה את המתפרצת.', 'ההגנה של {t} הסתדרה, אין מתפרצת.'],
  exclusion: [`הרחקה! {p} יוצא ל-${RULES.EXCLUSION_SECONDS} שניות (אישית {n}).`, 'השופט שורק: {p} מורחק. {r} ב-6 על 5.'],
  foulOut: ['דגל אדום! {p} עם 3 אישיות, סיים את המשחק.'],
  hurtDuel: ['{p} נפגע במאבק ויוצא מהמים! {o} נכנס במקומו.', 'פציעה ב{t}: {p} לא יכול להמשיך, {o} מחליף אותו.'],
  hurtBlock: ['{p} חטף את הזריקה בחסימה ונפצע. {o} נכנס במקומו.'],
  reenter: ['{p} חוזר למים, {t} שוב מלאה.'],
  penalty: ['פנדל ל{r}! עבירה של {p} בתוך 6 המטר.'],
  shotClock: [`${RULES.SHOT_CLOCK} שניות עברו! {t} מאבדת את הכדור.`],
  timeout: ['פסק זמן של {t}.'],
  talkGood: ['{c}, ו{t} מגיבה מצוין!', '{c}, ורואים את זה במים אצל {t}.'],
  talkMeh: ['{c}, ו{t} כמעט לא מגיבה.'],
  talkBad: ['{c}, אבל זה לא עובד על {t}.'],
  soloGood: ['{c}, ו{p} מתעורר!', '{c}, ו{p} מגיב מצוין.'],
  soloMeh: ['{c}, ו{p} מהנהן וממשיך כרגיל.'],
  soloBad: ['{c}, אבל {p} רק נלחץ מזה.'],
  sub: ['חילוף ב{t}: {p} נכנס במקום {o}.'],
  quarterEnd: ['סוף הרבע ה{q}. {score}'],
  shootoutStart: ['תיקו בתום 4 רבעים. הולכים לפנדלים!'],
  shootoutGoal: ['{p} כובש בפנדל!', '{p} שם אותו בפנים.'],
  shootoutMiss: ['{p} מחמיץ!', 'הפנדל של {p} לא נכנס.'],
  shootoutEnd: ['{t} מנצחת בפנדלים!'],
  final: ['המשחק נגמר! {score}'],
}

const COACH = { encourage: 'המאמן מעודד', scold: 'המאמן דורש יותר', praise: 'המאמן משבח', calm: 'המאמן מרגיע', push: 'המאמן דוחף קדימה' }
const ORDINAL = ['', 'ראשון', 'שני', 'שלישי', 'רביעי']

export function describe(m, type, { player, other, team, count, talk } = {}) {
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
    c: COACH[talk],
    score: `${home.club.short} ${home.score}, ${away.club.short} ${away.score}`,
  }
  return line.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '')
}
