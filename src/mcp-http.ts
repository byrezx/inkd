import type { MediaBucket } from './media.ts'
import type { Languages } from '../contracts/languages.ts'
import {
  createMcpHandler,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
} from '@modelcontextprotocol/server'
import { identify } from './access.ts'
import type { AccessConfig } from '../contracts/access.ts'
import type { Database } from './database.ts'
import { Store } from './store.ts'

// Shared by MCP and image uploads. Returns the refusal when the request is not from a current key.
export async function authenticate(
  request: Request,
  db: Database,
  cfg: AccessConfig,
  headers: Record<string, string>,
) {
  // Loopback is allowed for local clients. A browser must use the exact owner origin.
  const allowed = [new URL(cfg.origin).hostname, ...localhostAllowedHostnames()]
  if (
    hostHeaderValidationResponse(request, allowed) ||
    (request.headers.has('Origin') && request.headers.get('Origin') !== cfg.origin)
  )
    return Response.json({ error: 'Forbidden' }, { status: 403, headers })

  const token = request.headers
    .get('Authorization')
    ?.match(/^Bearer (inkd_(?:owner|agent)_[A-Za-z0-9_-]{43})$/)?.[1]
  const identity = token && (await identify(db, cfg, token))
  return (
    identity ||
    Response.json(
      { error: 'Unauthorized' },
      { status: 401, headers: { ...headers, 'WWW-Authenticate': 'Bearer' } },
    )
  )
}

export async function handleMcp(
  request: Request,
  db: Database,
  cfg: AccessConfig,
  languages: Languages,
  bucket?: MediaBucket,
): Promise<Response> {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
  if (request.method !== 'POST')
    return new Response(null, { status: 405, headers: { ...headers, Allow: 'POST' } })
  const identity = await authenticate(request, db, cfg, headers)
  if (identity instanceof Response) return identity

  // Never reuse a role-specific registry across requests. SQL write guards recheck grants at commit.
  const { agent, agents } = identity
  const { createServer } = await import('./mcp-server.ts')
  const handler = createMcpHandler(() => createServer(new Store(db, agent, languages), agents, { origin: cfg.origin, bucket }), {
    legacy: 'reject',
    maxRequestBodySize: 1_000_000,
    maxSubscriptions: 0,
  })
  const response = await handler.fetch(request)
  const outgoing = new Response(response.body, response)
  for (const [name, value] of Object.entries(headers)) outgoing.headers.set(name, value)
  return outgoing
}
