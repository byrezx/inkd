import { memo, useState, useEffect } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react'
import type { Lang, Story, Sequence, Figure } from '../../../contracts/model'
import { useDirection } from './Design'
import { textIn, number } from '../reader'
import { Evidence } from './Evidence'

type Block = Story['blocks'][number]
export function blockText(block: Block, lang: Lang) {
  switch (block.type) {
    case 'figure':
      return textIn(block.caption, lang)
    case 'heading':
      return textIn(block.label, lang)
    case 'list':
      return block.items.map((item) => textIn(item, lang)).join(' · ')
    case 'code':
      return block.code
    case 'table':
      return [block.caption, ...block.columns, ...block.rows.flat()]
        .map((cell) => cell?.[lang])
        .filter(Boolean)
        .join(' · ')
    case 'sequence':
      return [
        textIn(block.label, lang),
        ...block.steps.flatMap((step) => [textIn(step.label, lang), textIn(step.copy, lang), textIn(step.preview, lang)]),
      ].join(' ')
    case 'quote':
    case 'text':
      return textIn(block.copy, lang)
  }
}

function Walkthrough({ block, lang, id }: { block: Sequence; lang: Lang; id: string }) {
  const [index, setIndex] = useState(0)
  const fa = lang === 'fa'
  const Previous = fa ? ArrowRight : ArrowLeft
  const Next = fa ? ArrowLeft : ArrowRight
  const step = block.steps[index]
  const last = index === block.steps.length - 1
  return (
    <figure className="sequence" id={id} aria-label={textIn(block.label, lang)}>
      <ol className="sequenceTranscript">
        {block.steps.map((item, i) => (
          <li key={i}>
            <strong>{textIn(item.label, lang)}</strong>
            <p>{textIn(item.copy, lang)}</p>
            <p>
              {textIn(block.label, lang)} — {textIn(item.preview, lang)}
            </p>
          </li>
        ))}
      </ol>
      <div className="sequenceSteps" role="group" aria-label={fa ? 'مراحل' : 'Steps'}>
        {block.steps.map((item, i) => (
          <button
            key={i}
            type="button"
            aria-current={index === i ? 'step' : undefined}
            aria-label={number(i + 1, lang) + ' ' + textIn(item.label, lang)}
            onClick={() => setIndex(i)}
          >
            <span>{number(i + 1, lang, 2)}</span>
          </button>
        ))}
      </div>
      <div aria-live="polite" aria-atomic="true">
        <div className="stepBody">
          <strong>{textIn(step.label, lang)}</strong>
          <p>{textIn(step.copy, lang)}</p>
        </div>
        <div className="stepPreview">
          <span>{textIn(block.label, lang)}</span>
          <p>{textIn(step.preview, lang)}</p>
        </div>
      </div>
      <div className="stepControls">
        <button type="button" disabled={index === 0} onClick={() => setIndex(index - 1)}>
          <Previous size={16} />
          {fa ? 'قبلی' : 'Back'}
        </button>
        <span>
          {number(index + 1, lang)} / {number(block.steps.length, lang)}
        </span>
        <button type="button" onClick={() => setIndex(last ? 0 : index + 1)}>
          {last ? (fa ? 'از ابتدا' : 'Replay') : fa ? 'بعدی' : 'Next'}
          <Next size={16} />
        </button>
      </div>
    </figure>
  )
}

function Citation({ id, label, content }: { id: string; label: string; content: string }) {
  const [anchor, setAnchor] = useState<{ x: number; y: number; up: boolean }>()
  function reveal(link: HTMLAnchorElement) {
    const pos = link.getBoundingClientRect()
    setAnchor({
      x: Math.min(innerWidth - 176, Math.max(176, pos.left + pos.width / 2)),
      y: pos.top > 275 ? pos.top - 10 : pos.bottom + 10,
      up: pos.top > 275,
    })
  }
  useEffect(() => {
    if (!anchor) return
    const hide = () => setAnchor(undefined)
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hide()
    }
    window.addEventListener('scroll', hide, { once: true })
    window.addEventListener('keydown', escape)
    window.addEventListener('resize', hide, { once: true })
    return () => {
      window.removeEventListener('scroll', hide)
      window.removeEventListener('resize', hide)
      window.removeEventListener('keydown', escape)
    }
  }, [anchor])
  return (
    <sup>
      <a
        href={'#note-' + id}
        id={'cite-' + id}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') reveal(e.currentTarget)
        }}
        onPointerLeave={() => setAnchor(undefined)}
        onFocus={(e) => {
          if (e.currentTarget.matches(':focus-visible')) reveal(e.currentTarget)
        }}
        onClick={() => setAnchor(undefined)}
        onBlur={() => setAnchor(undefined)}
        aria-describedby={'note-' + id}
      >
        {label}
      </a>
      {anchor && (
        <span
          className="sourceHint"
          aria-hidden
          style={{
            left: anchor.x,
            top: anchor.y,
            transform: anchor.up ? 'translate(-50%,-100%)' : 'translateX(-50%)',
          }}
        >
          <b>{label}</b> {content}
        </span>
      )}
    </sup>
  )
}

const Rich = memo(function Rich({
  copy,
  select,
  notes,
  lang,
}: {
  notes?: Story['notes']
  lang: Lang
  copy: string
  select: (id: string) => void
}) {
  const parts = copy.split(/(\[\[[\w-]+\|[^\]]+\]\]|\[[^\]]+\]\(https:\/\/[^)]+\)|\([۰-۹0-9]{1,3}\))/)
  return parts.map((s, i) => {
    if (s.startsWith('[[')) {
      const [id, name] = s.slice(2, -2).split('|')
      return (
        <button key={i} className="entity" onClick={() => select(id)}>
          {name}
        </button>
      )
    }
    const link = s.match(/^\[([^\]]+)\]\((https:\/\/[^)]+)\)$/)
    if (link)
      return (
        <a key={i} href={link[2]} target="_blank" rel="noopener noreferrer">
          {link[1]}
        </a>
      )
    if (/^\([۰-۹0-9]+\)$/.test(s)) {
      const note = s.slice(1, -1),
        n = note.replace(/[۰-۹]/g, (m) => String(m.charCodeAt(0) - 1776))
      if (!notes || +n < 1 || +n > notes.length) return s
      return <Citation key={i} id={n} label={note} content={textIn(notes[+n - 1], lang)} />
    }
    return s
  })
})

type Props = {
  post: Story
  lang: Lang
  immersive: boolean
  showNotes: boolean
  select: (id: string) => void
  enlarge: (figure: Figure) => void
}

export function ArticleBody({ post, lang, immersive, showNotes, select, enlarge }: Props) {
  const fa = lang === 'fa'
  const original = !fa && !!post.englishBrief
  const readingLang = original ? 'fa' : lang
  const direction = useDirection(readingLang)
  let sectionNumber = 0,
    figureNumber = 0
  return (
    <article dir={original ? 'rtl' : undefined} lang={readingLang}>
      {immersive && (
        <div className="lede" lang={lang} dir={fa ? 'rtl' : 'ltr'}>
          <p dir="auto">{textIn(post.deck, lang)}</p>
        </div>
      )}
      {original && (
        <section className="brief" lang="en" dir="ltr">
          <h2>English summary</h2>
          {post.englishBrief!.map((para, i) => (
            <p key={i}>{para}</p>
          ))}
          <a href="#block-0">
            Full story in Persian <ArrowDown size={18} />
          </a>
        </section>
      )}
      {post.blocks.map((b, i) => {
        const anchor = 'block-' + i
        if (b.type === 'sequence')
          return <Walkthrough key={i} id={anchor} block={b} lang={readingLang} />
        if (b.type === 'heading') sectionNumber++
        if (b.type === 'figure') figureNumber++
        if (b.type === 'heading')
          return (
            <h2 dir={direction(textIn(b.label, readingLang))} key={i} data-heading id={anchor}>
              {immersive && (
                <span className="chapterNumber">{number(sectionNumber, readingLang, 2)}</span>
              )}
              {textIn(b.label, readingLang)}
            </h2>
          )
        if (b.type === 'figure')
          return (
            <Evidence
              key={i}
              id={anchor}
              index={figureNumber}
              fig={b}
              lang={readingLang}
              onOpen={enlarge}
              onSelect={select}
            />
          )
        const rich = (copy: string) => (
          <Rich copy={copy} select={select} notes={showNotes ? post.notes : undefined} lang={readingLang} />
        )
        if (b.type === 'list') {
          const List = b.ordered ? 'ol' : 'ul'
          let count = 0
          return (
            <List className="proseList" id={anchor} key={i}>
              {b.items.map((item, k) => {
                const level = b.levels?.[k] ?? 0
                return (
                  <li
                    dir={direction(textIn(item, readingLang))}
                    key={k}
                    aria-level={b.levels && level + 1}
                    value={b.ordered && !level ? ++count : undefined}
                    style={level ? { marginInlineStart: level * 1.4 + 'em', listStyleType: 'circle' } : undefined}
                  >
                    {rich(textIn(item, readingLang))}
                  </li>
                )
              })}
            </List>
          )
        }
        if (b.type === 'code')
          return (
            <pre className="codeBlock" dir="ltr" id={anchor} key={i} tabIndex={0}>
              <code data-language={b.language}>{b.code}</code>
            </pre>
          )
        if (b.type === 'table')
          return (
            <div className="textTable" id={anchor} key={i} tabIndex={0}>
              <table>
                {b.caption && <caption>{textIn(b.caption, readingLang)}</caption>}
                <thead>
                  <tr>
                    {b.columns.map((column, k) => (
                      <th scope="col" dir={direction(textIn(column, readingLang))} key={k}>
                        {rich(textIn(column, readingLang))}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((row, r) => (
                    <tr key={r}>
                      {row.map((cell, k) => (
                        <td dir={direction(textIn(cell, readingLang))} key={k}>
                          {rich(textIn(cell, readingLang))}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        if (b.type === 'quote')
          return (
            <blockquote dir={direction(textIn(b.copy, readingLang))} id={anchor} key={i}>
              {rich(textIn(b.copy, readingLang))}
            </blockquote>
          )
        return (
          <p
            dir={direction(textIn(b.copy, readingLang))}
            id={anchor}
            key={i}
            data-focus={b.focus?.length ? b.focus.join(',') : undefined}
          >
            {rich(textIn(b.copy, readingLang))}
          </p>
        )
      })}
    </article>
  )
}
