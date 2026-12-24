'use client'
import { DesignContext, designProps, textDirection, useDirection } from './Design'
import { Drawer } from './Publication'
import { PublicationName } from './Imprint'
import { useState, useEffect, useRef, useCallback, type ReactNode, type CSSProperties } from 'react'
import {
  ArrowUpLeft,
  ArrowUpRight,
  ArrowUp,
  ArrowDown,
  Link2,
  Globe,
  Check,
  Pause,
  Play,
  Share2,
  ArrowLeft,
  ArrowRight,
  Radio,
  RefreshCw,
  ChevronDown,
  Bookmark,
  Menu,
} from 'lucide-react'
import type { Lang, SiteRoutes } from '../../../contracts/model'
import type { Dispatch, StreamHead, LiveEdition, Identity } from '../../../contracts/live'
import { LiveArt } from './LiveArt'
import { textIn, authorLine, number, date } from '../reader'

type Base = { lang: Lang; identity: Identity & { routes: SiteRoutes }; bilingual: boolean }
function clock(at: string, lang: Lang, seconds = false) {
  return new Date(at).toLocaleTimeString(lang === 'fa' ? 'fa-IR' : 'en-GB', {
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
    ...(seconds ? { second: '2-digit' } : {}),
    timeZone: 'UTC',
  })
}
function Share({ lang, anchor }: { lang: Lang; anchor?: string }) {
  const fa = lang === 'fa'
  const [copied, set] = useState(false)
  const label = copied ? (fa ? 'کپی شد' : 'Copied') : fa ? 'کپی پیوند' : 'Copy link'
  return (
    <button
      className="pressCopy"
      aria-label={label}
      title={label}
      onClick={async () => {
        const link = location.origin + location.pathname + (anchor ? '#update-' + anchor : '')
        try {
          await navigator.clipboard.writeText(link)
          set(true)
          setTimeout(() => set(false), 1800)
        } catch {
          window.prompt(label, link)
        }
      }}
    >
      {copied ? <Check size={17} /> : anchor ? <Link2 size={17} /> : <Share2 size={17} />}
      {!anchor && <span>{copied ? label : fa ? 'اشتراک' : 'Share'}</span>}
    </button>
  )
}
function Frame({
  lang,
  identity,
  slug,
  children,
  bilingual,
}: Base & { slug?: string; children: ReactNode }) {
  const fa = lang === 'fa',
    home = '/' + lang,
    other = fa ? 'en' : 'fa',
    tail = '/live' + (slug ? '/' + slug : '')
  const [menu, setMenu] = useState(false)
  const menuLabel = fa ? 'منو' : 'Menu'
  return (
    <DesignContext value={identity.design}>
      <div
        className="press"
        id="live-top"
        lang={lang}
        dir={fa ? 'rtl' : 'ltr'}
        {...designProps(identity.design, {
          '--canvas': identity.paper,
          '--ink': identity.ink,
          '--accent': identity.accent,
        } as CSSProperties)}
      >
        <link rel="icon" href={identity.mark || '/icon.svg'} />
        <link rel="alternate" type="text/markdown" href={home + tail + '.md'} />
        <div className="pressWidth">
          <header className="pressTop">
            <a className="pressName" href={home} aria-label={textIn(identity.brand, lang)}>
              <PublicationName theme={identity} lang={lang} />
            </a>
            <nav>
              <a href={home + '/' + identity.routes.archive}>{fa ? 'نوشته‌ها' : 'Stories'}</a>
              <a aria-current="page" href={home + '/live'}>
                {fa ? 'پوشش زنده' : 'Live coverage'}
              </a>
            </nav>
            <div className="pressActions">
              {bilingual && (
                <a href={'/' + other + tail} hrefLang={other} lang={other}>
                  <Globe size={16} />
                  {fa ? 'English' : 'فارسی'}
                </a>
              )}
              <Share lang={lang} />
              <button
                type="button"
                className="pressMenu"
                aria-label={menuLabel}
                aria-expanded={menu}
                onClick={() => setMenu(true)}
              >
                <Menu size={20} />
              </button>
            </div>
          </header>
          {menu && (
            <Drawer title={menuLabel} lang={lang} close={() => setMenu(false)}>
              <div className="menu">
                <a href={home + '/' + identity.routes.archive}>{fa ? 'نوشته‌ها' : 'Stories'}</a>
                <a href={home + '/' + identity.routes.archive + '#saved'}>
                  {fa ? 'ذخیره‌شده‌ها' : 'Bookmarks'}
                </a>
                <a href={home + '/' + identity.routes.about}>{fa ? 'درباره' : 'About'}</a>
                <a href={home + '/live'} className="liveNav">
                  {fa ? 'پوشش زنده' : 'Live coverage'}
                </a>
                <a href={home + tail + '.md'}>Markdown</a>
              </div>
            </Drawer>
          )}
          {children}
          <footer className="pressFoot">
            <a href={home}>
              <bdi>{textIn(identity.brand, lang)}</bdi>
            </a>
            <div>
              <a href={home + tail + '.md'}>Markdown</a>
              <a href="#live-top">
                {fa ? 'بالای صفحه' : 'Back to top'} <ArrowUp size={15} />
              </a>
            </div>
          </footer>
        </div>
      </div>
    </DesignContext>
  )
}
function Badge({ head, lang }: { head: StreamHead; lang: Lang }) {
  const live = head.state === 'open'
  return (
    <span className={'liveBadge' + (live ? '' : ' ended')}>
      {live ? <i /> : null}
      {live ? (lang === 'fa' ? 'زنده' : 'Live') : lang === 'fa' ? 'پایان‌یافته' : 'Ended'}
    </span>
  )
}
export function LiveIndex({ lang, identity, initial, bilingual }: Base & { initial: StreamHead[] }) {
  const fa = lang === 'fa',
    path = '/' + lang + '/live'
  const [all, set] = useState(initial)
  const [busy, loading] = useState(false)
  const [failed, error] = useState(false)
  const [more, morePages] = useState(initial.length === 50)
  async function page(offset: number) {
    loading(true)
    try {
      const res = await fetch(path + '?offset=' + offset, {
        cache: 'no-store',
        headers: { Accept: 'application/vnd.inkd.timeline+json' },
      })
      if (!res.ok) throw Error()
      const items: StreamHead[] = await res.json()
      set((prev) =>
        offset ? [...prev, ...items.filter((s) => !prev.some((i) => i.id === s.id))] : items,
      )
      morePages(items.length === 50)
      error(false)
    } catch {
      error(true)
    } finally {
      loading(false)
    }
  }
  return (
    <Frame bilingual={bilingual} lang={lang} identity={identity}>
      <main className="pressIndex">
        <div className="indexTitle">
          <h1>{fa ? 'پوشش زنده' : 'Live coverage'}</h1>
          <button disabled={busy} onClick={() => page(0)}>
            <RefreshCw size={16} />
            {fa ? 'تازه‌سازی' : 'Refresh'}
          </button>
        </div>
        {failed && <p role="alert">{fa ? 'دوباره تلاش کنید.' : 'Could not refresh. Try again.'}</p>}
        {!all.length ? (
          <div className="emptyPress">
            <Radio size={36} />
            <h2>{fa ? 'هنوز پوشش زنده‌ای شروع نشده است.' : 'No coverage yet'}</h2>
            <a href={'/' + lang + '/' + identity.routes.archive}>
              {fa ? 'مشاهدهٔ نوشته‌ها' : 'Browse stories'} <ArrowUpRight size={16} />
            </a>
          </div>
        ) : (
          all.map((head) => (
            <a className="indexStory" key={head.id} href={path + '/' + head.id}>
              <LiveArt head={head} lang={lang} />
              <div>
                <div className="liveOver">
                  <Badge head={head} lang={lang} />
                  {textIn(head.topic, lang)}
                </div>
                <h2 dir={textDirection(textIn(head.title, lang), lang, identity.design)}>{textIn(head.title, lang)}</h2>
                <p dir={textDirection(textIn(head.description, lang), lang, identity.design)}>
                  {textIn(head.description, lang)}
                </p>
                <small>
                  {date(head.started.slice(0, 10), lang)} · {number(head.count, lang)}{' '}
                  {fa ? 'گزارش' : 'updates'}
                </small>
              </div>
            </a>
          ))
        )}
        {more && (
          <button className="pressMore" disabled={busy} onClick={() => page(all.length)}>
            {fa ? 'ادامه' : 'Load more'}
          </button>
        )}
      </main>
    </Frame>
  )
}

function Update({ item, lang, started }: { item: Dispatch; lang: Lang; started: string }) {
  const direction = useDirection(lang)
  const fa = lang === 'fa',
    day = item.at.slice(0, 10)
  return (
    <article className={'pressNote' + (item.key ? ' important' : '')} id={'update-' + item.id}>
      <div className="timeCell">
        <a href={'#update-' + item.id}>
          <time dateTime={item.at} dir="ltr">
            {clock(item.at, lang)}
          </time>
        </a>
        {day !== started.slice(0, 10) && <small>{date(day, lang)}</small>}
      </div>
      <div className="noteContent">
        <div className="noteLine">
          {item.key && (
            <span className="momentMark">
              <Bookmark size={13} fill="currentColor" />
              {fa ? 'رویداد مهم' : 'Key moment'}
            </span>
          )}
          {item.byline && <bdi>{authorLine(item.byline, lang)}</bdi>}
          <Share lang={lang} anchor={item.id} />
        </div>
        <h3 dir={direction(textIn(item.title, lang))}>{textIn(item.title, lang)}</h3>
        <p dir={direction(textIn(item.text, lang))}>{textIn(item.text, lang)}</p>
        {item.image && (
          <img
            src={item.image.src}
            alt={textIn(item.image.alt, lang)}
            loading="lazy"
            referrerPolicy="no-referrer"
          />
        )}
        {item.source && (
          <a className="pressSource" href={item.source.url} target="_blank" rel="noopener noreferrer">
            {textIn(item.source.label, lang)} {fa ? <ArrowUpLeft size={15} /> : <ArrowUpRight size={15} />}
          </a>
        )}
        {item.correction && (
          <p className="pressCorrection">
            <b>
              {fa ? 'اصلاحیه' : 'Correction'} · {clock(item.edited, lang)}
            </b>{' '}
            {textIn(item.correction, lang)}
          </p>
        )}
      </div>
    </article>
  )
}

// A change message is a wake-up signal. Always read the current public projection
// so reconnects also apply corrections, withdrawals and state changes.
function useTimeline(initial: LiveEdition, path: string) {
  const [data, show] = useState(initial)
  const [paused, pause] = useState(false)
  const [staged, queue] = useState<LiveEdition | null>(null)
  const [offline, setOffline] = useState(false)
  const [removed, remove] = useState(false)
  const [pages, setPages] = useState(1)
  const [busy, loading] = useState(false)
  const [nonce, reload] = useState(0)
  const cursor = useRef(initial.head.cursor)
  const valid = data.head.state === 'open'
  const more = useCallback(() => setPages((n) => n + 1), [])
  useEffect(() => {
    if (removed) return
    let events: EventSource | undefined,
      stopped = false,
      inFlight = false,
      again = false
    const ctrl = new AbortController()
    const unavailable = () => {
      remove(true)
      events?.close()
    }
    async function refresh(force = false) {
      if (stopped || document.hidden) return
      if (inFlight) {
        again = true
        return
      }
      inFlight = true
      if (force) loading(true)
      try {
        const fetchPage = async (query: string) => {
          const response = await fetch(path + query, {
            headers: { Accept: 'application/vnd.inkd.timeline+json' },
            cache: 'no-store',
            signal: ctrl.signal,
          })
          if (response.status === 404) {
            unavailable()
            return null
          }
          if (response.status === 204) return null
          if (!response.ok) throw Error('unavailable')
          return (await response.json()) as LiveEdition
        }
        const fresh = await fetchPage(force ? '' : '?since=' + cursor.current)
        if (!fresh) {
          setOffline(false)
          return
        }
        for (let i = 1; i < pages && fresh.before; i++) {
          const page = await fetchPage('?before=' + fresh.before)
          if (!page) return
          if (page.head.cursor !== fresh.head.cursor) {
            again = true
            return
          }
          fresh.items.push(...page.items)
          fresh.before = page.before
        }
        if (stopped || fresh.head.cursor < cursor.current) return
        cursor.current = fresh.head.cursor
        setOffline(false)
        if (paused && fresh.head.cursor !== data.head.cursor) queue(fresh)
        else {
          show(fresh)
          queue(null)
        }
      } catch {
        if (!stopped) setOffline(true)
      } finally {
        inFlight = false
        if (!stopped) loading(false)
        if (!stopped && again) {
          again = false
          void refresh(true)
        }
      }
    }
    function connect() {
      events?.close()
      if (document.hidden || stopped) return
      if (valid && typeof EventSource !== 'undefined') {
        events = new EventSource(path + '/events?since=' + cursor.current)
        events.addEventListener('change', () => void refresh())
        events.addEventListener('removed', unavailable)
        events.onerror = () => {
          void refresh()
        }
      }
      void refresh(true)
    }
    connect()
    const poll = setInterval(() => void refresh(), valid ? 12000 : 30000)
    document.addEventListener('visibilitychange', connect)
    window.addEventListener('online', connect)
    return () => {
      stopped = true
      events?.close()
      ctrl.abort()
      clearInterval(poll)
      document.removeEventListener('visibilitychange', connect)
      window.removeEventListener('online', connect)
    }
  }, [path, valid, paused, removed, pages, nonce])
  function toggle() {
    if (paused && staged) {
      show(staged)
      queue(null)
    }
    pause(!paused)
  }
  return {
    data,
    paused,
    staged,
    offline,
    removed,
    more,
    busy,
    toggle,
    refresh: () => reload((n) => n + 1),
  }
}

export function LiveBlog({ initial, lang, identity, bilingual }: Base & { initial: LiveEdition }) {
  const path = '/' + lang + '/live/' + initial.head.id,
    fa = lang === 'fa'
  const { data, paused, staged, offline, removed, more, busy, toggle, refresh } = useTimeline(
    initial,
    path,
  )
  const { head, items, before } = data
  const [keyOnly, filter] = useState(false),
    [ascending, sort] = useState(false)
  const moments = items.filter((x) => x.key)
  const selected = keyOnly ? moments : items
  const order = ascending ? Array.from(selected).reverse() : selected
  const live = head.state === 'open'
  const Arrow = fa ? ArrowRight : ArrowLeft
  const focused = useRef(false)
  useEffect(() => {
    if (focused.current || busy || paused || offline || removed || !location.hash.startsWith('#update-'))
      return
    const link = document.getElementById(location.hash.slice(1))
    if (link) {
      focused.current = true
      link.scrollIntoView()
    } else if (before) more()
    else focused.current = true
  }, [items, busy, paused, offline, removed, before, more])
  if (removed)
    return (
      <Frame bilingual={bilingual} identity={identity} lang={lang}>
        <main className="emptyPress">
          <h1>{fa ? 'این پوشش دیگر در دسترس نیست.' : 'This coverage is no longer available.'}</h1>
          <a href={'/' + lang + '/live'}>{fa ? 'پوشش زنده' : 'Live coverage'}</a>
        </main>
      </Frame>
    )
  return (
    <Frame bilingual={bilingual} identity={identity} lang={lang} slug={head.id}>
      <main>
        <section className="liveHero">
          <div className="heroCopy">
            <div className="liveOver">
              <Badge head={head} lang={lang} />
              {textIn(head.topic, lang)}
            </div>
            <h1 dir={textDirection(textIn(head.title, lang), lang, identity.design)}>{textIn(head.title, lang)}</h1>
            <p dir={textDirection(textIn(head.description, lang), lang, identity.design)}>
              {textIn(head.description, lang)}
            </p>
            <div className="coverageDate">
              <time dateTime={head.started}>{date(head.started.slice(0, 10), lang)}</time>
              <span />
              <span>
                {number(head.count, lang)} {fa ? 'گزارش' : head.count === 1 ? 'update' : 'updates'}
              </span>
            </div>
          </div>
          <LiveArt head={head} lang={lang} priority />
        </section>
        <section className="liveColumns">
          <div className="pressFeed">
            <div className="feedHead">
              <h2>{fa ? 'گزارش‌ها' : 'Updates'}</h2>
              <div className="feedTools">
                <button aria-pressed={keyOnly} onClick={() => filter(!keyOnly)}>
                  {fa ? 'فقط مهم‌ها' : 'Key only'}
                </button>
                <button onClick={() => sort(!ascending)}>
                  {ascending ? (fa ? 'قدیمی‌تر' : 'Oldest first') : fa ? 'جدیدتر' : 'Newest first'}
                  {ascending ? <ArrowUp size={15} /> : <ArrowDown size={15} />}
                </button>
              </div>
            </div>
            <div className="connection">
              <div role="status" aria-live="polite">
                <span className={'connDot' + (offline || paused || !live ? ' inactive' : '')} />
                {offline
                  ? fa
                    ? 'ارتباط قطع شده است'
                    : 'Connection lost'
                  : paused
                    ? staged
                      ? fa
                        ? 'گزارش تازه آماده است'
                        : 'Updates available'
                      : fa
                        ? 'نمایش متوقف شد'
                        : 'Updates paused'
                    : live
                      ? fa
                        ? 'به‌روز شد'
                        : 'Updated'
                      : fa
                        ? 'پایان پوشش'
                        : 'Coverage ended'}{' '}
                · <bdi>{clock(head.updated, lang, true)} UTC</bdi>
              </div>
              {offline ? (
                <button onClick={refresh}>
                  <RefreshCw size={13} />
                  {fa ? 'تلاش دوباره' : 'Retry'}
                </button>
              ) : (
                live && (
                  <button onClick={toggle}>
                    {paused ? <Play size={13} /> : <Pause size={13} />}
                    {paused ? (fa ? 'ادامه' : 'Resume') : fa ? 'توقف' : 'Pause'}
                  </button>
                )
              )}
            </div>
            {order.length === 0 && (
              <p className="awaiting">
                {keyOnly
                  ? fa
                    ? 'هنوز رویداد مهمی ثبت نشده است.'
                    : 'No key moments in these updates.'
                  : fa
                    ? 'در انتظار نخستین گزارش'
                    : 'Waiting for the first update.'}
              </p>
            )}
            {order.map((it) => (
              <Update item={it} key={it.id} lang={lang} started={head.started} />
            ))}
            {before ? (
              <button className="pressMore" onClick={more} disabled={busy || paused}>
                {fa ? 'گزارش‌های پیشین' : 'Load earlier updates'} <ChevronDown size={17} />
              </button>
            ) : (
              <div className="pressStart">
                {fa ? 'شروع پوشش' : 'Coverage began'} · <bdi>{clock(head.started, lang)} UTC</bdi>
              </div>
            )}
          </div>
          <aside className="pressRail">
            <div>
              <h2>{fa ? 'رویدادهای مهم' : 'Key moments'}</h2>
              {moments.length === 0 && (
                <p>
                  {fa
                    ? 'مهم‌ترین گزارش‌ها اینجا نمایش داده می‌شوند.'
                    : 'Highlights will appear here as coverage unfolds.'}
                </p>
              )}
              {moments.slice(0, 6).map((it) => (
                <a href={'#update-' + it.id} key={it.id}>
                  <time dateTime={it.at} dir="ltr">
                    {clock(it.at, lang)}
                  </time>
                  <span>{textIn(it.title, lang)}</span>
                </a>
              ))}
              <a href={'/' + lang + '/live'} className="railBack">
                <Arrow size={15} />
                {fa ? 'همهٔ پوشش‌ها' : 'All live coverage'}
              </a>
            </div>
          </aside>
        </section>
      </main>
    </Frame>
  )
}
