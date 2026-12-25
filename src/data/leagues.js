// flag: שלושה צבעים לפס דגל קטן (אמוג'י דגלים לא מוצג ב-Windows)
export const LEAGUES = [
  { id: 'isr', country: 'ישראל', name: 'ליגת העל', flag: ['#ffffff', '#1d4fb8', '#ffffff'] },
  { id: 'hun', country: 'הונגריה', name: 'OB I', flag: ['#cd2a3e', '#ffffff', '#436f4d'] },
  { id: 'cro', country: 'קרואטיה', name: 'Prva HVL', flag: ['#e0332b', '#ffffff', '#1b2f92'] },
  { id: 'srb', country: 'סרביה', name: 'Super Liga', flag: ['#c6363c', '#0c4076', '#ffffff'] },
  { id: 'ita', country: 'איטליה', name: 'Serie A1', flag: ['#00924a', '#ffffff', '#ce2b37'] },
  { id: 'esp', country: 'ספרד', name: 'División de Honor', flag: ['#c60b1e', '#ffc400', '#c60b1e'] },
  { id: 'gre', country: 'יוון', name: 'A1 Ethniki', flag: ['#1b5fb5', '#ffffff', '#1b5fb5'] },
  { id: 'mne', country: 'מונטנגרו', name: 'Prva Liga', flag: ['#d3ae3b', '#c40308', '#d3ae3b'] },
]

export const LEAGUE_BY_ID = Object.fromEntries(LEAGUES.map((l) => [l.id, l]))
