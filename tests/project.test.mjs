import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { Script } from 'node:vm'
import { createReader } from 'inkd-cms'
import { settings } from 'inkd-cms/config'
import { cmsVersion } from '../dist/contracts/mcp.js'
import { loadSite } from '../tools/site.mjs'
import { publicationLanguages } from 'inkd-cms/contracts/languages'
import { publicJson } from 'inkd-cms/contracts/model'
import { textIn } from '../examples/journal/reader.ts'

test('public translations include only enabled languages and Journal can fall back in either direction', async () => {
  const fields = { title: { en: 'Title', fa: 'عنوان' }, blocks: [{ copy: { en: 'Hello' } }] }
  const read = (primary, secondary) => publicJson(fields, {}, publicationLanguages({
    INKD_LANGUAGE: primary, INKD_SECONDARY_LANGUAGE: secondary,
  })).json()
  const en = await read('en')
  const fa = await read('fa')
  assert.deepEqual(en.title, { en: 'Title' })
  assert.deepEqual(fa.title, { fa: 'عنوان' })
  assert.equal(textIn(en.title, 'fa'), 'Title')
  assert.equal(textIn(fa.title, 'en'), 'عنوان')
  const both = await read('en', 'fa')
  assert.deepEqual(both.title, fields.title)
  assert.equal(textIn(both.title, 'fa'), 'عنوان')
  assert.deepEqual(both.blocks[0].copy, { en: 'Hello', fa: 'Hello' })
  assert.equal(textIn({ en: '', fa: 'متن' }, 'en'), '')
})

test('Inkd, MCP and Journal agree on the version used for release tags', () => {
  const read = (file) => JSON.parse(readFileSync(new URL('../' + file, import.meta.url), 'utf8'))
  const manifest = read('.release-please-manifest.json')
  const initial = read('release-please-config.json').packages['.']['initial-version']
  assert.equal(cmsVersion, manifest['.'] ?? initial)
  for (const prefix of ['', 'examples/journal/']) {
    assert.equal(read(prefix + 'package.json').version, cmsVersion)
    const lock = read(prefix + 'package-lock.json')
    assert.equal(lock.version, cmsVersion)
    assert.equal(lock.packages[''].version, cmsVersion)
  }
})

test('public reads, admin setup and MCP load only their own modules', async (t) => {
  const loaded = new Set()
  const hooks = registerHooks({
    resolve(name, context, next) {
      loaded.add(name)
      return next(name, context)
    },
  })
  t.after(() => hooks.deregister())
  const { createEngine } = await import('inkd-cms/engine')
  const data = mkdtempSync(join(tmpdir(), 'inkd-admin-'))
  const origin = 'http://localhost:8791'
  const setupHash = createHash('sha256').update('test-code').digest('hex')
  const access = JSON.stringify({
    origin,
    project: 'desk',
    setupHash,
    recoveryHash: 'b'.repeat(64),
    setupExpires: Math.floor(Date.now() / 1000) + 300,
  })
  const engine = createEngine({ data, access, language: 'fa', secondaryLanguage: 'en' })
  t.after(() => {
    engine.close()
    rmSync(data, { recursive: true, force: true })
  })
  const request = (path, init) => engine.fetch(new Request(origin + path, init))
  assert.deepEqual(await (await request('/v1/desk/posts')).json(), [])
  assert.equal(loaded.has('./login.js'), false)
  assert.equal(loaded.has('@modelcontextprotocol/server'), false)
  assert.deepEqual((await (await request('/health')).json()).languages, ['fa', 'en'])
  const page = await request('/admin?lang=fa')
  assert.match(page.headers.get('cache-control'), /no-store/)
  const html = await page.text()
  const [, nonce, source] = html.match(/<script nonce="([^"]+)">([\s\S]+)<\/script>/)
  assert.ok(page.headers.get('content-security-policy').includes("script-src 'nonce-" + nonce + "'"))
  assert.match(html, /<html lang="en" dir="ltr">/)
  assert.doesNotMatch(html, /id="language"|\p{Script=Arabic}/u)
  assert.ok(!html.includes(setupHash))
  new Script(source)
  assert.equal(loaded.has('@simplewebauthn/server'), false)
  const setup = {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ purpose: 'setup', code: 'test-code' }),
  }
  const options = await (await request('/admin/start', setup)).json()
  assert.equal(options.rp.id, 'localhost')
  assert.equal(loaded.has('@simplewebauthn/server'), true)
  assert.equal(loaded.has('@modelcontextprotocol/server'), false)
  const anonymous = await request('/mcp', { method: 'POST', headers: { Host: new URL(origin).host } })
  assert.equal(anonymous.status, 401)
  assert.equal(loaded.has('@modelcontextprotocol/server'), true)
  assert.equal(loaded.has('parse5') || loaded.has('marked'), false)
})

test('local configuration stays local, rejects invalid origins and duplicate languages', () => {
  const config = {
    project: 'desk',
    language: 'fa',
    secondaryLanguage: 'en',
    port: 8765,
    cloudflare: {
      origin: 'https://desk.example.org',
      database: { id: '11111111-1111-4111-8111-111111111111' },
    },
  }
  assert.equal(settings(config).PORT, '8765')
  assert.equal(settings(config).INKD_ENDPOINT, undefined)
  assert.equal(settings(config, 'cloudflare').INKD_ENDPOINT, 'https://desk.example.org/mcp')
  assert.throws(() => settings({ ...config, language: 'en' }), /different language/)
  assert.throws(
    () =>
      settings({ ...config, cloudflare: { ...config.cloudflare, origin: 'https://desk.example.org/path' } }),
    /exact HTTPS origin/,
  )
  assert.throws(() => settings({}, 'cloudflare'), /cloudflare section/)
})

test('reader forwards Next.js options, distinguishes missing editions and rejects invalid identifiers', async (t) => {
  const options = { next: { revalidate: 60 } }
  const reader = createReader({ origin: 'https://example.org', project: 'news', init: options })
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.deepEqual(init, options)
    if (url.pathname.endsWith('/missing')) return new Response(null, { status: 404 })
    if (url.pathname.endsWith('/offline')) return new Response(null, { status: 503 })
    return Response.json([])
  })
  await reader.posts({ search: 'A & B', pages: true, offset: 100 })
  assert.equal(
    fetch.mock.calls[0].arguments[0].href,
    'https://example.org/v1/news/posts?search=A+%26+B&pages=1&offset=100',
  )
  assert.equal(await reader.post('missing'), null)
  await assert.rejects(reader.post('offline'), /503/)
  assert.throws(() => reader.post('..'), /Invalid/)
  assert.throws(() => reader.stream(''), /Invalid/)
  assert.throws(() => createReader({ origin: 'https://example.org', project: '../news' }), /Invalid/)
})

test('optional site retrieves only versioned files, verifies everything before writing', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'inkd-site-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const source = process.env.INKD_SITE_SOURCE
  delete process.env.INKD_SITE_SOURCE
  if (source !== undefined)
    t.after(() => {
      process.env.INKD_SITE_SOURCE = source
    })
  mkdirSync(join(root, 'dist'))
  const dest = join(root, 'output')
  const hash = createHash('sha256').update('test').digest('hex')
  writeFileSync(
    join(root, 'dist/journal.json'),
    JSON.stringify({ 'app/home.tsx': hash, 'package.json': hash }),
  )
  let invalid = true
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.match(url, /^https:\/\/raw\.githubusercontent\.com\/byrezx\/inkd\/v1\.0\.1\/examples\/journal\//)
    return new Response(invalid && url.endsWith('tsx') ? 'different' : 'test')
  })
  await assert.rejects(loadSite(root, '1.0.1', dest), /does not match/)
  assert.equal(existsSync(dest), false)
  invalid = false
  await loadSite(root, '1.0.1', dest)
  assert.equal(readFileSync(join(dest, 'app/home.tsx'), 'utf8'), 'test')
})
