import { cache } from 'react'
import { notFound } from 'next/navigation'
import { settings } from '@publication'
import type { LiveEdition, StreamHead, Identity } from '../../../../contracts/live'
import { readRoutes, textIn, type Edition, type Listing } from '../../reader'
import { liveCover } from '../../components/LiveArt'
import { LiveBlog, LiveIndex } from '../../components/LiveBlog'
import { Preview } from '../../components/Preview'
import { Reader } from '../../components/Reader'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ path?: string[] }> }
const identifier = /^[A-Za-z0-9][\w-]{0,95}$/

async function read<T>(suffix: string): Promise<T> {
  const { origin, project } = settings()
  if (!identifier.test(project)) throw Error('Invalid INKD_PROJECT')
  const response = await fetch(new URL('/v1/' + project + suffix, origin), {
    cache: 'no-store',
    redirect: 'manual',
  })
  if (response.status === 404) notFound()
  if (!response.ok) throw Error('Publication unavailable')
  return response.json()
}

// Share a single snapshot between the metadata and page during this request.
const resolvePage = cache(async (lang: 'en' | 'fa', slug?: string, stream?: string) => {
  const config = settings()
  const bilingual = Boolean(config.secondary)
  const routes = await readRoutes(config)
  const fa = lang === 'fa'
  if (slug === 'live') {
    const brand = (head?: StreamHead) =>
      read<Identity>('/identity/' + (head?.template ?? routes.template ?? 'journal'))
    if (stream) {
      const initial = await read<LiveEdition>('/streams/' + stream)
      const identity = { ...(await brand(initial.head)), routes }
      return {
        title: textIn(initial.head.title, lang) + ' · ' + textIn(identity.brand, lang),
        description: textIn(initial.head.description, lang),
        path: '/live/' + stream,
        cover: liveCover(initial.head, lang),
        content: (
          <LiveBlog
            key={lang + stream}
            initial={initial}
            lang={lang}
            identity={identity}
            bilingual={bilingual}
          />
        ),
      }
    }
    const initial = await read<StreamHead[]>('/streams')
    const identity = { ...(await brand(initial[0])), routes }
    return {
      title: (fa ? 'پوشش زنده' : 'Live coverage') + ' · ' + textIn(identity.brand, lang),
      path: '/live',
      content: <LiveIndex lang={lang} initial={initial} identity={identity} bilingual={bilingual} />,
    }
  }
  // Direct story requests can load their edition and related posts concurrently.
  const about = slug === routes.about
  const [posts, requested, coverage] = await Promise.all([
    read<Listing[]>('/posts'),
    slug && !about && slug !== routes.archive ? read<Edition>('/posts/' + slug) : undefined,
    read<StreamHead[]>('/streams').catch(() => []),
  ])
  const archive = (!slug && posts.length !== 1) || slug === routes.archive
  if (!posts.length && !requested) {
    if (!archive) notFound()
    const title = fa ? 'هنوز مطلبی منتشر نشده است.' : 'No stories published yet.'
    return { title, path: '', content: <main>{title}</main> }
  }
  if (archive) {
    while (posts.length % 100 === 0) {
      const page = await read<Listing[]>('/posts?offset=' + posts.length)
      posts.push(...page)
      if (page.length < 100) break
    }
  }
  const edition =
    requested ??
    (await read<Edition>(
      '/posts/' + (archive || about ? posts[0].id + '?view=index' : (slug ?? posts[0].id)),
    ))
  const { theme, post } = edition
  const activePath = about ? routes.about : archive ? routes.archive : edition.slug
  const title = about
    ? (theme.about?.title[lang] ?? (fa ? 'درباره' : 'About'))
    : archive
      ? (theme.archive?.title[lang] ?? (fa ? 'نوشته‌ها' : 'Stories'))
      : textIn(post.title, lang)
  return {
    title: about
      ? (fa ? 'درباره' : 'About') + ' | ' + textIn(theme.brand, lang)
      : title + ' | ' + textIn(theme.brand, lang),
    description: textIn(archive || about ? theme.description : post.deck, lang),
    path: '/' + activePath,
    content: (
      <Reader
        key={lang + ':' + activePath}
        routes={routes}
        about={about}
        live={theme.live !== false && coverage.length > 0}
        archive={archive}
        bilingual={bilingual}
        lang={lang}
        {...edition}
        posts={posts}
      />
    ),
  }
})

async function previewLanguage({ params }: Props) {
  const { path = [] } = await params
  const [lang] = path
  if (path.length === 3 && path[1] === '_' && path[2] === 'preview' &&
      (lang === 'en' || lang === 'fa') && settings().languages.includes(lang)) return lang
  return undefined
}

async function route({ params }: Props) {
  const { path = [] } = await params
  const [lang = settings().language, slug, stream] = path
  if (
    (lang !== 'en' && lang !== 'fa') ||
    !settings().languages.includes(lang) ||
    path.length > (slug === 'live' ? 3 : 2) ||
    path.slice(1).some((s) => !identifier.test(s))
  )
    notFound()
  return { lang, page: await resolvePage(lang, slug, stream) }
}

export async function generateMetadata(props: Props) {
  if (await previewLanguage(props))
    return { title: 'Private preview', icons: { icon: '/icon.svg' }, robots: { index: false, follow: false } }
  const { lang, page } = await route(props)
  const { publicURL: base, language, secondary } = settings()
  const url = (locale: string) => new URL('/' + locale + page.path, base).href
  return {
    title: page.title,
    description: page.description,
    ...(base
      ? {
          ...(page.cover && {
            openGraph: {
              title: page.title,
              description: page.description,
              url: url(lang),
              images: [{ url: new URL(page.cover.src, base).href, alt: page.cover.alt }],
            },
          }),
          alternates: {
            canonical: url(lang),
            ...(secondary
              ? {
                  languages: {
                    [language]: url(language),
                    [secondary]: url(secondary),
                    'x-default': url(language),
                  },
                }
              : {}),
          },
        }
      : {}),
  }
}

export default async function Page(props: Props) {
  const lang = await previewLanguage(props)
  if (lang) return <Preview lang={lang} />
  return (await route(props)).page.content
}
