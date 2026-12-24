'use client'
import { useDirection } from './Design'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowDown, ChevronLeft, ChevronRight, X, ScanLine } from 'lucide-react'
import type { Story, Lang } from '../../../contracts/model'
import { MotionLayer } from './motion/MotionLayer'
import { textIn, authorLine, date, number } from '../reader'

export function Frontispiece({
  post,
  lang,
  showAuthor,
  about,
  dialogOpen,
}: {
  post: Story
  lang: Lang
  showAuthor: boolean
  about: () => void
  dialogOpen: boolean
}) {
  const t = (fa: string, en: string) => (lang === 'fa' ? fa : en)
  const [current, setCurrent] = useState<number | null>(null)
  const start = useRef<HTMLButtonElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const motion = post.artwork?.motion
  const cover = motion?.scene === 'rail' ? motion.background : post.cover
  const mobile = motion?.scene === 'rail' ? motion.mobileBackground : post.artwork?.mobile
  const points = post.artwork?.stops ?? []
  const stop = current === null ? undefined : points[current]
  const exploring = !!stop
  const direction = useDirection(lang)
  const heading = textIn(post.title, lang).replaceAll('-', '‑')
  const change = (dir: number) => setCurrent((i) => ((i ?? 0) + points.length + dir) % points.length)
  useEffect(() => {
    if (!exploring) return
    bar.current
      ?.querySelector<HTMLButtonElement>('.questionControls button')
      ?.focus({ preventScroll: true })
    function key(e: KeyboardEvent) {
      if (!bar.current?.contains(document.activeElement) || document.querySelector('dialog[open]'))
        return
      if (e.key === 'Escape') {
        setCurrent(null)
        start.current?.focus({ preventScroll: true })
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        change((e.key === 'ArrowLeft') === (lang === 'fa') ? 1 : -1)
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [exploring, lang, points.length])
  return (
    <div ref={bar} className={'frontispiece' + (exploring ? ' exploring' : '')}>
      <picture>
        {mobile && <source media="(max-aspect-ratio: 1/1)" srcSet={mobile} />}
        <img src={cover} alt={textIn(post.alt, lang)} fetchPriority="high" width={1860} height={846} />
      </picture>
      {mobile && (
        <div
          className="upperPrint"
          style={{ backgroundImage: 'url(' + JSON.stringify(mobile) + ')' }}
          aria-hidden
        />
      )}
      {motion && <MotionLayer config={motion} lang={lang} blocked={dialogOpen} />}
      <div className="coverType" inert={exploring}>
        <div className="dateline">
          <strong>{textIn(post.category, lang)}</strong>
          <i />
          <time dateTime={post.date}>{date(post.date, lang)}</time>
        </div>
        <h1 dir={direction(heading)}>{heading}</h1>
        <div className="signature">
          {showAuthor && (
            <>
              <button onClick={about}>{authorLine(post.author, lang)}</button>
              <i />
            </>
          )}
          <span>
            {number(post.minutes, lang)} {t('دقیقه مطالعه', 'min read')}
          </span>
        </div>
      </div>
      {stop && (
        <>
          <div className="landmarks">
            {points.map((p, i) => (
              <button
                key={i}
                aria-label={textIn(p.label, lang)}
                aria-pressed={i === current}
                onClick={() => setCurrent(i)}
                style={{ '--x': p.position[0] + '%', '--y': p.position[1] + '%' } as CSSProperties}
              >
                {number(i + 1, lang, 2)}
              </button>
            ))}
          </div>
          <section className="question">
            <div className="questionControls">
              <button className="icon" aria-label={t('قبلی', 'Previous')} onClick={() => change(-1)}>
                {lang === 'fa' ? <ChevronRight /> : <ChevronLeft />}
              </button>
              <span dir="ltr">
                {number((current ?? 0) + 1, lang, 2)} / {number(points.length, lang, 2)}
              </span>
              <button className="icon" aria-label={t('بعدی', 'Next')} onClick={() => change(1)}>
                {lang === 'fa' ? <ChevronLeft /> : <ChevronRight />}
              </button>
            </div>
            <div aria-live="polite">
              <h2>{textIn(stop.label, lang)}</h2>
              <p>{textIn(stop.copy, lang)}</p>
            </div>
            <a className="begin" href={'#block-' + stop.block} onClick={() => setCurrent(null)}>
              {t('خواندن این بخش', post.englishBrief ? 'Read section in Persian' : 'Read section')}
              <ArrowDown size={17} />
            </a>
          </section>
        </>
      )}
      <div className="coverLinks">
        {!exploring && (
          <a className="begin" href="#article">
            {t('خواندن نوشته', post.englishBrief ? 'Read summary' : 'Read story')}
            <ArrowDown size={17} />
          </a>
        )}
        {points.length > 0 && (
          <button
            className="unfold"
            ref={start}
            aria-expanded={exploring}
            onClick={() => setCurrent(exploring ? null : 0)}
          >
            {exploring ? <X size={17} /> : <ScanLine size={18} />}
            {exploring ? t('بازگشت به جلد', 'Back to cover') : t('کاوش در جلد', 'Explore cover')}
          </button>
        )}
      </div>
    </div>
  )
}
