import { assignPortraits } from '../art/portraits.js'

// הפורטרט של כל שחקן ננעל בשמירה: face = שם התמונה, mirrored = מוצגת בשיקוף (רק כשצריך).
// הפנים לא מתחלפות כשמישהו מצטרף או עוזב. היחיד שמקבל פנים חדשות הוא מי שבגר (agePlayer מוחק את face).

const keyOf = (p) => (p.mirrored ? `${p.face}*` : p.face)

// נועל פנים לכל מי שעוד אין לו, בלי כפילויות במועדון.
// joined = מזהים של מי שהצטרף עכשיו למועדון: אם הפנים שלו כבר תפוסות שם, הוא יוצג מעכשיו בשיקוף.
export function lockFaces(career, joined = []) {
  const youth = [...career.youth.u18, ...career.youth.u16]
  const free = Object.values(career.freeAgents)
  const arrivals = new Set(joined)
  const all = [...Object.values(career.players), ...youth, ...free]
  if (!arrivals.size && all.every((p) => p.face)) return career

  const groups = new Map([[career.clubId, youth.slice()]])
  for (const p of [...Object.values(career.players), ...free]) {
    if (!groups.has(p.clubId)) groups.set(p.clubId, [])
    groups.get(p.clubId).push(p)
  }
  const changed = new Map()
  for (const squad of groups.values()) {
    const settled = squad.filter((p) => p.face && !arrivals.has(p.id))
    const used = new Set(settled.map(keyOf))
    const place = (p) => {
      const next = used.has(keyOf(p)) ? { ...p, mirrored: !p.mirrored } : p
      used.add(keyOf(next))
      changed.set(p.id, next)
    }
    for (const p of squad) if (p.face && arrivals.has(p.id)) place(p)
    const missing = squad.filter((p) => !p.face)
    if (!missing.length) continue
    const names = assignPortraits(missing, { taken: squad.flatMap((p) => p.face ?? []) })
    for (const p of missing) place({ ...p, face: names.get(p.id) })
  }
  if (!changed.size) return career
  const swap = (list) => list.map((p) => changed.get(p.id) ?? p)
  const map = (players) => Object.fromEntries(Object.entries(players).map(([id, p]) => [id, changed.get(id) ?? p]))
  return { ...career, players: map(career.players), freeAgents: map(career.freeAgents), youth: { ...career.youth, u18: swap(career.youth.u18), u16: swap(career.youth.u16) } }
}
