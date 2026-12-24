import { Search, Sun, Moon, Menu, ArrowUp, ArrowUpLeft, ArrowUpRight } from 'lucide-react'
import type { Lang, Theme, SiteRoutes } from '../../../contracts/model'
import type { ReactNode } from 'react'
import { textIn } from '../reader'

type Identity = { theme: Theme; lang: Lang }
export function PublicationName({ theme, lang }: { theme: Pick<Theme, 'brand' | 'mark'>; lang: Lang }) {
  const name = textIn(theme.brand, lang)
  if (theme.mark === '/icon.svg' && name === 'Inkd Journal')
    return (
      <span className="journalName" dir="ltr">
        <img src="/inkd.svg" alt="Inkd" width={148} height={48} />
        <em>Journal</em>
      </span>
    )
  return (
    <>
      {theme.mark && <img src={theme.mark} alt="" width={56} height={56} />}
      <span dir="auto">{name}</span>
    </>
  )
}

export function Wordmark({ theme, lang }: Identity) {
  return (
    <a className="brand" href={'/' + lang} aria-label={textIn(theme.brand, lang)}>
      <PublicationName theme={theme} lang={lang} />
    </a>
  )
}

function Horizon() {
  return (
    <svg
      className="horizon"
      aria-hidden="true"
      viewBox="0 0 1440 158"
      preserveAspectRatio="none"
      fill="none"
    >
      <circle cx="972" cy="79" r="42" fill="var(--accent)" />
      <path fill="var(--foot)" d="M0 16C189 2 283 167 552 92S808 140 989 86S1178 161 1440 28V160H0Z" />
      {Array.from({ length: 34 }, (_, i) => {
        const t = i / 33
        return (
          <path
            key={i}
            stroke="currentColor"
            strokeWidth=".92"
            opacity={0.52 + t * 0.34}
            d={`M0 ${16 + 148 * t}C189 ${2 + 192 * t} 283 ${167 - 39 * t} 552 ${92 + 75 * t}S808 ${140 + 23 * t} 989 ${86 + 51 * t}S1178 ${161 + 78 * t} 1440 ${28 + 110 * t}`}
          />
        )
      })}
    </svg>
  )
}

export function navigationHref(item: Theme['navigation'][number], lang: Lang, routes: SiteRoutes) {
  const home = '/' + lang + '/'
  switch (item.target) {
    case 'about':
      return home + routes.about
    case 'archive':
      return home + routes.archive
    case 'saved':
      return home + routes.archive + '#saved'
    case 'page':
      return home + item.slug
    default:
      return undefined
  }
}
export function Imprint({
  theme,
  lang,
  routes,
  language,
  markdown,
}: Identity & {
  routes: SiteRoutes
  language: ReactNode
  markdown: string
}) {
  const fa = lang === 'fa'
  const settings = theme.footer
  if (settings?.style === 'hidden') return null
  const Arrow = fa ? ArrowUpLeft : ArrowUpRight
  return (
    <footer className="imprint">
      <div className="wrap colophon">
        <div className="signoff">
          <Wordmark theme={theme} lang={lang} />
          <p>{textIn(settings?.line ?? theme.description, lang)}</p>
        </div>
        <div className="footLinks">
          {theme.navigation.map((item) => {
            const href = navigationHref(item, lang, routes)
            return href ? (
              <a key={href} href={href} data-nav={item.target}>
                {textIn(item.label, lang)}
              </a>
            ) : null
          })}
        </div>
        <div className="footLinks">
          {settings?.links?.map((item) => (
            <a href={item.href} key={item.href} rel="noopener noreferrer">
              {textIn(item.label, lang)} <Arrow size={15} />
            </a>
          ))}
          <a href={'/' + lang + '/feed.xml'} dir="ltr">
            RSS <Arrow size={15} />
          </a>
          <a href={markdown} dir="ltr">
            Markdown <Arrow size={15} />
          </a>
          {language}
        </div>
        <a
          className="toStart"
          href="#top"
          aria-label={fa ? 'بازگشت به بالا' : 'Back to top'}
          title={fa ? 'بازگشت به بالا' : 'Back to top'}
        >
          <ArrowUp />
        </a>
      </div>
      {settings?.style !== 'simple' && <Horizon />}
    </footer>
  )
}

export function Masthead({
  theme,
  lang,
  nav,
  language,
  dark,
  toggleTheme,
  open,
  live,
  drawer,
}: Identity & {
  live: boolean
  drawer: 'menu' | 'search' | null
  nav: ReactNode
  language: ReactNode
  dark: boolean
  toggleTheme: () => void
  open: (panel: 'search' | 'menu') => void
}) {
  const fa = lang === 'fa'
  return (
    <header className={'folio ' + (theme.header ?? 'centered')}>
      <div className="wrap mast">
        <button
          className="hamburger icon"
          aria-expanded={drawer === 'menu'}
          aria-controls={drawer === 'menu' ? 'reader-drawer' : undefined}
          aria-label={fa ? 'منو' : 'Menu'}
          onClick={() => open('menu')}
        >
          <Menu />
        </button>
        <nav aria-label={fa ? 'منو' : 'Menu'}>
          {nav}
          {live && (
            <a className="liveNav" href={'/' + lang + '/live'}>
              {fa ? 'زنده' : 'Live'}
            </a>
          )}
        </nav>
        <Wordmark theme={theme} lang={lang} />
        <div className="utilities">
          <button
            className="icon findButton"
            aria-expanded={drawer === 'search'}
            aria-haspopup="dialog"
            aria-controls={drawer === 'search' ? 'site-search' : undefined}
            aria-label={fa ? 'جست‌وجو' : 'Search'}
            aria-keyshortcuts="Meta+k Control+k"
            onClick={() => open('search')}
          >
            <Search />
            <span>{fa ? 'جست‌وجو' : 'Search'}</span>
            <kbd dir="ltr">⌘ K</kbd>
          </button>
          <button
            className="icon night"
            aria-label={fa ? 'تغییر روشنایی' : 'Toggle theme'}
            onClick={toggleTheme}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          {language}
          <button
            className="desktopMenu icon"
            aria-expanded={drawer === 'menu'}
            aria-controls={drawer === 'menu' ? 'reader-drawer' : undefined}
            aria-label={fa ? 'منو' : 'Menu'}
            onClick={() => open('menu')}
          >
            <Menu size={20} />
          </button>
        </div>
      </div>
    </header>
  )
}
