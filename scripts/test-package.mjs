// Exercise the npm artifact in a new project, with no checkout, credentials or live publication.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { clientOptions } from '../dist/contracts/mcp.js'

const root = mkdtempSync(join(tmpdir(), 'inkd-'))
const dir = join(root, 'news')
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/^(INKD_|PORT$|HOST$)/.test(key)),
)
const read = (path) => readFileSync(join(dir, path), 'utf8')
const run = (command, args, cwd = dir, options = {}) =>
  execFileSync(command, args, { cwd, env, encoding: 'utf8', timeout: 90000, ...options })
const npm = (args, cwd) => run(process.execPath, [process.env.npm_execpath, ...args], cwd)
const install = ['install', '--ignore-scripts', '--omit=dev', '--no-audit', '--no-fund', '--prefer-offline']
const binary = 'node_modules/inkd-cms/bin/inkd.mjs'
const cli = (...args) => run(process.execPath, [binary, ...args])
const client = new Client({ name: 'package-test', version: '1' }, clientOptions())
async function call(name, input = {}) {
  const result = await client.callTool({ name: 'inkd_' + name, arguments: input })
  if (result.isError) throw Error(result.content[0].text)
  return result.structuredContent.data
}
let server
try {
  // npm 11 returns an array. npm 12 keys each result by package name.
  const results = JSON.parse(
    npm(['pack', '--ignore-scripts', '--json', '--pack-destination', root], process.cwd()),
  )
  const [pack] = Object.values(results)
  assert.equal(pack.name, 'inkd-cms')
  assert.ok(
    !pack.files.some(({ path }) =>
      /^(src|tests|scripts)\/|^examples\/journal\/(?!starter\/)|\.(token|setup|recovery|sqlite.*)$/.test(path),
    ),
  )
  console.log(pack.filename, pack.size, 'bytes')
  run(process.execPath, [resolve('bin/inkd.mjs'), 'init', 'from-registry'], root)
  const starter = join(root, 'from-registry')
  const dependencies = JSON.parse(readFileSync(join(starter, 'package.json'), 'utf8')).dependencies
  assert.deepEqual(dependencies, { 'inkd-cms': pack.version })
  assert.match(readFileSync(join(starter, 'inkd.config.ts'), 'utf8'), /from 'inkd-cms\/config'/)
  const host = mkdtempSync(join(root, 'app-'))
  writeFileSync(join(host, 'package.json'), '{"private":true}')
  const instructions = run(process.execPath, [resolve('bin/inkd.mjs'), 'init'], host)
  assert.ok(instructions.includes('npm install --save-exact inkd-cms@' + pack.version))
  env.INKD_PACKAGE = 'file:' + join(root, pack.filename)
  writeFileSync(join(root, 'package.json'), '{"private":true}')
  npm([...install, env.INKD_PACKAGE], root)
  run(process.execPath, [binary, 'init', 'news'], root)
  npm(install)
  assert.equal(cli('--version').trim(), pack.version)
  assert.equal(run('npx', ['--no-install', 'inkd', '--version']).trim(), pack.version)
  assert.ok(read('AGENTS.md').includes('node_modules/inkd-cms/README.md'))
  for (const name of ['cf', 'vite', '@cloudflare/workers-types', 'typescript'])
    assert.ok(!existsSync(join(dir, 'node_modules', name)), 'Unexpected runtime dependency: ' + name)
  // Resolve the installed declarations in a consumer without the checkout's ambient types.
  writeFileSync(
    join(dir, 'consumer.ts'),
    `import { createReader } from 'inkd-cms'
    import { createReader as namedReader } from 'inkd-cms/client'
    import { defineConfig } from 'inkd-cms/config'
    import { createEngine } from 'inkd-cms/engine'
    import { ingest } from 'inkd-cms/ingest'
    import worker from 'inkd-cms/worker'
    import type { Story, Local } from 'inkd-cms/contracts/model'
    const reader: ReturnType<typeof namedReader> = createReader({ origin: 'https://example.org' })
    const edition = await reader.post('sample')
    const post: Story | undefined = edition?.post
    const single: Local[] = [{ en: 'Title' }, { fa: 'عنوان' }]
    // @ts-expect-error At least one language must be present.
    const empty: Local = {}
    if (edition) {
      // @ts-expect-error English-only publications omit fa.
      edition.post.title.fa.trim()
      // @ts-expect-error Persian-only publications omit en.
      edition.theme.brand.en.trim()
      // @ts-expect-error Graph labels also follow the configured languages.
      edition.network?.nodes[0].en.trim()
      edition.post.title.fa?.trim()
    }
    const [listing] = await reader.posts()
    const [stream] = await reader.streams()
    // @ts-expect-error Listings may be Persian-only.
    listing.title.en.trim()
    // @ts-expect-error Live coverage may be English-only.
    stream.title.fa.trim()
    const engine = createEngine(defineConfig({ language: 'fa' }))
    const blocks = ingest('Sample.').blocks
    const handler: typeof engine.fetch = request => worker.fetch(request, { DB: null!, INKD_ACCESS: '' })
    // @ts-expect-error The config must still enforce the supported languages.
    defineConfig({ language: 'unknown' })`,
  )
  run(process.execPath, [
    resolve('node_modules/typescript/bin/tsc'),
    '--strict', '--noEmit', '--module', 'NodeNext', '--target', 'ES2023', 'consumer.ts',
  ])
  assert.throws(() => run(process.execPath, [binary, 'doctor'],
    dir, { stdio: 'pipe' }), (error) => error.stderr.includes('FAIL database'))
  assert.ok(!existsSync(join(dir, '.data')))
  const config = read('inkd.config.ts')
  const manifest = read('package.json')
  const ignore = read('.gitignore')
  cli('init')
  assert.equal(read('package.json'), manifest)
  assert.equal(read('inkd.config.ts'), config)
  assert.equal(read('.gitignore'), ignore)
  assert.match(ignore, /^\*\.sqlite\*$/m)
  cli('add', 'reader', 'frontend')
  const module = read('frontend/inkd-reader.mjs')
  assert.equal(module, read('node_modules/inkd-cms/dist/src/client.js'))
  assert.doesNotMatch(module, /\bimport\b/)
  assert.ok(!existsSync(join(dir, 'frontend/package.json')))
  writeFileSync(join(dir, 'frontend/inkd-reader.mjs'), '// custom\n' + module)
  cli('add', 'reader', 'frontend')
  assert.ok(read('frontend/inkd-reader.mjs').startsWith('// custom'))
  const existing = join(dir, 'frontend')
  const commonJS = '{"type":"commonjs","scripts":{"dev":"node app.cjs"}}'
  writeFileSync(join(existing, 'package.json'), commonJS)
  writeFileSync(join(existing, '.gitignore'), 'keep-me\n.data/\n')
  cli('init', 'frontend')
  cli('init', 'frontend')
  assert.ok(read('frontend/.gitignore').startsWith('keep-me\n.data/\n'))
  assert.equal(read('frontend/.gitignore').split('\n').filter(line => line === '*.sqlite*').length, 1)
  assert.equal(read('frontend/package.json'), commonJS)
  assert.ok(existsSync(join(existing, 'inkd.config.mts')))
  run(process.execPath, ['../' + binary, 'add', 'cloudflare'], existing)
  assert.match(read('frontend/cloudflare.config.ts'), /inkd\.config\.mts/)
  assert.match(read('frontend/cloudflare.config.ts'), /require\('inkd-cms\/cloudflare'\)/)
  assert.match(read('frontend/vite.config.mts'), /@cloudflare\/vite-plugin/)
  assert.equal(read('frontend/package.json'), commonJS)
  run(process.execPath, ['inkd.config.mts'], existing)
  const portProbe = createServer().listen(0, '127.0.0.1')
  await once(portProbe, 'listening')
  const { port } = portProbe.address()
  await new Promise((resolve) => portProbe.close(resolve))
  writeFileSync(
    join(dir, 'inkd.config.ts'),
    config.replace("project: 'journal',", "project: 'news', data: 'storage', port: " + port + ", secondaryLanguage: 'fa',"),
  )
  // Only the post-release check should fetch Journal over the network.
  if (process.env.INKD_RELEASE_TAG) assert.equal(process.env.INKD_RELEASE_TAG, 'v' + pack.version)
  else env.INKD_SITE_SOURCE = resolve('examples/journal')
  cli('add', 'site')
  assert.match(read('site/reader.ts'), /\.\/contracts\/model/)
  assert.ok(!JSON.parse(read('site/package.json')).dependencies[pack.name])
  assert.ok(existsSync(join(dir, 'site/contracts/languages.js')))
  assert.ok(existsSync(join(dir, 'site/contracts/model.d.ts')))
  assert.ok(existsSync(join(dir, 'site/contracts/model.js')))
  assert.match(read('site/components/Preview.tsx'), /import\('\.\.\/contracts\/model'\)/)
  assert.ok(existsSync(join(dir, 'site/public/ridge.webp')))
  assert.ok(!existsSync(join(dir, 'site/node_modules')))
  cli('add', 'cloudflare')
  assert.match(read('cloudflare.config.ts'), /from 'inkd-cms\/cloudflare'/)
  assert.match(read('vite.config.ts'), /@cloudflare\/vite-plugin/)
  assert.match(read('site/site.config.ts'), /"project": "news"/)
  assert.match(read('site/site.config.ts'), new RegExp('127.0.0.1:' + port))
  server = spawn(process.execPath, [binary, 'dev'], {
    cwd: dir,
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const origin = 'http://127.0.0.1:' + port
  const timer = setTimeout(() => server.kill(), 12000)
  try {
    for await (const line of server.stdout) if (line.toString().includes('listening')) break
  } finally {
    clearTimeout(timer)
  }
  const health = await (await fetch(origin + '/health')).json()
  assert.equal(health.version, pack.version)
  assert.deepEqual(health.languages, ['en', 'fa'])
  assert.equal((await fetch(origin + '/mcp', { method: 'POST' })).status, 401)
  assert.match(cli('doctor'), /OK SQLite and migrations[\s\S]*SKIP authenticated MCP/)
  cli('key', 'writer')
  assert.ok(!existsSync(join(dir, '.data')))
  run('git', ['init', '--quiet'])
  const privatePaths = ['inkd.sqlite', 'inkd.sqlite-shm', 'inkd.sqlite-wal', 'inkd.sqlite-journal',
    'keys/writer.token', 'access.json', 'access.json.setup', 'access.json.recovery'].map(p => 'storage/' + p)
  assert.deepEqual(run('git', ['check-ignore', ...privatePaths]).trim().split('\n'), privatePaths)
  // Seed an isolated SQLite fixture. The CLI and the MCP client use normal authentication.
  const db = new DatabaseSync(join(dir, 'storage/inkd.sqlite'))
  try {
    const digest = createHash('sha256').update(read('storage/keys/writer.token').trim()).digest('hex')
    db.prepare(
      "INSERT INTO access_grants(project,name,role,fingerprint,expires,action) VALUES ('news','writer','editor',?,unixepoch()+180,'grant')",
    ).run(digest)
    for (const [kind, id] of [
      ['template', 'journal'],
      ['post', 'hello-world'],
    ])
      db.prepare(
        "INSERT INTO journal(project,kind,id,version,state,live,body,actor,action) VALUES ('news',?,?,1,'live',1,?,'fixture','publish')",
      ).run(kind, id, read('node_modules/inkd-cms/examples/journal/starter/' + id + '.json'))
  } finally {
    db.close()
  }
  const mcp = JSON.parse(read('.mcp.json')).mcpServers.inkd
  assert.deepEqual(mcp.args.slice(-2), ['--key', 'writer'])
  env.INKD_TOKEN_FILE = 'storage/keys/writer.token'
  assert.match(cli('check'), /Connected with MCP/)
  const diagnosis = cli('doctor')
  assert.match(diagnosis, /OK authenticated MCP/)
  assert.doesNotMatch(diagnosis, /inkd_(agent|owner|recover|setup)_/)
  await client.connect(
    new StdioClientTransport({ ...mcp, cwd: dir, env: { PATH: env.PATH, HOME: env.HOME, ...mcp.env } }),
  )
  const guide = await client.readResource({ uri: 'inkd://workspace/AGENTS.md' })
  assert.match(guide.contents[0].text, /Project news/)
  assert.match((await client.getPrompt({ name: 'inkd_workflow' })).messages[0].content.text, /inkd_ingest/)
  for (const kind of ['post', 'template']) {
    const schema = await call('schema', { kind })
    assert.equal(schema.project, 'news')
    assert.equal(schema.role, 'editor')
    assert.deepEqual(schema.languages, { required: ['en'], optional: ['fa'] })
    assert.ok(schema.schema.properties)
  }
  assert.deepEqual((await call('inbox')).assignments, [])
  const [template] = await call('find', { kind: 'template' })
  assert.equal(template.id, 'journal')
  const current = await call('read', { kind: 'template', id: template.id })
  assert.equal(current.version, current.live)
  const design = JSON.parse(read('node_modules/inkd-cms/examples/observatory.json'))
  const proposal = await call('style', { ...design, preview: true })
  assert.equal(proposal.body.hero, 'split')
  assert.equal((await call('find', { kind: 'template' })).length, 1)
  assert.equal((await call('style', design)).live, null)
  const key = { kind: 'post', id: 'field-notes' }
  const input = {
    id: key.id,
    content: '<h1>Field notes</h1><p>First paragraph of the new story.</p><ul><li>Check the source</li></ul>',
    source: 'https://example.org/report',
  }
  const converted = await call('ingest', { ...input, preview: true })
  assert.equal(converted.body.blocks[0].type, 'list')
  assert.equal((await call('find', { kind: 'post', q: key.id })).length, 0)
  assert.equal((await call('ingest', input)).version, 1)
  const row = await call('read', key)
  assert.deepEqual(row.body, converted.body)
  assert.equal(row.live, null)
  const edit = {
    ...key,
    base: 1,
    changes: [{ op: 'replace', path: ['deck', 'en'], value: 'A new introduction.' }],
  }
  assert.equal((await call('patch', edit)).version, 2)
  const report = await call('validate', { ...key, version: 2, assets: [] })
  assert.equal(report.valid, false)
  assert.ok(report.issues.some((issue) => issue.path[0] === 'cover'))
  const comparison = await call('diff', { ...key, from: 1, to: 2 })
  assert.deepEqual(comparison.changes[0].path, ['deck', 'en'])
  assert.match(cli('diff', key.kind, key.id), /\+ "A new introduction\."/)
  await assert.rejects(call('patch', edit), /Version conflict/)
  assert.equal((await call('read', key)).body.deck.en, 'A new introduction.')
  assert.equal((await call('transition', { ...key, base: 2, action: 'submit' })).state, 'review')
  const check = `
    import assert from 'node:assert/strict'
    import { createReader } from 'inkd-cms'
    import { createReader as standalone } from './frontend/inkd-reader.mjs'
    import { ingest } from 'inkd-cms/ingest'
    import { createEngine } from 'inkd-cms/engine'
    const reader = createReader({origin:'${origin}', project:'news'})
    assert.equal(await reader.post('field-notes'),null)
    assert.equal((await reader.posts()).length,1)
    assert.deepEqual(await standalone({origin:'${origin}', project:'news'}).posts(),await reader.posts())
    const edition = await reader.post('hello-world')
    assert.equal(edition.theme.brand.fa,edition.theme.brand.en)
    assert.equal(ingest('name,count\\nx,1').report.format,'csv')
    const engine = createEngine({ data: 'storage' })
    try { assert.equal((await engine.fetch(new Request('${origin}/health'))).status,200) }
    finally { engine.close() }
  `
  run(process.execPath, ['--input-type=module', '-e', check])
  if (process.env.INKD_RELEASE_TAG && process.env.INKD_RELEASE_DIR) {
    const dir = process.env.INKD_RELEASE_DIR
    const digest = createHash('sha256').update(readFileSync(join(root, pack.filename))).digest('hex')
    copyFileSync(join(root, pack.filename), join(dir, 'inkd.tgz'))
    writeFileSync(join(dir, 'inkd.tgz.sha256'), digest + '  inkd.tgz\n')
  }
  console.log(
    'Passed clean install, TypeScript imports, scaffolding, SQLite, HTTP, stdio, design, ingest, review and public reader.',
  )
} finally {
  await client.close()
  if (server && server.exitCode === null && server.signalCode === null) {
    const exit = once(server, 'exit')
    server.kill()
    await exit
  }
  rmSync(root, { recursive: true, force: true })
}
