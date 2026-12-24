import { publicationLanguages, type Languages, type LanguageConfig } from '../contracts/languages.ts'
import { publicJson, type PublicRoutes } from '../contracts/model.ts'
import { cmsVersion, protocolRevision } from '../contracts/mcp.ts'
import type { Database } from './database.ts'
import { configSchema } from '../contracts/access.ts'
import type { MediaBucket } from './media.ts'
import { Store } from './store.ts'

type Env = LanguageConfig & { DB: Database; INKD_ACCESS: string; MEDIA?: MediaBucket }
const responder =
  (languages: Languages) =>
  (data: unknown, status = 200) =>
    publicJson(
      data,
      {
        status,
        headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
      },
      languages,
    )
function publicStore(db: Database, project: string, languages: Languages) {
  return new Store(db, { project, role: 'reader', name: 'site', fingerprint: '' }, languages)
}

async function publicRoutes(store: Store): Promise<PublicRoutes> {
  const row = await store
    .query(
      `SELECT 
    (SELECT body FROM published WHERE project=? AND kind='routes' AND id='site') AS body,
    EXISTS(SELECT 1 FROM published WHERE project=? AND kind='post' AND id='stories') AS occupied`,
      store.agent.project,
    )
    .first<{ body: string | null; occupied: number }>()
  const routes = store.models.routes.parse(row?.body ? JSON.parse(row.body) : {})
  // Preserve a pre-upgrade article or page at /stories.
  if (row?.occupied && routes.archive === 'stories') routes.archive = 'reports'
  const aliases: Record<string, string> = {}
  if (routes.archive !== 'reports') aliases.reports = routes.archive
  if (!row?.occupied && routes.archive !== 'stories') aliases.stories = routes.archive
  if (routes.about !== 'about') aliases.about = routes.about
  return { ...routes, aliases }
}

async function listPosts(store: Store, url: URL) {
  const json = responder(store.languages)
  const offset = Number(url.searchParams.get('offset') ?? 0)
  if (!Number.isSafeInteger(offset) || offset < 0) return json({ error: 'Invalid offset' }, 400)
  // Restrict search to visible text on the published revision. Keep URLs, metadata and drafts out.
  const query = url.searchParams.get('search')?.trim()
  if (query && query.length > 120) return json({ error: 'Search is too long' }, 400)
  const words =
    query
      ?.replaceAll('ي', 'ی')
      .replaceAll('ك', 'ک')
      .replaceAll('‌', '')
      .split(/\s+/u)
      .filter(Boolean) ?? []
  if (words.length > 12) return json({ error: 'Use up to 12 search terms' }, 400)
  const languages = store.languages.languages
  const matches = words.map(
    () => `EXISTS (SELECT 1 FROM json_tree(published.body) AS field
    WHERE field.key IN (${languages.map(() => '?').join(',')})
    AND field.type='text' AND instr(lower(replace(replace(replace(field.value,'ي','ی'),'ك','ک'),'‌','')),lower(?))>0)`,
  )
  const filter = words.length
    ? matches.join(' AND ')
    : "coalesce(body->>'$.page',0)=" + (url.searchParams.get('pages') === '1' ? '1' : '0')
  const list = await store
    .query(
      `SELECT id,at AS updated, body->>'$.date' AS date,
       body->>'$.author' AS author,body->>'$.page' AS page,
       body->>'$.title' AS title,body->>'$.category' AS category,
       body->>'$.cover' AS cover,body->>'$.minutes' AS minutes,
       body->>'$.deck' AS deck,body->>'$.summary' AS summary
     FROM published WHERE project=? AND kind='post' AND ${filter}
     ORDER BY date DESC,id LIMIT 100 OFFSET ?`,
      ...words.flatMap((word) => [...languages, word]),
      offset,
    )
    .all<{
      author: string
      page: number | null
      title: string
      category: string
      deck: string
      summary: string | null
    }>()
  return json(
    list.results.map((row) => ({
      ...row,
      author: JSON.parse(row.author),
      page: row.page === 1 || undefined,
      title: JSON.parse(row.title),
      category: JSON.parse(row.category),
      deck: JSON.parse(row.deck),
      summary: row.summary ? JSON.parse(row.summary) : undefined,
    })),
  )
}

type EditionRow = {
  id: string
  version: number
  at: string
  body: string
  themeId: string | null
  themeVersion: number | null
  themeBody: string | null
  network: string | null
}

async function readPost(store: Store, slug: string, index: boolean) {
  const json = responder(store.languages)
  // Resolve all live pointers in one snapshot, even while another agent publishes a revision.
  const entry = await store
    .query(
      `SELECT p.id,p.version,p.at,p.body,
       t.id AS themeId,t.version AS themeVersion,t.body AS themeBody,d.body AS network
     FROM (SELECT * FROM published WHERE project=?) p
     LEFT JOIN published s ON s.project=p.project AND s.kind='routes' AND s.id='site'
     LEFT JOIN published t ON t.project=p.project AND t.kind='template' AND t.id=coalesce(
       CASE WHEN ?=1 OR s.body->>'$.useForAllPosts'=1 THEN s.body->>'$.template' END,p.body->>'$.template')
     LEFT JOIN published d ON d.project=p.project AND d.kind='dataset' AND d.id=p.body->>'$.network' AND ?=0
     WHERE p.kind='post' AND p.id=?`,
      Number(index),
      Number(index),
      slug,
    )
    .first<EditionRow>()
  if (!entry) return json({ error: 'Not found' }, 404)
  const post = JSON.parse(entry.body)
  if (
    !entry.themeBody ||
    !entry.themeId ||
    !entry.themeVersion ||
    (!index && post.network && !entry.network)
  )
    return json({ error: 'Incomplete edition' }, 503)
  const theme = JSON.parse(entry.themeBody)
  return json({
    slug,
    theme,
    post: index ? { ...post, blocks: [], notes: [], englishBrief: undefined } : post,
    updated: entry.at,
    network: entry.network ? JSON.parse(entry.network) : null,
  })
}

export default {
  async fetch(request: Request, env: Env) {
    const languages = publicationLanguages(env)
    const json = responder(languages)
    const url = new URL(request.url)
    if (url.pathname === '/health')
      return json({
        service: 'inkd',
        version: cmsVersion,
        mcpProtocol: protocolRevision,
        languages: languages.languages,
        ok: true,
      })

    const route = url.pathname.match(
      /^\/v1\/([\w-]+)\/(identity|posts|streams|routes)(?:\/([\w-]+)(?:\/(events))?)?$/,
    )
    if (route) {
      const [, project, resource, slug, events] = route
      const store = publicStore(env.DB, project, languages)
      if (resource === 'streams') {
        const { liveAPI } = await import('./live.ts')
        return liveAPI(request, store, slug, Boolean(events))
      }
      if (events || (!slug && resource === 'identity')) return json({ error: 'Not found' }, 404)
      if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } })
      if (resource === 'routes')
        return slug ? json({ error: 'Not found' }, 404) : json(await publicRoutes(store))
      if (resource === 'posts')
        return slug
          ? readPost(store, slug, url.searchParams.get('view') === 'index')
          : listPosts(store, url)
      const current = await store.publicRecord('template', slug)
      const { brand, mark, design, accent, paper, ink } = current
        ? JSON.parse(current.body)
        : { brand: { en: 'inkd' } }
      return json({ brand, mark, design, accent, paper, ink })
    }
    if (url.pathname.startsWith('/media/')) {
      const { serveImage } = await import('./media.ts')
      return serveImage(request, url.pathname, env.MEDIA)
    }
    if (!['/mcp', '/media', '/admin'].includes(url.pathname) && !url.pathname.startsWith('/admin/'))
      return json({ error: 'Not found' }, 404)
    const cfg = configSchema.parse(JSON.parse(env.INKD_ACCESS))
    if (url.pathname === '/media') {
      const { uploadImage } = await import('./media.ts')
      return uploadImage(request, env.DB, cfg, env.MEDIA)
    }
    if (url.pathname === '/mcp') {
      const { handleMcp } = await import('./mcp-http.ts')
      return handleMcp(request, env.DB, cfg, languages, env.MEDIA)
    }
    const { login } = await import('./login.ts')
    return login(request, env.DB, cfg)
  },
}
