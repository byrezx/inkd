import { useState, useEffect, useRef, type ReactNode } from 'react'
import { Search, X, FileText, Waypoints, CornerDownLeft, ChevronRight, ChevronLeft } from 'lucide-react'
import { date, nodeName, normalize, plain, textIn, type Listing, type Edition } from '../reader'
import type { Lang } from '../../../contracts/model'
import { blockText } from './ArticleBody'

function useSearch(query: string, lang: Lang, archive: string, posts: Listing[]) {
  const [response, setResponse] = useState<{ term: string; items: Listing[] | null }>()
  const term = query.trim()
  const long = term.split(/\s+/u).length > 12
  useEffect(() => {
    if (!term || long) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const r = await fetch('/' + lang + '/' + archive + '?search=' + encodeURIComponent(term), {
          headers: { Accept: 'application/vnd.inkd.search+json' },
          signal: controller.signal,
          cache: 'no-store',
        })
        if (!r.ok) throw Error()
        const items = (await r.json()) as Listing[]
        if (!controller.signal.aborted) setResponse({ term, items })
      } catch {
        if (!controller.signal.aborted) setResponse({ term, items: null })
      }
    }, 180)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [term, lang, long, archive])
  const items = term ? (response?.term === term ? response.items : undefined) : posts.slice(0, 5)
  return { items, term, long }
}

type Props = {
  archive: string
  lang: Lang
  posts: Listing[]
  story?: Edition['post']
  network: Edition['network']
  jump: (anchor: string) => void
  select: (id: string) => void
  close: () => void
}
function highlight(text: string, term: string, snippet = false) {
  const at = term ? text.toLowerCase().indexOf(term.toLowerCase()) : -1
  if (at < 0) return text
  const start = snippet ? Math.max(0, at - 40) : 0
  return (
    <>
      {start > 0 ? '…' : ''}
      {text.slice(start, at)}
      <mark>{text.slice(at, at + term.length)}</mark>
      {text.slice(at + term.length)}
    </>
  )
}

export function SearchPanel({ lang, archive, posts, story, network, select, jump, close }: Props) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(-1)
  const field = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const fa = lang === 'fa'
  const t = (en: string, faText: string) => (fa ? faText : en)
  const Forward = fa ? ChevronLeft : ChevronRight
  const { items, term, long } = useSearch(query, lang, archive, posts)
  const search = long ? '' : normalize(term)
  const readingLang = lang === 'en' && story?.englishBrief ? 'fa' : lang
  const local: { id: string; text: string; action: () => void; icon: ReactNode }[] = []
  if (story && search) {
    for (const node of network?.nodes ?? []) {
      if (normalize((node.fa ?? node.n ?? '') + ' ' + (node.en ?? '')).includes(search))
        local.push({
          id: node.id,
          text: nodeName(node, lang),
          action: () => select(node.id),
          icon: <Waypoints />,
        })
      if (local.length === 6) break
    }
    story.blocks.forEach((block, i) => {
      const text = plain(blockText(block, readingLang))
      if (normalize(text).includes(search))
        local.push({ id: 'block-' + i, text, icon: <FileText />, action: () => jump('block-' + i) })
    })
  }
  const total = local.length + (long ? 0 : (items?.length ?? 0))
  const status = long
    ? t('Try up to 12 words.', 'حداکثر دوازده واژه وارد کنید.')
    : items === undefined
      ? t('Searching…', 'در حال جست‌وجو…')
      : items === null
        ? t('Search unavailable. Try again.', 'جست‌وجو در دسترس نیست.')
        : !items.length
          ? t('No matching stories', 'نتیجه‌ای پیدا نشد')
          : term
            ? t('Across the publication', 'در نشریه')
            : t('Recent stories', 'تازه‌ترین نوشته‌ها')
  const option = (i: number) => ({
    id: 'match-' + i,
    role: 'option',
    tabIndex: -1,
    'aria-selected': i === active,
    onPointerMove: () => setActive(i),
  })
  function change(value: string) {
    setQuery(value)
    setActive(-1)
    if (list.current) list.current.scrollTop = 0
  }
  return (
    <div
      className="searchPanel"
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Escape') {
          e.preventDefault()
          close()
        }
      }}
    >
      <div className="searchField">
        <Search aria-hidden size={26} />
        <input
          type="search"
          role="combobox"
          dir={term ? 'auto' : fa ? 'rtl' : 'ltr'}
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls="search-matches"
          aria-activedescendant={active >= 0 ? 'match-' + active : undefined}
          aria-label={t('Search', 'جست‌وجو')}
          autoComplete="off"
          maxLength={120}
          enterKeyHint="search"
          ref={field}
          value={query}
          placeholder={t('Search the journal', 'جست‌وجو در نشریه')}
          onChange={(e) => change(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (!total || e.nativeEvent.isComposing) return
            if (e.key === 'Enter') {
              e.preventDefault()
              document.getElementById('match-' + Math.max(0, active))?.click()
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const next =
                e.key === 'ArrowDown' ? (active + 1) % total : active <= 0 ? total - 1 : active - 1
              setActive(next)
              document
                .getElementById('match-' + next)
                ?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
            }
          }}
        />
        {query && (
          <button
            type="button"
            className="clearSearch"
            aria-label={t('Clear search', 'پاک کردن جست‌وجو')}
            onClick={() => {
              change('')
              field.current?.focus()
            }}
          >
            <X size={14} />
          </button>
        )}
        <button
          type="button"
          className="dismissSearch"
          onClick={close}
          aria-label={t('Close search', 'بستن جست‌وجو')}
        >
          <kbd>esc</kbd>
          <X size={19} />
        </button>
      </div>
      <div
        id="search-matches"
        className="searchScroll"
        role="listbox"
        aria-label={t('Results', 'نتایج')}
        ref={list}
      >
        {local.length > 0 && (
          <div className="results" role="group" aria-labelledby="here-label">
            <p id="here-label">{t('In this story', 'در این نوشته')}</p>
            {local.map((hit, i) => (
              <button key={hit.id + '-' + i} {...option(i)} onClick={hit.action}>
                <span className="matchIcon">{hit.icon}</span>
                <span className="matchText" dir="auto">
                  {highlight(hit.text, term, true)}
                </span>
                <Forward className="matchGo" />
              </button>
            ))}
          </div>
        )}
        <div className="results archiveMatches" role="group" aria-labelledby="publication-label">
          <p id="publication-label" role="status">
            {status}
          </p>
          {!long &&
            items?.map((p, i) => (
              <a key={p.id} href={'/' + lang + '/' + p.id} {...option(local.length + i)}>
                <img loading="lazy" alt="" src={p.cover} width={72} height={50} />
                <span className="matchBody">
                  <span className="matchText">
                    <bdi>{highlight(textIn(p.title, lang), term)}</bdi>
                  </span>
                  <small>
                    {p.page ? (
                      t('Page', 'صفحه')
                    ) : (
                      <>
                        <bdi>{textIn(p.category, lang)}</bdi> ·{' '}
                        <time dateTime={p.date}>{date(p.date, lang)}</time>
                      </>
                    )}
                  </small>
                </span>
                <Forward className="matchGo" />
              </a>
            ))}
        </div>
      </div>
      <div className="searchKeys" aria-hidden>
        <span>
          <kbd>↑</kbd>
          <kbd>↓</kbd> {t('Navigate', 'انتخاب')}
        </span>
        <span>
          <kbd>
            <CornerDownLeft size={13} />
          </kbd>{' '}
          {t('Open', 'باز کردن')}
        </span>
      </div>
    </div>
  )
}
