import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const created = []
// Never replace a file that is already there.
function write(file, content) {
  if (existsSync(file)) return console.log('Kept existing', file)
  writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content, null, 2) + '\n')
  created.push(file)
}
// Also protect databases and SQLite sidecars when INKD_DATA points outside .data.
const privateFiles = [
  '.data/',
  '*.sqlite*',
  '*.token',
  '*.setup',
  '*.setup.new',
  '*.recovery',
  '*access.json',
  'worker.json',
  '*.inkd.jsonl',
]
const ignore = `node_modules/
.next/
.vinext/
.cloudflare/
.vite/
dist/
.env*
.dev.vars*
${privateFiles.join('\n')}
.DS_Store
`
// Pin new projects to the exact version of this CLI, even when started via "latest".
const release = process.env.INKD_PACKAGE || manifest.version
const findConfig = (dir) =>
  ['ts', 'mts', 'mjs', 'js'].map((ext) => join(dir, 'inkd.config.' + ext)).find(existsSync)

const [command, target, ...extra] = process.argv.slice(2)
const remote = extra.at(-1) === '--remote'
if (remote) extra.pop()
if (command === 'init' && !extra.length) {
  const dir = resolve(target ?? '.')
  mkdirSync(dir, { recursive: true })
  const existing = existsSync(join(dir, 'package.json'))
  const name = basename(dir)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  write(join(dir, 'package.json'), {
    name: name || 'my-publication',
    version: '0.1.0',
    private: true,
    type: 'module',
    scripts: { dev: 'inkd dev', start: 'inkd start', deploy: 'inkd deploy' },
    dependencies: { [manifest.name]: release },
    engines: manifest.engines,
  })
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  // Keep the host app's module mode. Node treats .mts as ESM even in a CommonJS project.
  const config = findConfig(dir) ?? join(dir, pkg.type === 'module' ? 'inkd.config.ts' : 'inkd.config.mts')
  write(
    config,
    `import { defineConfig } from '${manifest.name}/config'

export default defineConfig({
  project: 'journal',
  language: 'en',
})
`,
  )
  const gitignore = join(dir, '.gitignore')
  if (existsSync(gitignore)) {
    const rules = readFileSync(gitignore, 'utf8').split(/\r?\n/)
    const missing = privateFiles.filter((rule) => !rules.includes(rule))
    if (missing.length) {
      appendFileSync(gitignore, '\n# Inkd private data\n' + missing.join('\n') + '\n')
      console.log('Added private data exclusions to', gitignore)
    }
  } else write(gitignore, ignore)
  write(
    join(dir, 'AGENTS.md'),
    readFileSync(join(root, 'AGENTS.md'), 'utf8')
      .replaceAll('npm run image -- ', 'npx inkd image ')
      .replaceAll('npm run ingest -- ', 'npx inkd ingest ')
      .replace('[operator guide](README.md)', `[operator guide](node_modules/${manifest.name}/README.md)`),
  )
  write(join(dir, '.mcp.json'), {
    mcpServers: {
      inkd: {
        command: 'npx',
        args: ['--no-install', 'inkd', 'mcp', '--key', 'writer'],
      },
    },
  })
  if (created.length) console.log('Created', created.length, 'files in', dir)
  const install =
    existing && !pkg.dependencies?.[manifest.name] && !pkg.devDependencies?.[manifest.name]
      ? 'npm install --save-exact ' + (process.env.INKD_PACKAGE || manifest.name + '@' + manifest.version)
      : 'npm install'
  console.log(
    '\nNext steps\n' + (target ? '  cd ' + target + '\n' : '') + '  ' + install + '\n  npx inkd dev',
  )
} else if (command === 'add' && target === 'reader' && extra.length < 2) {
  const dir = resolve(extra[0] ?? '.')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'inkd-reader.mjs')
  write(file, readFileSync(join(root, 'dist/src/client.js'), 'utf8'))
  if (created.length) console.log('Created', file)
} else if (command === 'add' && target === 'site' && extra.length < 2) {
  const dir = resolve(extra[0] ?? 'site')
  if (existsSync(dir) && readdirSync(dir).length)
    throw Error(dir + ' already has files. Choose another folder.')
  const { loadSite } = await import('./site.mjs')
  await loadSite(root, manifest.version, dir)
  // Copy only public reader defaults. The website never needs the CMS configuration or credentials.
  const defaults = {
    project: process.env.INKD_PROJECT || 'journal',
    language: process.env.INKD_LANGUAGE || 'en',
    secondaryLanguage: process.env.INKD_SECONDARY_LANGUAGE || '',
    origin: remote
      ? new URL(process.env.INKD_ADMIN_ORIGIN).origin
      : 'http://127.0.0.1:' + (process.env.INKD_ENGINE_PORT || process.env.PORT || 8791),
  }
  writeFileSync(
    join(dir, 'site.config.ts'),
    'export const defaults = ' + JSON.stringify(defaults, null, 2) + '\n',
  )
  // Journal uses the publication types and language settings, never the server.
  mkdirSync(join(dir, 'contracts'))
  for (const name of ['languages.js', 'languages.d.ts', 'model.js', 'model.d.ts', 'live.d.ts'])
    write(join(dir, 'contracts', name), readFileSync(join(root, 'dist/contracts', name), 'utf8'))
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(ts|tsx|json)$/.test(entry.name)) continue
    const file = join(entry.parentPath, entry.name)
    const text = readFileSync(file, 'utf8')
    const next = text
      .replace(/,\s*"\.\.\/\.\.\/contracts\/\*\*\/\*\.ts"/, '')
      .replace(/((?:\.\.\/)*)\.\.\/\.\.\/contracts\//g, (_, up) => (up || './') + 'contracts/')
    if (next !== text) writeFileSync(file, next)
  }
  const file = join(dir, 'package.json')
  const site = JSON.parse(readFileSync(file, 'utf8'))
  writeFileSync(file, JSON.stringify({ ...site, name: basename(dir), version: '0.1.0' }, null, 2) + '\n')
  writeFileSync(join(dir, '.gitignore'), ignore + 'next-env.d.ts\n')
  writeFileSync(
    join(dir, 'README.md'),
    '# Website\n\nThis folder is yours to edit. It reads published content from your Inkd CMS.\n\n```sh\nnpm install\nnpm run dev\n```\n\nSet `INKD_ORIGIN` to the CMS address, `INKD_PUBLIC_URL` to this site’s address, and match `INKD_PROJECT` and `INKD_LANGUAGE` with the CMS before `npm run deploy`.\n',
  )
  console.log('Created the website in', dir)
  console.log('\nNext steps\n  cd ' + (extra[0] ?? 'site') + '\n  npm install\n  npm run dev')
} else if (command === 'add' && target === 'cloudflare' && !extra.length) {
  const config = findConfig('.') ?? 'inkd.config.ts'
  const esm = existsSync('package.json') && JSON.parse(readFileSync('package.json', 'utf8')).type === 'module'
  // cf loads this exact .ts filename in the host's module mode. Vite's plugin needs ESM.
  write(
    'cloudflare.config.ts',
    esm ? `import { cloudflare } from '${manifest.name}/cloudflare'
import config from './${config}'

export default cloudflare(config)
` : `const { cloudflare } = require('${manifest.name}/cloudflare')
const config = require('./${config}')

module.exports = cloudflare(config.default ?? config)
`,
  )
  const vite = ['ts', 'mts', 'cts', 'js', 'mjs', 'cjs'].map(ext => 'vite.config.' + ext).find(existsSync)
  write(
    vite ?? (esm ? 'vite.config.ts' : 'vite.config.mts'),
    `import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [cloudflare()] })
`,
  )
  const versions = ['cf', 'vite', '@cloudflare/vite-plugin'].map((n) => n + '@' + manifest.devDependencies[n])
  console.log(
    '\nNext steps\n  npm install -D ' +
      versions.join(' ') +
      '\n  npx cf auth login\n  npx cf d1 create --name inkd',
  )
  console.log(`\nThen add this to ${config}

  cloudflare: {
    origin: 'https://inkd-engine.YOUR-SUBDOMAIN.workers.dev',
    database: { id: 'D1_UUID' },
    // images: 'inkd-media',
  },

and run
  npx inkd keys
  npx inkd migrate
  npx inkd deploy`)
} else throw Error('Use inkd init [folder], inkd add reader [folder], inkd add site [folder] or inkd add cloudflare')
