// flag: פסים [צבע, עובי] מלמעלה למטה, או משמאל לימין כש-vertical. emblem: ציור מעל הפסים (Flag.jsx).
// אמוג'י דגלים לא מוצג ב-Windows, ולכן הדגלים מצוירים.
// foreignCap: כמה זרים מותרים בסגל כולו של מועדון בליגה
// playoff: כמה משחקים לכל היותר בסדרת חצי הגמר ובסדרת הגמר. 1 = פיינל-פור במגרש ניטרלי.
const GREEK_STRIPES = Array.from({ length: 9 }, (_, i) => [i % 2 ? '#ffffff' : '#0d5eaf', 1])

export const LEAGUES = [
  { id: 'isr', country: 'ישראל', name: 'ליגת העל', foreignCap: 2, playoff: [1, 1], flag: { stripes: [['#ffffff', 3], ['#1d4fb8', 5], ['#ffffff', 16], ['#1d4fb8', 5], ['#ffffff', 3]], emblem: 'star' } },
  { id: 'hun', country: 'הונגריה', name: 'OB I', foreignCap: 4, playoff: [3, 5], flag: { stripes: [['#cd2a3e', 1], ['#ffffff', 1], ['#436f4d', 1]] } },
  { id: 'cro', country: 'קרואטיה', name: 'Prva HVL', foreignCap: 3, playoff: [3, 5], flag: { stripes: [['#e0332b', 1], ['#ffffff', 1], ['#1b2f92', 1]], emblem: 'checkers' } },
  { id: 'srb', country: 'סרביה', name: 'Super Liga', foreignCap: 4, playoff: [3, 5], flag: { stripes: [['#c6363c', 1], ['#0c4076', 1], ['#ffffff', 1]], emblem: 'shield' } },
  { id: 'ita', country: 'איטליה', name: 'Serie A1', foreignCap: 3, playoff: [3, 5], flag: { vertical: true, stripes: [['#00924a', 1], ['#ffffff', 1], ['#ce2b37', 1]] } },
  { id: 'esp', country: 'ספרד', name: 'División de Honor', foreignCap: 4, playoff: [3, 3], flag: { stripes: [['#c60b1e', 1], ['#ffc400', 2], ['#c60b1e', 1]], emblem: 'arms' } },
  { id: 'gre', country: 'יוון', name: 'A1 Ethniki', foreignCap: 2, playoff: [3, 5], flag: { stripes: GREEK_STRIPES, emblem: 'cross' } },
  { id: 'mne', country: 'מונטנגרו', name: 'Prva Liga', foreignCap: 3, playoff: [3, 5], flag: { stripes: [['#c40308', 1]], emblem: 'eagle' } },
]

export const LEAGUE_BY_ID = Object.fromEntries(LEAGUES.map((l) => [l.id, l]))
