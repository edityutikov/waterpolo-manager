import { RULES } from '../../engine/rules.js'

// 3 נקודות לעבירות אישיות: אחת לבנה, שתיים כתומות (אזהרה), ושלוש אדומות (מורחק עד סוף המשחק)
const TONE = ['', 'bg-foam', 'bg-doubt', 'bg-rope']

export default function FoulDots({ fouls }) {
  const count = Math.min(fouls, RULES.MAX_FOULS)
  return (
    <span role="img" dir="ltr" aria-label={`${count} מתוך ${RULES.MAX_FOULS} עבירות אישיות`} className={`inline-flex shrink-0 gap-0.5 ${count ? '' : 'opacity-50'}`}>
      {Array.from({ length: RULES.MAX_FOULS }, (_, i) => (
        <span key={i} className={`size-2 rounded-full ${i < count ? TONE[count] : 'border border-mist/70'}`} />
      ))}
    </span>
  )
}
