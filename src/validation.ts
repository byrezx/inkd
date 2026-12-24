import { z } from 'zod'
import { id, kind } from '../contracts/model.ts'
import { Problem, type Store } from './store.ts'
import type { MediaBucket } from './media.ts'
import type { Path } from './fields.ts'

export const validation = z.strictObject({
  kind, id, version: z.number().int().positive().optional(),
  assets: z.array(z.string().startsWith('/').max(512)).max(2000).optional()
    .describe('Optional list of image paths deployed on the website, such as /cover.webp'),
})
type Media = { origin: string; bucket?: MediaBucket }

export async function validate(store: Store, input: z.infer<typeof validation>, media?: Media) {
  const { kind, id, assets } = input
  const revision = await store.get(kind, id, input.version)
  if (!revision) throw new Problem('Revision not found')
  const issues: { severity: 'error' | 'warning'; path: Path; message: string }[] = []
  let errors = 0, warnings = 0
  function report(path: Path, message: string, warning = false) {
    if (warning) warnings++
    else errors++
    if (issues.length < 100) issues.push({ path, message, severity: warning ? 'warning' : 'error' })
  }
  const body = JSON.parse(revision.body)
  const parsed = store.models[kind].safeParse(body)
  const { language, secondary } = store.languages
  const images = new Map<string, Path>()
  function inspect(value: unknown, path: Path) {
    if (!value || typeof value !== 'object') return
    const fields = value as Record<string, unknown>
    if (secondary && typeof fields[language] === 'string' && !fields[secondary])
      report([...path, secondary], 'Missing translation. Readers will see the primary language.', true)
    for (const [key, child] of Object.entries(value)) {
      const next = [...path, Array.isArray(value) ? Number(key) : key]
      if (typeof child === 'string' && ['cover','portrait','src','mark','mobile','background','mobileBackground'].includes(key))
        images.set(child, next)
      inspect(child, next)
    }
  }

  if (!parsed.success) {
    for (const issue of parsed.error.issues) report(issue.path as Path, issue.message)
  } else {
    inspect(body, [])
    if ((kind === 'post' || kind === 'routes') && body.template &&
        !(await store.publicRecord('template', body.template)))
      report(['template'], 'Publish the referenced template first.')
    if (kind === 'post') {
      const post = store.models.post.parse(body)
      const network = post.network && await store.publicRecord('dataset', post.network)
      if (post.network && !network) report(['network'], 'Publish the referenced dataset first.')
      const nodes = new Set(network ? store.models.dataset.parse(JSON.parse(network.body)).nodes.map(n => n.id) : [])
      for (const [i, block] of post.blocks.entries()) {
        if (block.type === 'text')
          for (const name of block.focus ?? [])
            if (!nodes.has(name)) report(['blocks', i, 'focus'], 'Unknown network node: ' + name)
        if (block.type === 'figure' && block.src && !block.description)
          report(['blocks', i, 'description'], 'Add an image description.', true)
      }
      const routes = await store.publicRecord('routes', 'site')
      if (routes) {
        const site = store.models.routes.parse(JSON.parse(routes.body))
        if (id === site.archive || id === site.about) report([], 'The site already uses this path.')
      }
    }
    if (kind === 'routes') {
      for (const field of ['about', 'archive'] as const) {
        const post = await store.get('post', store.models.routes.parse(body)[field])
        if (post && post.state !== 'archived') report([field], 'A post already uses this path.')
      }
    }
    const files = assets && new Set(assets)
    let checks = 0
    for (const [src, path] of images) {
      if (src.startsWith('/')) {
        if (!files) report(path, 'Verify the bundled image or supply assets.', true)
        else if (!files.has(src)) report(path, 'Image missing from the website.')
        continue
      }
      // Never fetch URLs supplied by article authors. Only look up our own content-addressed keys.
      const url = new URL(src)
      const key = url.pathname.slice('/media/'.length)
      if (media && url.origin === media.origin &&
          url.pathname.startsWith('/media/' + store.agent.project + '/') &&
          /^[\w-]+\/[a-f0-9]{64}\.(png|jpg|webp|avif)$/.test(key)) {
        if (++checks > 24) report(path, 'Media check limit reached. Verify this image.', true)
        else if (!(await media.bucket?.head(key))) report(path, 'Uploaded image is missing.')
      } else report(path, 'Verify this external image manually.', true)
    }
  }
  return {
    kind, id, version: revision.version, state: revision.state, valid: !errors, errors, warnings,
    issues, omitted: warnings + errors - issues.length,
  }
}
