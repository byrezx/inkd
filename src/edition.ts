import type { Languages } from '../contracts/languages.ts'
import { publicJson, type PublicRoutes } from '../contracts/model.ts'
import type { Store } from './store.ts'

export const responder =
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

export async function publicRoutes(store: Store): Promise<PublicRoutes> {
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

// Only the authenticated MCP handler can supply a private revision.
export async function readPost(store: Store, slug: string, index: boolean, revision?: number) {
  const json = responder(store.languages)
  // Resolve all live pointers in one snapshot, even while another agent publishes a revision.
  const entry = await store
    .query(
      `SELECT p.id,p.version,p.at,p.body,
       t.id AS themeId,t.version AS themeVersion,t.body AS themeBody,d.body AS network
     FROM (SELECT * FROM ${revision ? 'journal' : 'published'} WHERE project=?) p
     LEFT JOIN published s ON s.project=p.project AND s.kind='routes' AND s.id='site'
     LEFT JOIN published t ON t.project=p.project AND t.kind='template' AND t.id=coalesce(
       CASE WHEN ?=1 OR s.body->>'$.useForAllPosts'=1 THEN s.body->>'$.template' END,p.body->>'$.template')
     LEFT JOIN published d ON d.project=p.project AND d.kind='dataset' AND d.id=p.body->>'$.network' AND ?=0
     WHERE p.kind='post' AND p.id=?${revision ? ' AND p.version=?' : ''}`,
      Number(index),
      Number(index),
      slug,
      ...(revision ? [revision] : []),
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
  const routes = revision ? await publicRoutes(store) : undefined
  return json({
    slug,
    ...(routes ? { version: entry.version, routes: { ...routes, aliases: undefined } } : {}),
    theme,
    post: index ? { ...post, blocks: [], notes: [], englishBrief: undefined } : post,
    updated: entry.at,
    network: entry.network ? JSON.parse(entry.network) : null,
  })
}
