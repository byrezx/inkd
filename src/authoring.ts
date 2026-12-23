import type { Language } from '../contracts/languages.ts'
import { z } from 'zod'
import { id, contracts, translated } from '../contracts/model.ts'
import { formats, maxSourceBytes } from '../contracts/ingest.ts'
import type { RawBlock } from './ingest.ts'
import { parsePair } from './markdown.ts'
import { maxRecordBytes, Problem, type Store } from './store.ts'

function authoringSchemas(primary: Language) {
  const { localized, models } = contracts[primary]
  const style = z.strictObject({
    id,
    base: z.number().int().nonnegative(),
    from: id.optional().describe('Live template ID to clone. Only when creating a new template.'),
    settings: models.template.partial(),
    preview: z.boolean().optional().describe('Validate and return the full proposed template without saving'),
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
  const fromSource = draft.omit({ title: true, paragraphs: true }).extend({
    content: z
      .string()
      .min(1)
      .max(maxSourceBytes)
      .describe('The raw material, unedited. Up to 900 KB of UTF-8.'),
    format: z.enum(formats).optional().describe('Detected from the content when omitted'),
    title: localized.optional().describe('Needed when the source has no title of its own'),
    source: models.post.shape.source.describe('HTTPS address of the original, shown as a credit'),
    sourceName: models.post.shape.sourceName,
    preview: z.boolean().optional().describe('Return the converted record without saving it'),
  })
  return { style, draft, fromMarkdown, fromSource }
}
export const authoring = { en: authoringSchemas('en'), fa: authoringSchemas('fa') }
const { style, draft, fromMarkdown, fromSource } = authoring.en
export async function saveStyle(store: Store, { id, base, from, settings, preview }: z.infer<typeof style>) {
  if (base > 0 && from) throw new Problem('Clone into a new template with base 0')
  if (!Object.keys(settings).length && !from) throw new Problem('No settings supplied')
  const prior = from
    ? await store.publicRecord('template', from)
    : base
      ? await store.get('template', id)
      : null
  if ((from || base) && !prior) throw new Problem('Missing template')
  if (base && prior?.version !== base) throw new Problem('Version conflict. Read the current record first.')
  const body = { ...(prior ? JSON.parse(prior.body) : {}), ...settings }
  if (preview) {
    if (!base && (await store.get('template', id))) throw new Problem('Template ID already exists')
    return {
      kind: 'template' as const,
      id,
      base,
      preview: true as const,
      body: store.models.template.parse(body),
    }
  }
  return store.write({
    kind: 'template',
    id,
    base,
    action: 'save',
    body,
  })
}
type Meta = Omit<z.infer<typeof fromSource>, 'content' | 'format' | 'title' | 'preview'>
type Body = { title: unknown; deck: unknown; blocks: object[]; source?: string; sourceName?: unknown }
export async function saveDraft(store: Store, input: z.infer<typeof draft> | z.infer<typeof fromMarkdown>) {
  const data: Body =
    'source' in input
      ? parsePair(input.source, store.languages.language)
      : {
          title: input.title,
          deck: input.deck ?? input.title,
          blocks: input.paragraphs.map((copy) => ({ type: 'text', copy })),
        }
  return store.write({
    kind: 'post',
    id: input.id,
    base: 0,
    action: 'save',
    body: await compose(store, input, data),
  })
}

// Fill in everything a new post needs from the published template.
async function compose(store: Store, input: Meta | z.infer<typeof fromMarkdown>, data: Body) {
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
    .flatMap((b) => ('copy' in b ? [b.copy] : 'items' in b ? (b.items as unknown[]) : []))
    .map((copy) => (copy as Partial<Record<Language, string>>)[store.languages.language])
    .join(' ')
    .split(/\s+/).length
  return {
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
  }
}

export async function saveSource(store: Store, input: z.infer<typeof fromSource>) {
  const { content, format, title, preview, ...meta } = input
  const { ingest } = await import('./ingest.ts')
  const primary = store.languages.language
  const { report, ...found } = ingest(content, format, input.source)
  const warnings = [...report.warnings]
  const local = (value: string) => ({ [primary]: value }) as { en: string } | { fa: string }
  const heading = title ?? (found.title ? local(found.title) : undefined)
  if (!heading) throw new Problem('The source has no title. Supply title.')
  let deck: unknown = input.deck
  let blocks = found.blocks
  if (!deck) {
    const [first] = blocks
    if (found.deck) deck = local(found.deck)
    else if (first.type === 'text' && reads(first.value) && blocks.length > 1) {
      deck = local(first.value)
      blocks = blocks.slice(1)
    } else {
      deck = heading
      warnings.push('No introduction found. The title was reused. Write a deck.')
    }
  }
  const author = input.author ?? (found.author ? local(found.author) : undefined)
  const date = validDate(found.date)
  if (!author) warnings.push('No author found. The publication name was used. Confirm the credit.')
  if (!input.date)
    warnings.push(
      date
        ? 'The date ' + found.date + ' comes from page metadata. Compare it with the text.'
        : found.date
          ? 'The source date was invalid. Today was used.'
          : 'No date found. Today was used.',
    )
  if (!input.source) warnings.push('No source address given. Add source if this was published elsewhere.')
  if (found.language && found.language !== primary)
    warnings.push(
      'The source says its language is ' + found.language + '. This publication needs ' + primary + '.',
    )
  const body = await compose(
    store,
    { ...meta, author, date: input.date ?? date },
    {
      title: heading,
      deck,
      blocks: blocks.map((block) => localizeBlock(block, local)),
      source: input.source,
      sourceName: input.sourceName,
    },
  )
  const result = { report: { ...report, warnings } }
  if (preview) {
    const parsed = store.models.post.parse(body)
    if (new TextEncoder().encode(JSON.stringify(parsed)).length > maxRecordBytes)
      throw new Problem('Record exceeds 800 KB. Split the source into smaller sections.')
    return { ...result, body: parsed }
  }
  return {
    ...(await store.write({ kind: 'post', id: input.id, base: 0, action: 'save', body })),
    ...result,
  }
}
// Reference numbers, bylines and letterheads often come first. An introduction is a sentence, shown without links.
const reads = (value: string) =>
  value.length <= 400 &&
  !value.includes('](') &&
  /\p{L}+(?:\s+\S+){4,}/u.test(value) &&
  /[.!?…؟۔]["”’»)\]]*$/u.test(value.trim())
const validDate = (value?: string) => (z.iso.date().safeParse(value).success ? value : undefined)
function localizeBlock(block: RawBlock, local: (value: string) => Record<string, string>) {
  switch (block.type) {
    case 'heading':
      return { type: block.type, label: local(block.value) }
    case 'text':
    case 'quote':
      return { type: block.type, copy: local(block.value) }
    case 'list':
      return { ...block, items: block.items.map(local) }
    case 'table':
      return {
        ...block,
        columns: block.columns.map(local),
        rows: block.rows.map((row) => row.map(local)),
        caption: block.caption && local(block.caption),
      }
    case 'figure':
      return { ...block, caption: local(block.caption) }
    case 'code':
      return block
  }
}
