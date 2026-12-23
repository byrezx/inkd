import type { Language } from '../contracts/languages.ts'
import { z } from 'zod'
import { id, contracts, translated } from '../contracts/model.ts'
import { parsePair } from './markdown.ts'
import { Problem, type Store } from './store.ts'

function authoringSchemas(primary: Language) {
  const { localized, models } = contracts[primary]
  const style = z.strictObject({
    id,
    base: z.number().int().nonnegative(),
    from: id.optional().describe('Live template ID to clone. Only when creating a new template.'),
    settings: models.template.partial(),
  })
  const draft = z.strictObject({
    id: id.describe('Choose the URL slug, unique within this publication.'),
    template: id.optional().describe('Defaults to the published site template, then journal.'),
    title: localized,
    paragraphs: z.array(localized).min(1).max(150),
    category: localized.optional(),
    author: models.post.shape.author.optional(),
    page: z.boolean().optional(),
    deck: localized.optional(),
    date: z.iso.date().optional(),
    cover: models.post.shape.cover.optional(),
    alt: localized.optional(),
  })
  const fromMarkdown = draft.omit({ title: true, paragraphs: true, deck: true }).extend({
    source: translated(z.string().max(200000), primary),
  })
  return { style, draft, fromMarkdown }
}
export const authoring = { en: authoringSchemas('en'), fa: authoringSchemas('fa') }
const { style, draft, fromMarkdown } = authoring.en
export async function saveStyle(store: Store, { id, base, from, settings }: z.infer<typeof style>) {
  if (base > 0 && from) throw new Problem('Clone into a new template with base 0')
  if (!Object.keys(settings).length && !from) throw new Problem('No settings supplied')
  const prior = from
    ? await store.publicRecord('template', from)
    : base
      ? await store.get('template', id)
      : null
  if ((from || base) && !prior) throw new Problem('Missing template')
  return store.write({
    kind: 'template',
    id,
    base,
    action: 'save',
    body: {
      ...(prior ? JSON.parse(prior.body) : {}),
      ...settings,
    },
  })
}
export async function saveDraft(
  store: Store,
  input: z.infer<typeof draft> | z.infer<typeof fromMarkdown>,
) {
  const data =
    'source' in input
      ? parsePair(input.source, store.languages.language)
      : {
          title: input.title,
          deck: input.deck ?? input.title,
          blocks: input.paragraphs.map((copy) => ({ type: 'text', copy })),
        }
  const site = !input.template && (await store.publicRecord('routes', 'site'))
  const template =
    input.template ??
    (site ? store.models.routes.parse(JSON.parse(site.body)).template : undefined) ??
    'journal'
  const pub = await store.publicRecord('template', template)
  if (!pub) throw new Problem('Publish the template first')
  const theme = store.models.template.parse(JSON.parse(pub.body))
  if (input.cover && !input.alt) throw new Problem('Include alt text for the cover')
  if (!input.cover && !theme.defaultCover)
    throw new Problem('Choose a cover and alt text, or set defaultCover in the template')
  const words = data.blocks
    .map((b) => ('copy' in b ? b.copy?.[store.languages.language] : ''))
    .join(' ')
    .split(/\s+/).length
  return store.write({
    kind: 'post',
    id: input.id,
    base: 0,
    action: 'save',
    body: {
      ...data,
      template,
      author: input.author ?? theme.brand,
      page: input.page,
      category:
        input.category ??
        (store.languages.secondary
          ? { en: 'Note', fa: 'یادداشت' }
          : store.languages.language === 'fa'
            ? { fa: 'یادداشت' }
            : { en: 'Note' }),
      cover: input.cover ?? theme.defaultCover?.src,
      alt: input.alt ?? theme.defaultCover?.alt,
      date: input.date ?? new Date().toISOString().slice(0, 10),
      minutes: Math.max(1, Math.ceil(words / 200)),
      notes: [],
    },
  })
}
