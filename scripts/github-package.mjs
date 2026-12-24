// Run in a clean directory containing the checked, unpacked GitHub release.
// GitHub requires @owner/name. Only the registry copy uses the scope.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'

const name = '@byrezx/inkd'
const registry = 'https://npm.pkg.github.com'
const manifest = JSON.parse(readFileSync('package/package.json', 'utf8'))
assert.equal(manifest.name, 'inkd')
assert.equal(manifest.repository.url, 'git+https://github.com/byrezx/inkd.git')
assert.equal('v' + manifest.version, process.argv[2])
assert.equal(manifest.bin.inkd, 'bin/inkd.mjs')
manifest.name = name
manifest.publishConfig = { registry }
writeFileSync('package/package.json', JSON.stringify(manifest, null, 2) + '\n')

// Fail before publishing if the release templates change. Do not rewrite CLI
// commands, the inkd/1 export format, local filenames or the MCP server name.
function update(path, changes) {
  let text = readFileSync('package/' + path, 'utf8')
  for (const [from, to] of changes) {
    assert.ok(text.includes(from), path + ' is missing ' + from)
    text = text.replaceAll(from, to)
  }
  writeFileSync('package/' + path, text)
}
update('tools/init.mjs', [
  ['{ inkd: release }', '{ [manifest.name]: release }'],
  ['pkg.dependencies?.inkd', 'pkg.dependencies?.[manifest.name]'],
  ['pkg.devDependencies?.inkd', 'pkg.devDependencies?.[manifest.name]'],
  ["'inkd@'", "manifest.name + '@'"],
  ["'inkd/config'", "'" + name + "/config'"],
  ["'inkd/cloudflare'", "'" + name + "/cloudflare'"],
  ['node_modules/inkd/', 'node_modules/' + name + '/'],
])
for (const ext of ['js', 'd.ts']) {
  update('dist/src/cloudflare.' + ext, [['inkd/worker', name + '/worker']])
}

const readme = readFileSync('package/README.md', 'utf8')
const guide = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
const instructions = guide.match(/<!-- github-packages-start -->([\s\S]*?)<!-- github-packages-end -->/)?.[1]
assert.ok(instructions?.includes('npx ' + name + '@latest'))
const start = readme.indexOf('## Quick start')
const end = readme.indexOf('A site that only reads published content', start)
assert.ok(start >= 0 && end > start)
const scopedGuide = readme.slice(0, start).replace('Install Inkd from npm.', 'Install Inkd from GitHub Packages.') +
  '## Quick start\n\nYou need Node.js ' + manifest.engines.node + ' and a browser that supports passkeys.' +
  '\n\n' + instructions.trim() + '\n\n' + readme.slice(end)
writeFileSync('package/README.md', scopedGuide.replace(/(from '|`)inkd(?=['`/])/g, '$1' + name))
const llms = readFileSync('package/llms.txt', 'utf8')
const scopedInterfaces = llms.replace(/\binkd(?= or inkd\/client|\/(?:client|engine|ingest|config|worker|cloudflare|contracts))/g, name)
writeFileSync('package/llms.txt', scopedInterfaces)

const result = execFileSync('npm', ['pack', './package', '--ignore-scripts', '--json'], { encoding: 'utf8' })
const [pack] = Object.values(JSON.parse(result))
assert.equal(pack.name, name)
assert.equal(pack.version, manifest.version)
renameSync(pack.filename, 'github.tgz')
console.log(pack.id, pack.integrity)
