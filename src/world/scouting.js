import { ATTACK_TACTICS, DEFENSE_TACTICS, SPOT_LABELS } from '../data/labels.js'
import { BODY_EFFECT, bodyOf, massOf } from '../data/physique.js'
import { FIELD_SLOTS, SLOTS } from '../data/positions.js'
import { winnerOf } from './cups.js'
import { returnText } from './injuries.js'
import { weakestShooters } from '../engine/coachAI.js'
import { autoLineup, fullLineup, teamStrength } from './lineup.js'
import { isFit, leagueClubIds, rosterOf, squadOf } from './squads.js'
import { effect } from './staff.js'
import { computeStandings } from './standings.js'

const FORM_LENGTH = 5
const KEY_PLAYERS = 2
const MIN_INSIGHTS = 2

const tacticName = (list, id) => list.find((t) => t.id === id).name
const defense = (id) => `"${tacticName(DEFENSE_TACTICS, id)}"`
const attack = (id) => `"${tacticName(ATTACK_TACTICS, id)}"`
const byOverall = (a, b) => b.overall - a.overall || a.id.localeCompare(b.id)

// משחקי העונה של מועדון בכל המפעלים, מהאחרון לראשון. הכרעה בפנדלים היא ניצחון או הפסד.
export function clubResults(career, clubId) {
  return career.fixtures
    .filter((f) => f.result && (f.home === clubId || f.away === clubId))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((f) => {
      const isHome = f.home === clubId
      const { home, away, shootout } = f.result
      const drawn = home === away && !shootout
      return {
        id: f.id,
        comp: f.comp,
        round: f.round,
        date: f.date,
        rivalId: isHome ? f.away : f.home,
        venue: f.neutral ? 'neutral' : isHome ? 'home' : 'away',
        goalsFor: isHome ? home : away,
        goalsAgainst: isHome ? away : home,
        shootout: Boolean(shootout),
        outcome: drawn ? 'D' : winnerOf(f) === clubId ? 'W' : 'L',
      }
    })
}

// ---------- תובנות מאמן ----------

const duelPower = (p) => p.attrs.strength + massOf(bodyOf(p)) * BODY_EFFECT.duel

// ההרכב שיעלה למים, והמדדים שהתובנות נשענות עליהם
function profile(squad, lineup) {
  const byId = new Map(squad.map((p) => [p.id, p]))
  const at = Object.fromEntries(SLOTS.map((s) => [s, byId.get(lineup.starters[s])]))
  const mean = (f) => FIELD_SLOTS.reduce((s, slot) => s + f(at[slot]), 0) / FIELD_SLOTS.length
  return {
    at,
    level: mean((p) => p.overall),
    speed: mean((p) => p.attrs.speed),
    weight: mean((p) => bodyOf(p).weight),
    stamina: SLOTS.reduce((s, slot) => s + at[slot].stamina, 0) / SLOTS.length,
    sharpness: SLOTS.reduce((s, slot) => s + at[slot].sharpness, 0) / SLOTS.length,
    strength: teamStrength(squad, lineup),
  }
}

// פצוע מ-3 הטובים בסגל, שהיה פותח אילו היה כשיר
function missingStar(squad) {
  const healthy = new Set(Object.values(autoLineup(squad.map((p) => ({ ...p, injury: null }))).starters))
  return [...squad].sort(byOverall).slice(0, 3).find((p) => !isFit(p) && healthy.has(p.id))
}

// שורות לפי סדר חשיבות: מה מסוכן ביריבה, ומה כדאי לעשות
function coachInsights(career, squad, me, rival, scorer, limit) {
  const list = []
  const add = (id, text) => list.push({ id, text })
  const { at, strength } = rival

  const star = missingStar(squad)
  if (star) add('injured', `חיסרון משמעותי: ${star.name} (${star.overall}) פצוע, חזרה בעוד ${returnText(career, star)}.`)

  const { weight } = bodyOf(at.CF)
  if (weight >= 98 && duelPower(at.CF) - duelPower(me.at.CB) >= 6)
    add('center', `סנטר דומיננטי: ${at.CF.name}, ${weight} ק״ג, חזק ממגן הסנטר שלך. שקול ${defense('double')}.`)

  if (rival.speed - me.speed >= 3 && rival.weight < me.weight)
    add('fast', `קבוצה מהירה וקלה: סכנת מתפרצות. שקול ${defense('retreat')}.`)

  const lefty = ['RW', 'RD'].map((s) => at[s]).filter((p) => p.hand === 'left' && p.overall >= rival.level).sort(byOverall)[0]
  if (lefty) add('lefty', `שמאלי מסוכן בצד ימין: ${lefty.name} (${lefty.overall}). זריקה מהירה וקשה לחסימה, במיוחד ב-6 על 5.`)

  if (strength.keeper - rival.level >= 3) add('keeper', `שוער בולט: ${at.GK.name} (${at.GK.overall}). עדיף להגיע למצבים קרובים ולא לזרוק מכל מצב.`)
  if (rival.level - strength.keeper >= 5) add('weakKeeper', `השוער הוא נקודת תורפה: ${at.GK.name} (${at.GK.overall}). שווה לנסות ${attack('outside')}.`)

  if (me.speed - rival.speed >= 3) add('slow', `קבוצה איטית ממך: הזדמנות ל${attack('counter')}.`)
  if (rival.stamina < 70) add('tired', `ההרכב שלהם עייף: רעננות ממוצעת ${Math.round(rival.stamina)}.`)
  if (rival.sharpness < 65 && me.sharpness - rival.sharpness >= 5) add('rusty', `ההרכב שלהם חלוד: כושר משחק ממוצע ${Math.round(rival.sharpness)}.`)

  // שחקן קשת חלש בהרבה מהשאר: אפשר לעזוב אותו ולעזור על הסנטר
  const { spot } = weakestShooters(at)
  if (rival.level - at[spot].overall >= 6) add('spot', `${at[spot].name} (${at[spot].overall}) הוא החוליה החלשה בקשת, ב${SPOT_LABELS[spot]}. שקול ${defense('spot')}.`)

  const goals = squad.reduce((s, p) => s + p.season.goals, 0)
  if (scorer && scorer.season.goals >= 5 && scorer.season.goals / goals >= 0.2)
    add('scorer', `תלות בכובש אחד: ${scorer.name} הבקיע ${scorer.season.goals} מתוך ${goals} שערי הסגל.`)

  // אין מספיק תובנות: משווים את שלושת התחומים מולך
  if (list.length < MIN_INSIGHTS) {
    const areas = [['התקפה', 'attack'], ['הגנה', 'defense'], ['שוער', 'keeper']]
      .map(([name, key]) => ({ name, theirs: Math.round(strength[key]), mine: Math.round(me.strength[key]) }))
      .sort((a, b) => b.theirs - b.mine - (a.theirs - a.mine))
    const line = (title, a) => `${title}: ${a.name} (${a.theirs}, אצלך ${a.mine}).`
    const [best, , worst] = areas
    add('strong', line(best.theirs >= best.mine ? 'התחום החזק שלה מולך' : 'חלשה ממך בכל תחום. הפער הקטן ביותר', best))
    if (list.length < MIN_INSIGHTS) add('weak', line(worst.theirs < worst.mine ? 'התחום החלש שלה מולך' : 'לא חלשה ממך באף תחום. הפער הקטן ביותר', worst))
  }
  return list.slice(0, limit)
}

// ---------- הדוח המלא ----------

export function clubReport(career, clubId) {
  const club = career.clubs[clubId]
  const isMine = clubId === career.clubId
  const squad = squadOf(career, clubId)
  // אותה בחירה שהמחשב עושה לפני משחק, ולכן זה ההרכב שיעלה למים
  const lineup = isMine ? career.lineup : autoLineup(squad)
  const byId = new Map((isMine ? rosterOf(career) : squad).map((p) => [p.id, p]))
  const starters = SLOTS.filter((slot) => lineup.starters[slot]).map((slot) => ({ slot, player: byId.get(lineup.starters[slot]) }))
  const starting = new Set(Object.values(lineup.starters))

  const table = computeStandings(
    leagueClubIds(career, club.leagueId),
    career.fixtures.filter((f) => f.comp === 'league' && f.leagueId === club.leagueId),
  )
  const position = table.findIndex((r) => r.clubId === clubId) + 1
  const record = table[position - 1]
  const results = clubResults(career, clubId)
  const scorer = squad.filter((p) => p.season.goals > 0).sort((a, b) => b.season.goals - a.season.goals || a.season.apps - b.season.apps || a.id.localeCompare(b.id))[0]

  // בלי אנליסט הדוח בסיסי, בלי תובנות
  const limit = effect(career, 'analyst', 'insights', career.clubId)
  const insights = () => {
    const mySquad = rosterOf(career)
    return coachInsights(career, squad, profile(mySquad, fullLineup(career.lineup, mySquad)), profile(squad, lineup), scorer, limit)
  }
  return {
    club,
    isMine,
    record,
    position: record.played ? position : null,
    form: results.slice(0, FORM_LENGTH),
    // מפגשים מול הקבוצה שלי, מנקודת המבט שלי
    meetings: isMine ? [] : clubResults(career, career.clubId).filter((r) => r.rivalId === clubId),
    insights: isMine || !limit ? [] : insights(),
    starters,
    others: squad.filter((p) => !starting.has(p.id)).sort(byOverall),
    keyIds: [...squad].sort(byOverall).slice(0, KEY_PLAYERS).map((p) => p.id),
    scorerId: scorer?.id ?? null,
  }
}
