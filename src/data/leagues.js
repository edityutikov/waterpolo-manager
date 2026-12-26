// flag: שלושה צבעים לפס דגל קטן (אמוג'י דגלים לא מוצג ב-Windows)
// foreignCap: כמה זרים מותרים בסגל כולו של מועדון בליגה
export const LEAGUES = [
  { id: 'isr', country: 'ישראל', name: 'ליגת העל', foreignCap: 2, flag: ['#ffffff', '#1d4fb8', '#ffffff'] },
  { id: 'hun', country: 'הונגריה', name: 'OB I', foreignCap: 4, flag: ['#cd2a3e', '#ffffff', '#436f4d'] },
  { id: 'cro', country: 'קרואטיה', name: 'Prva HVL', foreignCap: 3, flag: ['#e0332b', '#ffffff', '#1b2f92'] },
  { id: 'srb', country: 'סרביה', name: 'Super Liga', foreignCap: 4, flag: ['#c6363c', '#0c4076', '#ffffff'] },
  { id: 'ita', country: 'איטליה', name: 'Serie A1', foreignCap: 3, flag: ['#00924a', '#ffffff', '#ce2b37'] },
  { id: 'esp', country: 'ספרד', name: 'División de Honor', foreignCap: 4, flag: ['#c60b1e', '#ffc400', '#c60b1e'] },
  { id: 'gre', country: 'יוון', name: 'A1 Ethniki', foreignCap: 2, flag: ['#1b5fb5', '#ffffff', '#1b5fb5'] },
  { id: 'mne', country: 'מונטנגרו', name: 'Prva Liga', foreignCap: 3, flag: ['#d3ae3b', '#c40308', '#d3ae3b'] },
]

export const LEAGUE_BY_ID = Object.fromEntries(LEAGUES.map((l) => [l.id, l]))
