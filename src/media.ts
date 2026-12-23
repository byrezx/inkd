import type { AccessConfig } from '../contracts/access.ts'
import type { Database } from './database.ts'

// The subset of R2 used by the Worker. Consumers can use it without installing ambient Worker types.
export interface MediaBucket {
  head(key: string): Promise<{ size: number; body?: never } | null>
  get(key: string): Promise<{ size: number; body: ReadableStream<Uint8Array> } | null>
  put(key: string, bytes: Uint8Array, options: { httpMetadata: { contentType: string } }): Promise<unknown>
}

// Images are stored under the SHA-256 of their bytes, so a published URL can never change its content.
const limit = 10_000_000
const types = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
} as const
type Extension = keyof typeof types
const path = /^\/media\/([a-zA-Z0-9][\w-]{0,95})\/([0-9a-f]{64})\.(png|jpg|webp|avif)$/

// Trust the bytes, never the file name or Content-Type. SVG is refused because it can carry scripts.
function detect(bytes: Uint8Array): Extension | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end))
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'png'
  if (ascii(0, 3) === '\xff\xd8\xff') return 'jpg'
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp'
  if (ascii(4, 8) === 'ftyp' && /avi[fs]/.test(ascii(8, 40))) return 'avif'
  return null
}

async function readBody(request: Request) {
  if (Number(request.headers.get('Content-Length')) > limit) return null
  const chunks: Uint8Array[] = []
  let size = 0
  const reader = request.body?.getReader()
  while (reader) {
    const { value, done } = await reader.read()
    if (done) break
    if ((size += value.length) > limit) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

export async function uploadImage(
  request: Request,
  db: Database,
  cfg: AccessConfig,
  bucket: MediaBucket | undefined,
) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
  const reply = (body: unknown, status: number) => Response.json(body, { status, headers })
  if (request.method !== 'POST')
    return new Response(null, { status: 405, headers: { ...headers, Allow: 'POST' } })
  const { authenticate } = await import('./mcp-http.ts')
  const identity = await authenticate(request, db, cfg, headers)
  if (identity instanceof Response) return identity
  if (identity.agent.role === 'reader') return reply({ error: 'Editor permission required' }, 403)
  if (!bucket) return reply({ error: 'Image storage is not configured' }, 501)
  const bytes = await readBody(request)
  if (!bytes) return reply({ error: 'Images can be up to 10 MB' }, 413)
  const extension = detect(bytes)
  if (!extension) return reply({ error: 'Use a PNG, JPEG, WebP or AVIF image' }, 415)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const name = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('') + '.' + extension
  await bucket.put(cfg.project + '/' + name, bytes, { httpMetadata: { contentType: types[extension] } })
  return reply(
    {
      url: cfg.origin + '/media/' + cfg.project + '/' + name,
      type: types[extension],
      bytes: bytes.length,
    },
    201,
  )
}

export async function serveImage(request: Request, pathname: string, bucket: MediaBucket | undefined) {
  const headers = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  if (!['GET', 'HEAD'].includes(request.method)) {
    headers.set('Allow', 'GET, HEAD')
    return new Response(null, { status: 405, headers })
  }
  const [, project, digest, extension] = pathname.match(path) ?? []
  const key = project + '/' + digest + '.' + extension
  const object =
    digest && bucket
      ? request.method === 'HEAD'
        ? await bucket.head(key)
        : await bucket.get(key)
      : null
  if (!object) return new Response(null, { status: 404, headers })
  const etag = '"' + digest + '"'
  headers.set('Cache-Control', 'public, max-age=31536000, immutable')
  headers.set('Content-Security-Policy', "default-src 'none'; sandbox")
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin')
  headers.set('ETag', etag)
  const body = object.body ?? null
  if (request.headers.get('If-None-Match') === etag) {
    await body?.cancel()
    return new Response(null, { status: 304, headers })
  }
  headers.set('Content-Type', types[extension as Extension])
  headers.set('Content-Length', String(object.size))
  return new Response(body, { headers })
}
