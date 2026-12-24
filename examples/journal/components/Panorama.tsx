import { textIn } from '../reader'
import { useDirection } from './Design'
import { Pause, Play } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { Lang, Story } from '../../../contracts/model'

type Props = {
  lang: Lang
  post: Story
  byline: ReactNode
  actions: ReactNode
}

function Cover({ post, lang }: Pick<Props, 'post' | 'lang'>) {
  const animated = post.cover === '/relay.svg'
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!animated) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setPlaying(!motion.matches)
    sync()
    motion.addEventListener('change', sync)
    return () => motion.removeEventListener('change', sync)
  }, [animated])
  const label =
    lang === 'fa'
      ? playing
        ? 'توقف پویانمایی'
        : 'پخش پویانمایی'
      : playing
        ? 'Pause animation'
        : 'Play animation'
  return (
    <figure className={'panoramaCover' + (animated ? '' : ' printCover')}>
      <img
        src={post.cover + (playing && animated ? '#play' : '')}
        alt={textIn(post.alt, lang)}
        width={1440}
        height={524}
        fetchPriority="high"
      />
      {animated && (
        <button
          type="button"
          className="coverPlayback"
          aria-label={label}
          title={label}
          onClick={() => setPlaying((value) => !value)}
        >
          {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
        </button>
      )}
    </figure>
  )
}

export function Panorama({ lang, post, byline, actions }: Props) {
  const direction = useDirection(lang)
  return (
    <section className="panorama">
      <div className="panoramaIntro">
        <div className="sectionLabel">{textIn(post.category, lang)}</div>
        <h1 dir={direction(textIn(post.title, lang))}>{textIn(post.title, lang)}</h1>
        <p dir={direction(textIn(post.deck, lang))}>{textIn(post.deck, lang)}</p>
        <div className="panoramaMeta">
          {byline}
          {actions}
        </div>
      </div>
      <Cover post={post} lang={lang} />
    </section>
  )
}
