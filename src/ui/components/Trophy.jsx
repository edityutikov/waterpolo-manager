// גביע אחד לכל תואר: צלחת עם זר לאליפות, גביע עם ידיות לגביע המדינה, וגביע גבוה עם אוזניים לליגת האלופות.
// won = הקבוצה זכתה בו לפחות פעם אחת. בלי זכייה מוצגת צללית.
const TONES = {
  league: ['#ffe27a', '#e2a81f', '#9a6b0c'],
  cup: ['#f2f7fa', '#b4c6d1', '#6f8796'],
  euro: ['#c9f1fb', '#58b9d6', '#1f6f8c'],
}
const EMPTY = ['#24506a', '#1c4159', '#17384c']

const SHAPES = {
  league: ([light, mid, dark]) => (
    <>
      <circle cx="32" cy="27" r="21" fill={mid} stroke={dark} strokeWidth="1.5" />
      <circle cx="32" cy="27" r="15.5" fill={light} stroke={dark} strokeWidth="1" />
      <path d="M19 33 q4.3 -4.5 8.6 0 t8.6 0 t8.6 0 M22 38.5 q3.4 -3.5 6.7 0 t6.7 0 t6.7 0" fill="none" stroke={mid} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M32 14.5 l2.5 5 5.5 .8 -4 3.9 1 5.5 -5 -2.6 -5 2.6 1 -5.5 -4 -3.9 5.5 -.8 Z" fill={dark} />
      <path d="M24 47 h16 l3 8 h-22 Z" fill={mid} stroke={dark} strokeWidth="1.5" strokeLinejoin="round" />
    </>
  ),
  cup: ([light, mid, dark]) => (
    <>
      <path d="M18 13 H8 q0 15 13 17 M46 13 h10 q0 15 -13 17" fill="none" stroke={mid} strokeWidth="4" strokeLinecap="round" />
      <path d="M16 7 H48 V20 Q48 37 32 39 Q16 37 16 20 Z" fill={mid} stroke={dark} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M21 10 h6 v22 q-6 -3 -6 -12 Z" fill={light} />
      <path d="M29.5 38 h5 v8 h-5 Z" fill={dark} />
      <path d="M22 46 h20 v4 h4 v6 H18 v-6 h4 Z" fill={mid} stroke={dark} strokeWidth="1.5" strokeLinejoin="round" />
    </>
  ),
  euro: ([light, mid, dark]) => (
    <>
      <path d="M22 8 Q5 9 9 23 Q12 33 24 34 M42 8 Q59 9 55 23 Q52 33 40 34" fill="none" stroke={mid} strokeWidth="4.5" strokeLinecap="round" />
      <path d="M20 5 H44 L42 26 Q40 38 35 42 V49 H29 V42 Q24 38 22 26 Z" fill={mid} stroke={dark} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M24.5 8 h5 l1 28 q-4 -4 -4.6 -11 Z" fill={light} />
      <path d="M24 49 h16 l3 7 H21 Z" fill={dark} />
    </>
  ),
}

export default function Trophy({ type, won = true, className = 'size-14' }) {
  return (
    <svg viewBox="0 0 64 60" aria-hidden="true" className={`shrink-0 ${className}`}>
      {SHAPES[type](won ? TONES[type] : EMPTY)}
    </svg>
  )
}
