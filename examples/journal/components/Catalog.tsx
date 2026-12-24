'use client'
import { useDirection } from './Design'
import { readPreference, writePreference, storageKey } from './preference'
import { useState, useEffect } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpLeft,
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  Clock3,
  Grid2X2,
  List,
} from 'lucide-react'
import type { Lang, Theme } from '../../../contracts/model'
import { textIn, date, number, wordFit, type Listing } from '../reader'

type Props = { lang: Lang; posts: Listing[]; theme: Theme; savedOnly: boolean; reset: () => void }
export function Catalog({ lang, posts, theme, savedOnly, reset }: Props) {
  const direction = useDirection(lang)
  const fa = lang === 'fa'
  const t = (a: string, b: string) => (fa ? a : b)
  const [view, setView] = useState(theme.archive?.layout || 'grid')
  const [order, setOrder] = useState('desc')
  const [saved, setSaved] = useState<string[]>([])
  useEffect(() => {
    function sync() {
      setSaved(posts.filter((p) => readPreference(storageKey(p.id)) === '1').map((p) => p.id))
    }
    sync()
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [posts])
  const visible = posts.filter((p) => !savedOnly || saved.includes(p.id))
  const title = savedOnly
    ? t('ذخیره‌شده‌ها', 'Bookmarks')
    : theme.archive?.title[lang] || t('نوشته‌ها', 'Stories')
  const Arrow = fa ? ArrowUpLeft : ArrowUpRight
  const Forward = fa ? ArrowLeft : ArrowRight
  const feature = theme.archive?.featured && !savedOnly && visible.length > 2 ? visible[0] : undefined
  const stories = feature ? visible.slice(1) : visible
  if (order === 'asc') stories.reverse()
  function bookmark(post: Listing) {
    const pinned = saved.includes(post.id)
    const label = pinned ? t('حذف از ذخیره‌ها', 'Remove bookmark') : t('ذخیره نوشته', 'Bookmark')
    return (
      <button
        className="icon"
        aria-pressed={pinned}
        aria-label={label + ' · ' + textIn(post.title, lang)}
        title={label}
        onClick={() => {
          writePreference(storageKey(post.id), pinned ? '0' : '1')
          setSaved(pinned ? saved.filter((id) => id !== post.id) : [...saved, post.id])
        }}
      >
        <Bookmark fill={pinned ? 'currentColor' : 'none'} />
      </button>
    )
  }
  const Heading = feature ? 'h2' : 'h1'

  return (
    <section className="catalog">
      {feature && (
        <article className="journalLead">
          <div className="leadCopy">
            <div className="leadLabel">
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                width="20"
                height="20"
                stroke="currentColor"
                strokeWidth="3"
              >
                <path d="M12 0v24M0 12h24M3.5 3.5l17 17M3.5 20.5l17-17" />
              </svg>
              {t('برگزیده', 'Featured')}
              <span>{textIn(feature.category, lang)}</span>
            </div>
            <h1 dir={direction(textIn(feature.title, lang))} style={wordFit(textIn(feature.title, lang))}>
              <a href={'/' + lang + '/' + feature.id}>{textIn(feature.title, lang)}</a>
            </h1>
            <p dir={direction(feature.summary?.[lang] || textIn(feature.deck, lang))}>
              {feature.summary?.[lang] || textIn(feature.deck, lang)}
            </p>
            <div className="leadMeta">
              <time dateTime={feature.date}>{date(feature.date, lang)}</time>
              <span>
                {number(feature.minutes, lang)} {t('دقیقه مطالعه', 'min read')}
              </span>
            </div>
            <div className="leadActions">
              <span aria-hidden="true">
                {t('خواندن نوشته', 'Read story')} <Forward size={18} />
              </span>
              {bookmark(feature)}
            </div>
          </div>
          <div className="leadArt">
            <img src={feature.cover} alt="" width={1536} height={1024} fetchPriority="high" />
          </div>
        </article>
      )}
      <div className="archiveHead">
        <Heading>{title}</Heading>
        <div className="catalogFilters">
          <label className="sort">
            <select
              aria-label={t('ترتیب انتشار', 'Publication order')}
              value={order}
              onChange={(e) => setOrder(e.currentTarget.value)}
            >
              <option value="desc">{t('جدیدترین', 'Newest first')}</option>
              <option value="asc">{t('قدیمی‌ترین', 'Oldest first')}</option>
            </select>
            <ChevronDown size={16} />
          </label>
          <div className="views" role="group" aria-label={t('نمای نوشته‌ها', 'Display stories')}>
            {(['grid', 'list'] as const).map((v) => {
              const Icon = v === 'list' ? List : Grid2X2
              const label = v === 'list' ? t('نمای فهرست', 'List view') : t('نمای شبکه‌ای', 'Grid view')
              return (
                <button
                  key={v}
                  className="icon"
                  aria-label={label}
                  title={label}
                  aria-pressed={v === view}
                  onClick={() => setView(v)}
                >
                  <Icon />
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <div className={'catalogResults ' + view + (stories.length === 2 ? ' pair' : '')}>
        {stories.map((p, i) => (
          <div className="report" key={p.id}>
            {view === 'grid' && (
              <div className="cover">
                <img
                  alt=""
                  src={p.cover}
                  width={1402}
                  height={1122}
                  loading={i < 3 ? 'eager' : 'lazy'}
                />
              </div>
            )}
            <div className="topic">
              <span>{textIn(p.category, lang)}</span>
              <time dateTime={p.date}>{date(p.date, lang)}</time>
            </div>
            <h2 dir={direction(textIn(p.title, lang))}>
              <a href={'/' + lang + '/' + p.id}>{textIn(p.title, lang).replaceAll('-', '‑')}</a>
            </h2>
            {view === 'grid' && (
              <p dir={direction(p.summary?.[lang] || textIn(p.deck, lang))}>
                {p.summary?.[lang] || textIn(p.deck, lang)}
              </p>
            )}
            <div className="cardTools">
              <Clock3 size={15} />
              {number(p.minutes, lang)} {t('دقیقه مطالعه', 'min read')}
              {bookmark(p)}
              <Arrow className="go" />
            </div>
          </div>
        ))}
      </div>
      {!visible.length && (
        <div className="empty">
          <Bookmark size={32} />
          <h2>{t('هنوز نوشته‌ای ذخیره نکرده‌اید.', 'No bookmarks yet.')}</h2>
          <p>
            {t(
              'برای ذخیره نوشته در این مرورگر، روی نشانه کنار آن بزنید.',
              'Use the bookmark beside a story to save it in this browser.',
            )}
          </p>
          <button className="outline" onClick={reset}>
            {t('همه نوشته‌ها', 'All stories')}
          </button>
        </div>
      )}
    </section>
  )
}
