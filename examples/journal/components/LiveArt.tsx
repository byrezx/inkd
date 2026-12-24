import type { StreamHead } from '../../../contracts/live'
import type { Lang } from '../../../contracts/model'
import { textIn } from '../reader'

function Signal() {
  return (
    <svg viewBox="0 0 700 428" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <rect width="700" height="428" fill="#162643" />
      <circle cx="435" cy="191" r="120" fill="#ff7248" />
      {Array.from({ length: 65 }, (_, i) => (
        <path
          key={i}
          d={`M-10 ${222 + i * 4} C168 ${370 - i * 2} 227 ${53 + i * 6} 358 ${150 + i * 4.7} S590 ${330 + i * 2} 710 ${84 + i * 6}`}
          fill="none"
          stroke="#ffddb0"
          strokeWidth="1.3"
        />
      ))}
    </svg>
  )
}

export function liveCover(head: StreamHead, lang: Lang) {
  if (head.cover) return { src: head.cover.src, alt: textIn(head.cover.alt, lang) }
  if (head.illustration !== 'observatory') return
  return {
    src: '/ridge.webp',
    alt:
      lang === 'fa'
        ? 'شهابی سبز بر فراز گنبد سفید رصدخانه‌ای کوهستانی.'
        : 'A green meteor streaks over the white dome of a mountain observatory.',
    width: 1536,
    height: 1024,
  }
}

export function LiveArt({
  head,
  lang,
  priority = false,
}: {
  head: StreamHead
  lang: Lang
  priority?: boolean
}) {
  const cover = liveCover(head, lang)
  const meteor = !head.cover && head.illustration === 'observatory'
  return (
    <div className={meteor ? 'liveArt meteor' : 'liveArt'} data-state={head.state}>
      {cover ? (
        <img {...cover} fetchPriority={priority ? 'high' : 'auto'} referrerPolicy="no-referrer" />
      ) : (
        <Signal />
      )}
    </div>
  )
}
