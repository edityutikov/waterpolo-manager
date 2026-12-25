const emptyRow = (clubId) => ({ clubId, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0, form: [] })

function addResult(row, goalsFor, goalsAgainst) {
  row.played++
  row.gf += goalsFor
  row.ga += goalsAgainst
  if (goalsFor > goalsAgainst) {
    row.won++
    row.points += 3
    row.form.push('W')
  } else if (goalsFor === goalsAgainst) {
    row.drawn++
    row.points += 1
    row.form.push('D')
  } else {
    row.lost++
    row.form.push('L')
  }
}

// מיון: נקודות, הפרש שערים, שערי זכות, ולבסוף מזהה (ליציבות).
export function computeStandings(clubIds, fixtures) {
  const rows = Object.fromEntries(clubIds.map((id) => [id, emptyRow(id)]))
  for (const f of fixtures) {
    if (!f.result || !rows[f.home] || !rows[f.away]) continue
    addResult(rows[f.home], f.result.home, f.result.away)
    addResult(rows[f.away], f.result.away, f.result.home)
  }
  return Object.values(rows).sort(
    (a, b) =>
      b.points - a.points || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || a.clubId.localeCompare(b.clubId, 'en', { numeric: true }),
  )
}

export function topScorers(players, clubIds, limit = 20) {
  const inLeague = new Set(clubIds)
  return Object.values(players)
    .filter((p) => inLeague.has(p.clubId) && p.season.goals > 0)
    .sort((a, b) => b.season.goals - a.season.goals || a.season.apps - b.season.apps || a.id.localeCompare(b.id))
    .slice(0, limit)
}
