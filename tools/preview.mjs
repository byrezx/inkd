// Hand one private edition to the local Journal tab. CMS credentials never enter the browser.
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { connect, connectOwner } from './client.mjs'

const args = process.argv.slice(2)
const owner = args.at(-1) === '--owner'
if (owner) args.pop()
const [id, revision, ...extra] = args
if (!id || !/^[1-9]\d*$/.test(revision) || extra.length)
  throw Error('Use inkd preview <post-id> <version> [--owner]')
const site = new URL(process.env.INKD_PREVIEW_SITE || 'http://localhost:5173')
if (!['localhost', '127.0.0.1'].includes(site.hostname) || site.protocol !== 'http:' ||
    site.username || site.password || site.pathname !== '/' || site.search || site.hash)
  throw Error('Use the exact local HTTP origin of your trusted Journal development server.')
const lang = process.env.INKD_PREVIEW_LANGUAGE || process.env.INKD_LANGUAGE || 'en'
const { client, call } = owner ? await connectOwner() : await connect()
try {
  const input = { id, version: Number(revision) }
  const schema = await call('schema', { kind: 'post' })
  if (![...schema.languages.required, ...schema.languages.optional].includes(lang))
    throw Error('Choose a configured preview language.')
  const path = '/' + randomBytes(32).toString('base64url')
  let used = false
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (used || req.method !== 'GET' || req.headers.origin !== site.origin ||
        req.headers.host !== '127.0.0.1:' + server.address().port || req.url !== path) {
      res.writeHead(404).end()
      return
    }
    used = true
    res.setHeader('Access-Control-Allow-Origin', site.origin)
    res.setHeader('Content-Type', 'application/json')
    try {
      const result = await call('preview', input)
      res.end(JSON.stringify(result))
    } catch {
      console.error('Preview unavailable. Check the version, access and published dependencies.')
      process.exitCode = 1
      res.writeHead(403).end()
    } finally {
      server.close()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const timer = setTimeout(() => {
    if (!used) server.close()
  }, 300000)
  console.log(site.origin + '/' + lang + '/_/preview#' + server.address().port + path)
  console.error('Private preview. Open once within five minutes. Do not share this link.')
  await once(server, 'close')
  clearTimeout(timer)
} finally {
  await client.close()
}
