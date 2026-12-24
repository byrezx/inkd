import type { Edition, Listing } from './reader'
import type { Lang, SiteRoutes } from '../../contracts/model'
import { textIn, authorNames, authorLine, plain } from './reader'

type Item = Listing & { updated: string }
const clean = (s: string) =>
  s
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
const xml = (v: string) =>
  clean(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
export const label = (s: string) => clean(s).replace(/([\\[\]<>])/g, '\\$1')
const cell = (s: string) => label(s).replaceAll('|', '\\|')
const url = (path: string, base: string) =>
  new URL(path, base).href.replaceAll('(', '%28').replaceAll(')', '%29')
const inlineText = (s: string) => s.replace(/\[\[[\w-]+\|([^\]]+)\]\]/g, '$1')
export function markdown({ post, slug }: Edition, lang: Lang, base: string, bilingual: boolean) {
  const fa = lang === 'fa'
  const link = base + '/' + lang + '/' + slug
  const chunks = [
    '# ' + label(textIn(post.title, lang)),
    post.page
      ? ''
      : [authorLine(post.author, lang), post.date, textIn(post.category, lang)].map(label).join(' · '),
    '[' +
      (fa ? 'نسخهٔ اصلی' : 'Read online') +
      '](' +
      link +
      ')' +
      (bilingual
        ? ' · [' +
          (fa ? 'English' : 'فارسی') +
          '](' +
          base +
          '/' +
          (fa ? 'en' : 'fa') +
          '/' +
          slug +
          '.md)'
        : ''),
    '![' + label(textIn(post.alt, lang)) + '](' + url(post.cover, base) + ')',
    textIn(post.deck, lang),
  ]
  if (bilingual && !fa && post.englishBrief) {
    chunks.push(
      '## English summary',
      ...post.englishBrief,
      '[Full article in Persian](' + base + '/fa/' + slug + '.md)',
    )
  } else {
    for (const b of post.blocks) {
      if (b.type === 'heading') chunks.push('## ' + label(textIn(b.label, lang)))
      if (b.type === 'text') chunks.push(inlineText(textIn(b.copy, lang)))
      if (b.type === 'quote')
        chunks.push(
          textIn(b.copy, lang)
            .split('\n')
            .map((line) => '> ' + line)
            .join('\n'),
        )
      if (b.type === 'sequence') {
        chunks.push('### ' + label(textIn(b.label, lang)))
        for (const [index, step] of b.steps.entries()) {
          chunks.push(
            index +
              1 +
              '. **' +
              label(textIn(step.label, lang)) +
              '** — ' +
              label(textIn(step.copy, lang)) +
              '\n\n   > ' +
              label(textIn(step.preview, lang)),
          )
        }
      }
      if (b.type === 'list') {
        let count = 0
        chunks.push(
          b.items
            .map((item, i) => {
              const level = b.levels?.[i] ?? 0
              const mark = b.ordered && !level ? ++count + '. ' : '- '
              return '    '.repeat(level) + mark + inlineText(textIn(item, lang)).replace(/\s*\n\s*/g, ' ')
            })
            .join('\n'),
        )
      }
      if (b.type === 'code') {
        const fence = '`'.repeat(Math.max(3, ...(b.code.match(/`+/g) ?? []).map((run) => run.length + 1)))
        chunks.push(fence + (b.language ?? '') + '\n' + b.code + '\n' + fence)
      }
      if (b.type === 'table') {
        if (b.caption) chunks.push(textIn(b.caption, lang))
          const line = (cells: string[]) =>
            '| ' + cells.map((c) => clean(inlineText(c)).replaceAll('|', '\\|')).join(' | ') + ' |'
        chunks.push(
          [
            line(b.columns.map((c) => textIn(c, lang))),
            line(b.columns.map(() => '---')),
            ...b.rows.map((row) => line(row.map((c) => textIn(c, lang)))),
          ].join('\n'),
        )
      }
      if (b.type === 'figure') {
        if (b.src) chunks.push('![' + label(textIn(b.description ?? b.caption, lang)) + '](' + url(b.src, base) + ')')
        chunks.push(textIn(b.caption, lang))
        const c = b.chart
        if (c) {
          const detail = c.rows.some((r) => r.detail)
          const columns = [
            textIn(c.unit, lang),
            ...c.columns.map((col) => textIn(col, lang)),
            ...(detail ? [fa ? 'توضیحات' : 'Details'] : []),
          ]
          const row = (cells: string[]) => '| ' + cells.map(cell).join(' | ') + ' |'
          chunks.push(
            [
              row(columns),
              row(columns.map(() => '---')),
              ...c.rows.map((r) =>
                row([
                  textIn(r.name, lang),
                  ...r.values.map((v) => (v === null ? '—' : String(v))),
                  ...(detail ? [r.detail?.[lang] ?? ''] : []),
                ]),
              ),
            ].join('\n'),
          )
        }
      }
    }
    if (post.notes.length)
      chunks.push(
        fa ? '## یادداشت‌ها' : '## Notes',
        post.notes.map((n, i) => i + 1 + '. ' + textIn(n, lang)).join('\n'),
      )
  }
  if (post.source)
    chunks.push(
      '[' +
        label(post.sourceName?.[lang] ?? (fa ? 'منبع' : 'Source')) +
        '](' +
        url(post.source, base) +
        ')',
    )
  return chunks.join('\n\n') + '\n'
}
const prolog = '<?xml version="1.0" encoding="UTF-8"?>\n'
export function sitemap(
  posts: Item[],
  base: string,
  languages: Lang[],
  routes: SiteRoutes,
  about = false,
) {
  const pairs = posts.flatMap((p) =>
    languages.map(
      (lang) =>
        '<url><loc>' +
        xml(base + '/' + lang + '/' + p.id) +
        '</loc><lastmod>' +
        xml(p.updated) +
        '</lastmod></url>',
    ),
  )
  return (
    prolog +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    languages.map((l) => '<url><loc>' + xml(base + '/' + l) + '</loc></url>').join('') +
    languages
      .map((l) => '<url><loc>' + xml(base + '/' + l + '/' + routes.archive) + '</loc></url>')
      .join('') +
    (about
      ? languages
          .map((l) => '<url><loc>' + xml(base + '/' + l + '/' + routes.about) + '</loc></url>')
          .join('')
      : '') +
    pairs.join('') +
    '</urlset>'
  )
}

export function feed(
  format: string,
  base: string,
  lang: Lang,
  posts: Item[],
  name: string,
  description: string,
) {
  const home = base + '/' + lang
  const self = home + '/' + format
  const summary = (p: Item) => plain(textIn(p.summary ?? p.deck, lang))
  const link = (p: Item) => home + '/' + p.id
  const published = (p: Item) => p.date + 'T00:00:00Z'
  const updated = posts.reduce(
    (date, p) => (p.updated > date ? p.updated : date),
    '1970-01-01T00:00:00.000Z',
  )
  if (format === 'feed.json')
    return JSON.stringify(
      {
        version: 'https://jsonfeed.org/version/1.1',
        title: name,
        language: lang,
        description,
        home_page_url: home,
        feed_url: self,
        items: posts.map((p) => ({
          id: link(p),
          url: link(p),
          title: textIn(p.title, lang),
          content_text: summary(p),
          date_published: published(p),
          date_modified: p.updated,
          image: url(p.cover, base),
          tags: [textIn(p.category, lang)],
          authors: authorNames(p.author, lang).map((name) => ({ name })),
          _inkd: { markdown: link(p) + '.md' },
        })),
      },
      null,
      2,
    )
  if (format === 'atom.xml')
    return (
      prolog +
      `<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${lang}">
<title>${xml(name)}</title><id>${xml(home)}</id><updated>${updated}</updated><author><name>${xml(name)}</name></author>
<link rel="self" href="${xml(self)}"/><link rel="alternate" href="${xml(home)}"/>
${posts
  .map(
    (p) => `<entry><id>${xml(link(p))}</id><title>${xml(textIn(p.title, lang))}</title>
<link rel="alternate" type="text/html" href="${xml(link(p))}"/><link rel="alternate" type="text/markdown" href="${xml(link(p))}.md"/>
${authorNames(p.author, lang)
  .map((name) => '<author><name>' + xml(name) + '</name></author>')
  .join(
    '',
  )}<published>${published(p)}</published><updated>${p.updated}</updated><summary>${xml(summary(p))}</summary></entry>`,
  )
  .join('\n')}
</feed>`
    )
  return (
    prolog +
    `<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${xml(name)}</title><description>${xml(description)}</description><link>${xml(home)}</link><language>${lang}</language>
<atom:link rel="self" href="${xml(self)}" type="application/rss+xml"/>
${posts
  .map(
    (p) => `<item><guid isPermaLink="true">${xml(link(p))}</guid><title>${xml(textIn(p.title, lang))}</title>
<link>${xml(link(p))}</link><pubDate>${new Date(published(p)).toUTCString()}</pubDate><category>${xml(textIn(p.category, lang))}</category>
${authorNames(p.author, lang)
  .map((name) => '<dc:creator>' + xml(name) + '</dc:creator>')
  .join('')}<description>${xml(summary(p))}</description></item>`,
  )
  .join('\n')}
</channel></rss>`
  )
}
