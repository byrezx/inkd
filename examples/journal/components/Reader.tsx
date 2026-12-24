'use client'
import { DesignContext, designProps, textDirection } from './Design'
import { usePreferences } from './preference'
import { useReadingProgress } from './useReadingProgress'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  ChevronDown,
  CaseSensitive,
  ArrowDown,
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  Bookmark,
  Check,
  Clock3,
  Copy,
  Globe,
  FileText,
  List,
  Moon,
  Search,
  Share2,
  Sun,
  X,
  Maximize2,
  ChartNoAxesCombined,
  Scan,
  Waypoints,
} from 'lucide-react'
import { SearchPanel } from './SearchPanel'
import { About, Drawer } from './Publication'
import { textIn, authorLine, date, number, wordFit, type Edition, type Listing } from '../reader'
import type { Lang, Figure, Theme, SiteRoutes } from '../../../contracts/model'
import { Masthead, Imprint, navigationHref } from './Imprint'
import { Frontispiece } from './Frontispiece'
import { Catalog } from './Catalog'
import dynamic from 'next/dynamic'
import { ArticleBody } from './ArticleBody'
import { Panorama } from './Panorama'
import { Lightbox } from './Evidence'
const Explorer = dynamic(() => import('./Network').then((m) => m.Explorer))
const Graph = dynamic(() => import('./Network').then((m) => m.Graph))

type Panel =
  'menu' | 'search' | 'network' | 'figures' | 'share' | 'image' | 'chapters' | 'preferences' | null
function Dialog({
  title,
  wide,
  spotlight,
  close,
  children,
}: {
  title: string
  wide: boolean
  spotlight?: boolean
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    const opener = document.activeElement
    node.showModal()
    node
      .querySelector('.chapterList [aria-current]')
      ?.scrollIntoView({ block: 'center', behavior: 'instant' })
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      node.close()
      document.body.style.overflow = previousOverflow
      if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected)
        opener.focus({ preventScroll: true })
      else if (spotlight)
        document.querySelector<HTMLElement>('.findButton')?.focus({ preventScroll: true })
    }
  }, [spotlight])
  return (
    <dialog
      ref={ref}
      id={spotlight ? 'site-search' : undefined}
      className={spotlight ? 'spotlight' : wide ? 'wide' : ''}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      {spotlight ? (
        children
      ) : (
        <div className="dialogWrap">
          <div className="dialogHead">
            <h2>{title}</h2>
            <button aria-label="Close / بستن" className="icon" onClick={close}>
              <X />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}
export function Reader({
  theme,
  post,
  slug,
  network,
  posts,
  lang,
  archive,
  routes,
  about,
  live,
  bilingual,
  preview = false,
}: Edition & {
  preview?: boolean
  posts: Listing[]
  lang: Lang
  routes: SiteRoutes
  archive: boolean
  about: boolean
  live: boolean
  bilingual: boolean
}) {
  const fa = lang === 'fa',
    t = (faText: string, enText: string) => (fa ? faText : enText)
  const isStory = !archive && !about
  const path = about ? routes.about : archive ? routes.archive : slug
  const immersive = isStory && theme.hero === 'immersive' && theme.modules[0] === 'hero'
  const original = !fa && !!post.englishBrief
  const readingLang = original ? 'fa' : lang
  const [expanded, setExpanded] = useState(false)
  const { size, resize, dark, toggleTheme, saved, toggleSaved } = usePreferences(slug)
  const [onlySaved, setOnlySaved] = useState(false)
  const [panel, setPanel] = useState<Panel>(null)
  const [entity, setEntity] = useState(''),
    [image, setImage] = useState<Figure>(),
    [copied, setCopied] = useState(false)
  const shareInput = useRef<HTMLInputElement>(null)
  const { active, focus, progress } = useReadingProgress(immersive)
  const [shareURL, setShareURL] = useState('')
  const sections = post.blocks.flatMap((block, i) =>
    block.type === 'heading' ? [{ label: textIn(block.label, lang), i }] : [],
  )
  const figures = post.blocks.flatMap((block, i) => (block.type === 'figure' ? [{ block, i }] : []))
  const has = (key: Theme['modules'][number]) => theme.modules.includes(key)
  const hasGraph = network && has('network')
  const tocLabel = t('فهرست نوشته', 'Contents')
  const preferenceLabel = t('تنظیمات مطالعه', 'Reading preferences')
  const close = () => {
    setPanel(null)
    setCopied(false)
  }
  const select = useCallback(
    (id = '') => {
      if (hasGraph) {
        setEntity(id)
        setPanel('network')
      }
    },
    [hasGraph],
  )
  const enlarge = (fig: Figure) => {
    setImage(fig)
    setPanel('image')
  }
  const jump = (id: string) => {
    close()
    requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ block: 'start' })
      history.replaceState(null, '', '#' + id)
    })
  }
  const activate = (target: Theme['navigation'][number]['target']) => {
    if (target === 'about') {
      location.assign('/' + lang + '/' + routes.about)
      return
    }
    if (target === 'page') return
    if (target === 'saved' || target === 'archive') {
      if (!archive)
        location.assign('/' + lang + '/' + routes.archive + (target === 'saved' ? '#saved' : ''))
      else {
        close()
        location.hash = target === 'saved' ? 'saved' : 'top'
        setOnlySaved(target === 'saved')
        window.scrollTo(0, 0)
      }
      return
    }
    if (target === 'article' || target === 'notes') jump(target)
    else if (target === 'network') select()
    else setPanel(target)
  }
  useEffect(() => {
    const syncHash = () => setOnlySaved(archive && location.hash === '#saved')
    syncHash()
    window.addEventListener('hashchange', syncHash)
    setShareURL(location.origin + '/' + lang + '/' + slug)
    function keyboard(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        (e.code === 'KeyK' || e.key.toLowerCase() === 'k') &&
        !e.isComposing
      ) {
        e.preventDefault()
        setPanel('search')
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => {
      window.removeEventListener('hashchange', syncHash)
      window.removeEventListener('keydown', keyboard)
    }
  }, [lang, slug, archive])
  const nav = theme.navigation
    .filter(
      (n) =>
        (n.target !== 'network' || hasGraph) &&
        (n.target !== 'notes' || (post.notes.length > 0 && has('notes'))) &&
        (n.target !== 'figures' || figures.length > 0) &&
        (isStory || !['network', 'figures', 'notes', 'article'].includes(n.target)),
    )
    .map((item) => {
      const href = navigationHref(item, lang, routes)
      const current = archive
        ? item.target === (onlySaved ? 'saved' : 'archive')
        : href === '/' + lang + '/' + path
      return href ? (
        <a
          key={href}
          data-nav={item.target}
          href={href}
          aria-current={current ? 'page' : undefined}
          onClick={close}
        >
          {textIn(item.label, lang)}
        </a>
      ) : (
        <button key={item.target} data-nav={item.target} onClick={() => activate(item.target)}>
          {textIn(item.label, lang)}
        </button>
      )
    })
  const title = textIn(post.title, lang),
    emphasis = title.slice(-1)
  const titleBody = title.match(/[؟?.!]$/) ? title.slice(0, -1) : title
  const saveLabel = saved ? t('حذف از ذخیره‌ها', 'Remove bookmark') : t('ذخیره نوشته', 'Bookmark')
  const shareLabel = t('اشتراک‌گذاری', 'Share')
  const graphLabel = t('نقشه روابط', 'Network')
  const language = bilingual && (
    <a
      className="language"
      hrefLang={fa ? 'en' : 'fa'}
      lang={fa ? 'en' : 'fa'}
      href={'/' + (fa ? 'en' : 'fa') + '/' + (path + (archive && onlySaved ? '#saved' : ''))}
    >
      <Globe size={18} />
      <bdi>{t('EN', 'فارسی')}</bdi>
    </a>
  )
  const direction = (text: string) => textDirection(text, lang, theme.design)
  const night = theme.design?.dark
  const style = {
    '--accent':
      immersive && post.artwork
        ? dark
          ? post.artwork.night
          : post.artwork.accent
        : dark
          ? (night?.accent ?? '#ff6858')
          : theme.accent,
    '--cover-ink': post.artwork?.ink ?? '#112038',
    '--paper': dark ? (night?.paper ?? '#191a1a') : theme.paper,
    '--ink': dark ? (night?.ink ?? '#f6f5f1') : theme.ink,
    '--column': theme.column + 'px',
    '--copy': theme.baseSize + size + 'px',
  } as CSSProperties
  const authors = authorLine(post.author, lang)
  const byline = !post.page && theme.showAuthor && (
    <div className={'byline' + (authors.length > 22 ? ' joint' : '')}>
      <a className="author" href={'/' + lang + '/' + routes.about}>
        {post.portrait && <img src={post.portrait} alt="" width="37" height="37" />}
        <bdi>{authors}</bdi>
      </a>
      <i />
      <time dateTime={post.date}>{date(post.date, lang)}</time>
      <i />
      <span>
        <Clock3 size={15} />
        {number(post.minutes, lang)} {t('دقیقه مطالعه', 'min read')}
      </span>
    </div>
  )
  const miniActions = !preview && (
    <div className="miniActions">
      {!post.page && (
        <button
          title={saveLabel}
          aria-label={saveLabel}
          aria-pressed={saved}
          className="icon"
          onClick={toggleSaved}
        >
          <Bookmark fill={saved ? 'currentColor' : 'none'} />
        </button>
      )}
      <button
        aria-label={shareLabel}
        title={shareLabel}
        className="icon"
        onClick={() => setPanel('share')}
      >
        <Share2 />
      </button>
    </div>
  )
  const tools = (
    <div className="actions" key="tools">
      <a className="primary" href="#article">
        {original ? 'Read summary' : t('مطالعه نوشته', 'Read story')}
        <ArrowDown size={19} />
      </a>
      {hasGraph && (
        <button className="outline" onClick={() => select()}>
          <Waypoints size={20} />
          {t('کاوش در شبکه', 'Explore network')}
        </button>
      )}
      {miniActions}
      <button
        className="icon preferencesButton"
        aria-label={preferenceLabel}
        onClick={() => setPanel('preferences')}
      >
        <CaseSensitive />
      </button>
    </div>
  )
  const hero =
    theme.hero === 'panorama' ? (
      <Panorama
        key="hero"
        post={post}
        lang={lang}
        byline={byline}
        actions={has('tools') && miniActions}
      />
    ) : immersive ? (
      <Frontispiece
        key="hero"
        post={post}
        lang={lang}
        showAuthor={!post.page && theme.showAuthor}
        dialogOpen={!!panel}
        about={() => activate('about')}
      />
    ) : (
      <section className={'hero ' + theme.hero} key="hero">
        <div className="intro">
          <div className="kicker">{textIn(post.category, lang)}</div>
          <h1 dir={direction(title)} style={wordFit(titleBody)}>
            {titleBody.replaceAll('-', '‑')}
            {title !== titleBody && <span>{emphasis}</span>}
          </h1>
          <p dir={direction(textIn(post.deck, lang))} className="deck">
            {textIn(post.deck, lang)}
          </p>
          {byline}
          {has('tools') && tools}
        </div>
        <div className="art">
          <img src={post.cover} alt={textIn(post.alt, lang)} fetchPriority="high" width="1402" height="1122" />
        </div>
      </section>
    )
  const typeSize = (
    <div className="sizeControl">
      <span>{t('اندازه متن', 'Text size')}</span>
      <button
        aria-label={t('کاهش اندازه متن', 'Decrease text size')}
        disabled={size <= -2}
        onClick={() => resize(-2)}
      >
        −
      </button>
      <button
        aria-label={t('افزایش اندازه متن', 'Increase text size')}
        disabled={size >= 4}
        onClick={() => resize(2)}
      >
        +
      </button>
    </div>
  )
  const chapters = (
    <div className="chapterList">
      {sections.map((s, i) => (
        <button
          key={s.i}
          aria-current={i === active ? 'location' : undefined}
          onClick={() => jump('block-' + s.i)}
        >
          <b>{number(i + 1, lang, 2)}</b>
          <span dir={original ? 'rtl' : undefined}>{s.label}</span>
        </button>
      ))}
      {hasGraph && (
        <button onClick={() => jump('network')}>
          <Waypoints size={18} />
          {graphLabel}
        </button>
      )}
      {has('notes') && post.notes.length > 0 && (
        <button onClick={() => jump('notes')}>
          <FileText size={18} />
          {t('منابع و پانویس‌ها', 'Notes and sources')}
        </button>
      )}
    </div>
  )
  const chapterBar = (
    <div className="chapterBar" key="reader">
      <div className="wrap barInner">
        {sections.length > 0 && (
          <button
            className="chapterButton"
            aria-label={tocLabel}
            title={tocLabel}
            aria-haspopup="dialog"
            onClick={() => setPanel('chapters')}
          >
            <List size={19} />
            <b>{number(active + 1, lang, 2)}</b>
            <span dir="auto">{sections[active]?.label}</span>
            <ChevronDown size={16} />
          </button>
        )}
        <div className="readingActions">
          {hasGraph && (
            <button
              className="openNetwork"
              aria-label={graphLabel}
              title={graphLabel}
              onClick={() => select()}
            >
              <Waypoints />
              <span>{graphLabel}</span>
            </button>
          )}
          {figures.length > 0 && (
            <button
              className="openEvidence"
              aria-label={t('اسناد و داده‌ها', 'Documents')}
              title={t('اسناد و داده‌ها', 'Documents')}
              onClick={() => setPanel('figures')}
            >
              <FileText />
              <span>{t('اسناد و داده‌ها', 'Documents')}</span>
            </button>
          )}
          <button
            className="textStyle"
            aria-label={preferenceLabel}
            title={preferenceLabel}
            onClick={() => setPanel('preferences')}
          >
            <CaseSensitive />
          </button>
          {miniActions}
          <button
            className="icon preferencesButton"
            aria-label={preferenceLabel}
            onClick={() => setPanel('preferences')}
          >
            <CaseSensitive />
          </button>
        </div>
      </div>
      <div className="progress" ref={progress} />
    </div>
  )
  const toc = (
    <div className="readingOptions">
      {typeSize}
      <div className={'toc' + (expanded ? ' expanded' : '')}>
        <button className="mobileToc" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <List size={19} />
          {t('فهرست نوشته', 'Contents')}
          <span>{expanded ? '−' : '+'}</span>
        </button>
        <h3>
          <List size={19} />
          {t('فهرست نوشته', 'Contents')}
        </h3>
        {sections.map((s, k) => (
          <a
            dir={original ? 'rtl' : undefined}
            href={'#block-' + s.i}
            key={s.i}
            aria-current={k === active ? 'location' : undefined}
          >
            <b>{number(k + 1, lang, 2)}</b>
            <span>{s.label}</span>
          </a>
        ))}
        {has('notes') && post.notes.length > 0 && (
          <a href="#notes">
            <b>{number(sections.length + 1, lang, 2)}</b>
            {t('منابع و پانویس‌ها', 'Notes and sources')}
          </a>
        )}
      </div>
    </div>
  )
  const story = (
    <div
      className={'storyGrid' + (!sections.length && !network ? ' proseOnly' : '')}
      id="article"
      key="story"
    >
      {immersive ? (
        <aside className="chapterRail" aria-label={tocLabel}>
          {sections.map(({ i, label }, k) => (
            <a
              aria-label={label}
              title={label}
              href={'#block-' + i}
              aria-current={active === k ? 'location' : undefined}
              key={i}
            />
          ))}
        </aside>
      ) : sections.length ? (
        <aside className="side">{toc}</aside>
      ) : null}
      <ArticleBody
        post={post}
        lang={lang}
        immersive={immersive}
        showNotes={has('notes')}
        select={select}
        enlarge={enlarge}
      />
      {network && hasGraph && (
        <aside className="side mapSide">
          <button className="preview" onClick={() => select(focus[0])}>
            <span className="previewTitle">
              <span>
                <span className="pulse" />
                {graphLabel}
              </span>
              <Maximize2 size={16} />
            </span>
            <Graph data={network} lang={lang} highlight={focus} compact />
            <span className="mapMeta">
              {number(network.nodes.length, lang)} {t('گره', 'nodes')} ·{' '}
              {number(network.edges.length, lang)} {t('ارتباط', 'links')}
            </span>
          </button>
        </aside>
      )}
    </div>
  )
  const modules: Record<Theme['modules'][number], ReactNode> = {
    hero,
    tools: immersive ? chapterBar : has('hero') ? null : tools,
    story,
    network: network && (
      <section id="network" key="network" className="fullMap">
        <h2>{textIn(network.name, lang)}</h2>
        <Explorer data={network} lang={lang} />
      </section>
    ),
    notes: post.notes.length > 0 && (
      <section key="notes" className="narrow notes" id="notes">
        <h2>{t('منابع و پانویس‌ها', 'Notes and sources')}</h2>
        <ol dir={original ? 'rtl' : undefined} lang={readingLang}>
          {post.notes.map((n, i) => (
            <li id={'note-' + (i + 1)} key={i}>
              {textIn(n, lang)}{' '}
              <a href={'#cite-' + (i + 1)} aria-label={t('بازگشت به متن', 'Back to text')}>
                ↩
              </a>
            </li>
          ))}
        </ol>
      </section>
    ),
    credits: (
      <div key="credits">
        {post.source && (
          <div className="creditLine">
            <a href={post.source} target="_blank" rel="noopener">
              {t('منبع: ', 'Source: ')}
              {post.sourceName?.[lang] || new URL(post.source).hostname}
              {fa ? <ArrowUpLeft /> : <ArrowUpRight />}
            </a>
            <a href="#top">
              {t('بازگشت به بالا', 'Back to top')}
              <ArrowUp />
            </a>
          </div>
        )}
        {!post.page && posts.length > 1 && (
          <section className="moreReports">
            <h2>{t('نوشته‌های دیگر', 'More stories')}</h2>
            <div>
              {posts
                .filter((p) => p.id !== slug)
                .slice(0, 2)
                .map((p) => (
                  <a key={p.id} href={'/' + lang + '/' + p.id}>
                    <img alt="" loading="lazy" src={p.cover} width="140" height="112" />
                    <div>
                      <small>
                        {textIn(p.category, lang)} · {date(p.date, lang)}
                      </small>
                      <h3 dir={direction(textIn(p.title, lang))}>{textIn(p.title, lang)}</h3>
                    </div>
                  </a>
                ))}
            </div>
          </section>
        )}
      </div>
    ),
  }
  const labels = {
    chapters: tocLabel,
    preferences: preferenceLabel,
    menu: t('منو', 'Menu'),
    search: t('جست‌وجو', 'Search'),
    archive: theme.archive?.title[lang] ?? t('نوشته‌ها', 'Stories'),
    network: graphLabel,
    figures: t('اسناد و داده‌ها', 'Documents and data'),
    share: shareLabel,
    image: t('سند اصلی', 'Original figure'),
  }
  return (
    <div
      id="top"
      className={
        'edition ' +
        (theme.hero === 'panorama' ? 'panoramic ' : '') +
        (dark ? 'dark ' : '') +
        (immersive ? 'immersive' : archive ? 'journal' : '')
      }
      {...designProps(theme.design, style)}
      dir={fa ? 'rtl' : 'ltr'}
      lang={lang}
    >
      <link rel="alternate" type="text/markdown" href={'/' + lang + '/' + path + '.md'} />
      <link rel="describedby" href={'/' + lang + '/llms.txt'} />
      <link rel="alternate" type="application/rss+xml" title="RSS" href={'/' + lang + '/feed.xml'} />
      <link rel="alternate" type="application/atom+xml" title="Atom" href={'/' + lang + '/atom.xml'} />
      <link
        rel="alternate"
        type="application/feed+json"
        title="JSON Feed"
        href={'/' + lang + '/feed.json'}
      />
      <link rel="icon" href={theme.mark || '/icon.svg'} />
      {isStory && !immersive && <div className="progress" ref={progress} />}
      <DesignContext value={theme.design}>
        <Masthead
          theme={theme}
          lang={lang}
          nav={nav}
          language={language}
          dark={dark}
          toggleTheme={toggleTheme}
          drawer={panel === 'menu' || panel === 'search' ? panel : null}
          live={live}
          open={setPanel}
        />
        <main className={immersive ? 'readingPage' : 'wrap'}>
          {about ? (
            <About archive={routes.archive} theme={theme} lang={lang} posts={posts} />
          ) : archive ? (
            <Catalog
              posts={posts}
              theme={theme}
              lang={lang}
              savedOnly={onlySaved}
              reset={() => activate('archive')}
            />
          ) : (
            theme.modules.map((k) =>
              !immersive || k === 'hero' || k === 'tools' ? (
                modules[k]
              ) : (
                <div key={k} className="wrap">
                  {modules[k]}
                </div>
              ),
            )
          )}
        </main>
        <Imprint
          routes={routes}
          markdown={'/' + lang + '/' + path + '.md'}
          theme={theme}
          lang={lang}
          language={language}
        />
        {panel === 'menu' ? (
          <Drawer key={panel} title={labels[panel]} lang={lang} close={close}>
            <div className="menu">
              {nav}
              {live && (
                <a className="liveNav" href={'/' + lang + '/live'}>
                  {t('پوشش زنده', 'Live coverage')}
                </a>
              )}
              <button onClick={() => setPanel('search')}>
                {t('جست‌وجو', 'Search')}
                <Search size={19} />
              </button>
              {language}
              <button onClick={toggleTheme}>
                {dark ? t('حالت روشن', 'Light mode') : t('حالت تیره', 'Dark mode')}
                {dark ? <Sun size={19} /> : <Moon size={19} />}
              </button>
            </div>
          </Drawer>
        ) : (
          panel && (
            <Dialog
              key={panel}
              title={labels[panel]}
              close={close}
              spotlight={panel === 'search'}
              wide={panel === 'network' || panel === 'image'}
            >
              {panel === 'search' && (
                <SearchPanel
                  archive={routes.archive}
                  lang={lang}
                  posts={posts}
                  story={isStory ? post : undefined}
                  network={hasGraph ? network : null}
                  select={select}
                  jump={jump}
                  close={close}
                />
              )}
              {panel === 'chapters' && chapters}
              {panel === 'preferences' && (
                <div className="preferences">
                  {typeSize}
                  <button onClick={toggleTheme}>
                    {dark ? <Sun size={18} /> : <Moon size={18} />}
                    {dark ? t('حالت روشن', 'Light mode') : t('حالت تیره', 'Dark mode')}
                  </button>
                  <button onClick={() => setPanel('search')}>
                    <Search size={18} />
                    {t('جست‌وجو در متن', 'Search this story')}
                  </button>
                  <button onClick={() => jump('top')}>
                    <ArrowUp size={18} />
                    {t('بازگشت به جلد', 'Back to cover')}
                  </button>
                </div>
              )}
              {panel === 'network' && network && (
                <Explorer
                  data={network}
                  lang={lang}
                  initial={entity}
                  blockCount={post.blocks.length}
                  onJump={(i) => jump('block-' + i)}
                />
              )}
              {panel === 'image' && image && <Lightbox fig={image} lang={lang} />}
              {panel === 'figures' && (
                <div className="results">
                  {figures.map(({ block, i }, k) => (
                    <button key={i} onClick={() => jump('block-' + i)}>
                      {block.chart ? <ChartNoAxesCombined /> : <Scan />}
                      <b>{number(k + 1, lang, 2)}</b>
                      {textIn(block.caption, lang)}
                    </button>
                  ))}
                </div>
              )}

              {panel === 'share' && (
                <div className="share">
                  <input
                    dir="ltr"
                    aria-label="URL"
                    ref={shareInput}
                    value={shareURL}
                    readOnly
                    onFocus={(e) => e.target.select()}
                  />
                  <button
                    className="primary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(shareURL)
                        setCopied(true)
                      } catch {
                        shareInput.current?.focus()
                        shareInput.current?.select()
                      }
                    }}
                  >
                    {copied ? <Check /> : <Copy />}
                    {copied ? t('کپی شد', 'Copied') : t('کپی پیوند', 'Copy link')}
                  </button>
                </div>
              )}
            </Dialog>
          )
        )}
      </DesignContext>
    </div>
  )
}
