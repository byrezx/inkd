import type { Language, Languages } from './languages.ts'
import { z } from 'zod'

export const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/)
const pathSegment = id.refine((value) => !['live', 'AGENTS', 'index'].includes(value), 'Reserved path')
const routes = z
  .strictObject({
    template: id
      .optional()
      .describe('Published default for the archive, About, new drafts and unstyled streams'),
    useForAllPosts: z
      .boolean()
      .optional()
      .describe('Render existing articles and pages with the publication template too'),
    archive: pathSegment.refine((value) => value !== 'about', 'Reserved About path').default('stories'),
    about: pathSegment
      .refine((value) => !['stories', 'reports'].includes(value), 'Reserved archive path')
      .default('about'),
  })
  .refine((value) => value.archive !== value.about, 'Archive and About need different paths')
  .refine((value) => !value.useForAllPosts || !!value.template, 'Choose a published site template first')
  .describe('Site-wide paths and template. Save under id site, then submit, approve and publish.')
export type SiteRoutes = z.infer<typeof routes>
export type PublicRoutes = SiteRoutes & { aliases: Record<string, string> }
export const text = z.string().trim().min(1).max(15000)
export const translated = (field: z.ZodString, primary: Language) =>
  primary === 'fa'
    ? z.strictObject({ fa: field, en: field.optional() })
    : z.strictObject({ en: field, fa: field.optional() })

// A single-language edition omits the other key, even if the draft includes it.
// Public responses always contain at least one of the two languages.
export type Local = { en: string; fa?: string } | { fa: string; en?: string }
export type EditionFields<T> = T extends { en: string } | { fa: string }
  ? keyof T extends 'en' | 'fa'
    ? Local
    : Omit<T, Language | 'noteEn'> & Local & Partial<Pick<T, 'noteEn' & keyof T>>
  : T extends object
    ? { [K in keyof T]: EditionFields<T[K]> }
    : T

export function publicJson(data: unknown, init: ResponseInit, profile: Languages) {
  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  return new Response(
    JSON.stringify(data, (_key, value) => {
      if (!profile.secondary && _key === 'englishBrief') return undefined
      if (
        !value ||
        typeof value !== 'object' ||
        (typeof value.en !== 'string' && typeof value.fa !== 'string')
      )
        return value
      if (Object.keys(value).every((key) => key === 'en' || key === 'fa')) {
        const main = value[profile.language] ?? value.en ?? value.fa
        return profile.secondary
          ? { [profile.language]: main, [profile.secondary]: value[profile.secondary] ?? main }
          : { [profile.language]: main }
      }
      // Graph labels share their record with node and edge attributes.
      if ('sec' in value || ('a' in value && 'b' in value)) {
        const fa = value.fa ?? value.n ?? value.l ?? value.en
        return {
          ...value,
          en: profile.languages.includes('en') ? (value.en ?? fa) : undefined,
          fa: profile.languages.includes('fa') ? fa : undefined,
          ...(!profile.secondary && profile.language === 'en'
            ? { n: undefined, l: undefined, note: undefined }
            : {}),
          ...(!profile.secondary && profile.language === 'fa' ? { noteEn: undefined } : {}),
        }
      }
      return value
    }),
    { ...init, headers },
  )
}
const link = z
  .string()
  .regex(/^https:\/\/[^\s]+$/)
  .url()
// Only trusted, bundled vector art can be selected by an agent.
const asset = z.union([
  z.enum(['/icon.svg', '/relay.svg']),
  link,
  z.string().regex(/^\/[a-zA-Z0-9_-][a-zA-Z0-9_./-]*\.(png|webp|jpg|jpeg|avif)$/),
])
const color = z.string().regex(/^#[\da-fA-F]{6}$/)
const year = z.number().int()
function createContracts(primary: Language) {
  const localized = translated(text, primary)
  const node = z.strictObject({
    id,
    ...localized.shape,
    n: text.optional().describe('Earlier Persian label, use fa for new nodes'),
    note: z.string().optional().describe('Persian note'),
    noteEn: z.string().default(''),
    sec: id,
    L: z.number().default(1).describe('Level, 0 for central nodes'),
    s: z.number().default(0).describe('1 to highlight the node'),
    w: z.number().default(1).describe('Visual weight'),
    y0: year.optional(),
    y1: year.optional(),
    m: z.array(z.number().int()).default([]).describe('Article block indexes'),
  })
  const edge = z.strictObject({
    a: id,
    b: id,
    k: id,
    l: z.string().optional().describe('Earlier Persian label, use fa for new edges'),
    ...translated(z.string(), primary).shape,
    y0: year.optional(),
    y1: year.optional(),
  })
  const dataset = z
    .strictObject({
      name: localized,
      nodes: z.array(node).min(1),
      edges: z.array(edge),
      sections: z.record(id, localized),
      kinds: z.record(id, localized),
    })
    .refine((d) => {
      const ids = new Set(d.nodes.map((n) => n.id))
      return (
        ids.size === d.nodes.length &&
        d.nodes.every((n) => Object.hasOwn(d.sections, n.sec)) &&
        d.edges.every((e) => ids.has(e.a) && ids.has(e.b) && Object.hasOwn(d.kinds, e.k))
      )
    }, 'Check the unique node IDs, edge endpoints and categories')
  const row = z.strictObject({
    name: localized,
    values: z.array(z.number().nullable()),
    detail: localized.optional(),
    entity: id.optional(),
  })
  const index = z.number().int().nonnegative()
  const chart = z
    .strictObject({
      links: z
        .array(z.strictObject({ start: index, end: index, label: localized }))
        .min(1)
        .optional(),
      type: z.enum(['pie', 'bar', 'line', 'table', 'profiles']),
      unit: localized,
      maximum: z.number().positive().optional(),
      columns: z.array(localized).min(1),
      rows: z.array(row).min(1),
    })
    .refine(
      (c) =>
        (!c.links || c.links.every((e) => e.start < c.rows.length && e.end < c.rows.length)) &&
        c.rows.every((r) => r.values.length === c.columns.length),
      'Row lengths must match columns',
    )
  const sequence = z.strictObject({
    type: z.literal('sequence'),
    label: localized,
    steps: z
      .array(z.strictObject({ label: localized, copy: localized, preview: localized }))
      .min(2)
      .max(12),
  })
  const block = z.discriminatedUnion('type', [
    sequence,
    z.strictObject({ type: z.literal('heading'), label: localized }),
    z.strictObject({ type: z.literal('text'), copy: localized, focus: z.array(id).optional() }),
    z
      .strictObject({
        type: z.literal('list'),
        ordered: z.boolean().optional(),
        items: z.array(localized).min(1).max(2000),
        levels: z
          .array(z.number().int().min(0).max(6))
          .optional()
          .describe('Indent of each item in a nested list, 0 for the outer level'),
      })
      .refine((l) => !l.levels || l.levels.length === l.items.length, 'Give every item a level'),
    z.strictObject({
      type: z.literal('code'),
      code: z.string().min(1).max(100000),
      language: z.string().max(40).optional(),
    }),
    z
      .strictObject({
        type: z.literal('table'),
        caption: localized.optional(),
        columns: z.array(localized).min(1).max(24),
        rows: z.array(z.array(translated(z.string().max(2000), primary))).min(1).max(500),
      })
      .refine(
        (t) => t.rows.every((row) => row.length === t.columns.length),
        'Row lengths must match columns',
      )
      .describe('Text table. For numbers worth plotting use a figure with a chart.'),
    z
      .strictObject({
        type: z.literal('figure'),
        caption: localized,
        src: asset.optional().describe('Required unless the figure has a chart'),
        chart: chart.optional(),
        description: localized.optional(),
      })
      .refine((f) => f.src || f.chart, 'A figure needs an image or a chart'),
    z.strictObject({ type: z.literal('quote'), copy: localized }),
  ])
  const post = z
    .strictObject({
      template: id,
      network: id.optional(),
      title: localized,
      deck: localized,
      summary: localized.optional(),
      category: localized,
      cover: asset,
      artwork: z
        .strictObject({
          mobile: asset,
          motion: z
            .discriminatedUnion('scene', [
              z.strictObject({
                scene: z.enum(['engraving', 'signal']),
                speed: z.number().min(0.25).max(2),
              }),
              z.strictObject({
                scene: z.literal('rail'),
                speed: z.number().min(0.25).max(2),
                background: asset,
                mobileBackground: asset,
              }),
            ])
            .optional(),
          ink: color,
          accent: color,
          night: color,
          stops: z
            .array(
              z.strictObject({
                block: index,
                label: localized,
                copy: localized,
                position: z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)]),
              }),
            )
            .max(6),
        })
        .optional(),
      alt: localized,
      author: z.union([localized, z.array(localized).min(1).max(20)]),
      page: z.boolean().optional(),
      portrait: asset.optional(),
      date: z.iso.date(),
      source: link.optional(),
      sourceName: localized.optional(),
      minutes: z.number().int().positive(),
      englishBrief: z.array(text).min(1).optional(),
      legacyId: z.number().int().optional(),
      blocks: z.array(block).min(1),
      notes: z.array(localized),
    })
    .refine(
      (story) =>
        story.artwork?.stops.every((stop) => story.blocks[stop.block]?.type === 'heading') ?? true,
      'Cover links must lead to a section heading',
    )
  const font = z.enum(['sans', 'serif', 'system'])
  const direction = z.enum(['auto', 'rtl', 'ltr'])
  const template = z.strictObject({
    design: z
      .strictObject({
        headingFont: font.optional(),
        bodyFont: font.optional(),
        contentWidth: z.number().int().min(900).max(1600).optional(),
        imageRadius: z.number().int().min(0).max(48).optional(),
        lineHeight: z.number().min(1.35).max(2.4).optional(),
        direction: z
          .strictObject({ en: direction, fa: direction })
          .optional()
          .describe('Text direction by edition. Controls follow the interface language.'),
        dark: z.strictObject({ paper: color, ink: color, accent: color }).optional(),
      })
      .optional(),
    archive: z
      .strictObject({
        title: localized,
        layout: z.enum(['grid', 'list']),
        featured: z.boolean().optional(),
      })
      .optional(),
    brand: localized,
    live: z.boolean().optional(),
    about: z
      .strictObject({
        title: localized,
        cover: asset.optional(),
        alt: localized.optional(),
        sections: z.array(z.strictObject({ heading: localized, copy: localized })).max(8),
      })
      .optional(),
    header: z.enum(['centered', 'inline']).optional(),
    footer: z
      .strictObject({
        style: z.enum(['landscape', 'simple', 'hidden']),
        line: localized.optional(),
        links: z
          .array(z.strictObject({ label: localized, href: link }))
          .max(5)
          .optional(),
      })
      .optional(),
    mark: asset.optional(),
    defaultCover: z.strictObject({ src: asset, alt: localized }).optional(),
    description: localized,
    accent: color,
    paper: color,
    ink: color,
    column: z.number().int().min(540).max(880),
    baseSize: z.number().min(16).max(25),
    hero: z.enum(['split', 'stacked', 'immersive', 'panorama']),
    showAuthor: z.boolean(),
    navigation: z.array(
      z.union([
        z.strictObject({ target: z.literal('page'), slug: id, label: localized }),
        z.strictObject({
          label: localized,
          target: z.enum(['article', 'network', 'figures', 'notes', 'about', 'archive', 'saved']),
        }),
      ]),
    ),
    modules: z
      .array(z.enum(['hero', 'tools', 'story', 'network', 'notes', 'credits']))
      .refine((m) => m.includes('story') && new Set(m).size === m.length),
  })
  return { localized, models: { post, template, dataset, routes }, sequence, chart }
}

export const contracts = { en: createContracts('en'), fa: createContracts('fa') }
const { models, sequence, chart } = contracts.en
const { post, template, dataset } = models
export const editorialState = z.enum(['draft', 'review', 'approved', 'live', 'archived'])
export const transitions = z.enum(['submit', 'approve', 'publish', 'archive'])
export type EditorialState = z.infer<typeof editorialState>
export type Transition = z.infer<typeof transitions>

export const kind = z.enum(['post', 'template', 'dataset', 'routes'])
export type Kind = z.infer<typeof kind>
export type Lang = Language
export type Story = EditionFields<z.infer<typeof post>>
export type Theme = EditionFields<z.infer<typeof template>>
export type Network = EditionFields<z.infer<typeof dataset>>
export type Sequence = EditionFields<z.infer<typeof sequence>>
export type Figure = Extract<Story['blocks'][number], { type: 'figure' }>
export type Chart = EditionFields<z.infer<typeof chart>>
