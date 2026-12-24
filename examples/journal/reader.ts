import type { PublicRoutes, Story, Theme, Network, Lang, Local } from '../../contracts/model'

// The public API only includes configured languages. Keep a single-language
// edition readable if the site settings and CMS temporarily differ.
export function textIn(value: Local, lang: Lang) {
  return value[lang] ?? value.en ?? value.fa ?? ''
}

export function nodeName(node: Network['nodes'][number], lang: Lang) {
  if (lang === 'fa' && !node.fa && node.n) return node.n
  return textIn(node, lang)
}

export async function readRoutes({
  origin,
  project,
}: {
  origin: string
  project: string
}): Promise<PublicRoutes> {
  const response = await fetch(new URL('/v1/' + encodeURIComponent(project) + '/routes', origin), {
    cache: 'no-store',
    redirect: 'manual',
  })
  if (!response.ok) throw Error('Publication routes unavailable')
  return response.json()
}
export type Edition = { post: Story; theme: Theme; slug: string; network: Network | null }
export type Listing = Pick<
  Story,
  'title' | 'date' | 'category' | 'cover' | 'minutes' | 'deck' | 'summary' | 'author' | 'page'
> & { id: string }
export function authorNames(author: Story['author'], lang: Lang) {
  return (Array.isArray(author) ? author : [author]).filter(Boolean).map((a) => textIn(a, lang))
}
export function authorLine(author: Story['author'], lang: Lang) {
  return new Intl.ListFormat(lang, { type: 'conjunction' }).format(authorNames(author, lang))
}
// Fit ordinary words to the column. Very long strings wrap at the minimum font size.
export const wordFit = (title: string) =>
  ({ '--word': title.split(/\s+/).reduce((width, word) => Math.max(width, word.length), 1) }) as Record<string, number>
export function number(x: number, lang: Lang, pad = 1) {
  return x.toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-US', {
    minimumIntegerDigits: pad,
    maximumFractionDigits: 4,
    useGrouping: false,
  })
}
export function date(value: string, lang: Lang) {
  return new Date(value + 'T12:00:00Z').toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}
export const plain = (text: string) =>
  text.replace(/\[\[[\w-]+\|([^\]]+)\]\]/g, '$1').replace(/\[([^\]]+)\]\(https:[^)]+\)/g, '$1')
export const normalize = (text: string) =>
  text
    .toLowerCase()
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .replace(/[\u200c\s]/g, '')
