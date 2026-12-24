import { useDirection } from './Design'
import { useEffect, useRef, type ReactNode } from 'react'
import { ArrowRight, ArrowLeft, X } from 'lucide-react'
import { textIn, authorNames, type Listing } from '../reader'
import type { Lang, Theme } from '../../../contracts/model'

export function Drawer({
  title,
  children,
  close,
  lang,
}: {
  title: string
  children: ReactNode
  close: () => void
  lang: Lang
}) {
  const ref = useRef<HTMLElement>(null)
  const dismiss = useRef(close)
  useEffect(() => {
    dismiss.current = close
  }, [close])
  useEffect(() => {
    const node = ref.current!
    const trigger = document.activeElement
    node.querySelector<HTMLElement>('input')?.focus()
    if (!node.contains(document.activeElement)) node.querySelector('button')?.focus()
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        dismiss.current()
        if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true })
      }
    }
    function outside(e: Event) {
      if (e.target instanceof Node && !node.contains(e.target)) dismiss.current()
    }
    document.addEventListener('keydown', escape)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('keydown', escape)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [])
  return (
    <aside className="readerDrawer" ref={ref} id="reader-drawer" aria-label={title}>
      <div className="drawerHead">
        <h2>{title}</h2>
        <button
          type="button"
          className="icon"
          aria-label={lang === 'fa' ? 'بستن' : 'Close'}
          onClick={close}
        >
          <X />
        </button>
      </div>
      {children}
    </aside>
  )
}

export function About({
  archive,
  theme,
  lang,
  posts,
}: {
  archive: string
  theme: Theme
  lang: Lang
  posts: Listing[]
}) {
  const fa = lang === 'fa'
  const direction = useDirection(lang)
  const about = theme.about
  const Arrow = fa ? ArrowLeft : ArrowRight
  const authors = [...new Set(posts.flatMap((p) => authorNames(p.author, lang)))]
  return (
    <section className="aboutPage">
      <div className="aboutIntro">
        <div>
          <div className="sectionLabel">{fa ? 'دربارهٔ نشریه' : 'About the publication'}</div>
          <h1 dir={direction(about?.title[lang] ?? textIn(theme.brand, lang))}>
            {about?.title[lang] ?? textIn(theme.brand, lang)}
          </h1>
          <p dir={direction(textIn(theme.description, lang))}>{textIn(theme.description, lang)}</p>
          <a href={'/' + lang + '/' + archive}>
            {fa ? 'مرور نوشته‌ها' : 'Explore stories'}
            <Arrow size={19} />
          </a>
        </div>
        {about?.cover && (
          <img src={about.cover} alt={about.alt?.[lang] ?? ''} width={1536} height={1024} />
        )}
      </div>
      {about?.sections.map(({ heading, copy }, i) => (
        <section className="aboutRow" key={i}>
          <h2 dir={direction(textIn(heading, lang))}>{textIn(heading, lang)}</h2>
          <p dir={direction(textIn(copy, lang))}>{textIn(copy, lang)}</p>
        </section>
      ))}
      {theme.showAuthor && authors.length > 0 && (
        <section className="aboutRow">
          <h2>{fa ? 'نویسندگان اخیر' : 'Recent contributors'}</h2>
          <p>{new Intl.ListFormat(lang).format(authors.slice(0, 12))}</p>
        </section>
      )}
    </section>
  )
}
