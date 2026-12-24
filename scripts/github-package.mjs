// Run in a clean directory containing the checked, unpacked GitHub release.
// GitHub requires @owner/name. Only the registry copy uses the scope.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'

const name = '@byrezx/inkd'
const registry = 'https://npm.pkg.github.com'
const manifest = JSON.parse(readFileSync('package/package.json', 'utf8'))
const npmName = manifest.name
assert.equal(npmName, 'inkd-cms')
assert.equal(manifest.repository.url, 'git+https://github.com/byrezx/inkd.git')
assert.equal('v' + manifest.version, process.argv[2])
assert.equal(manifest.bin.inkd, 'bin/inkd.mjs')
manifest.name = name
manifest.publishConfig = { registry }
writeFileSync('package/package.json', JSON.stringify(manifest, null, 2) + '\n')

// init reads its own package name. Only the built Worker entrypoint and
// documentation contain literal package imports.
for (const ext of ['js', 'd.ts']) {
  const file = 'package/dist/src/cloudflare.' + ext
  const text = readFileSync(file, 'utf8')
  assert.ok(text.includes(npmName + '/worker'))
  writeFileSync(file, text.replaceAll(npmName + '/worker', name + '/worker'))
}

const readme = readFileSync('package/README.md', 'utf8')
const instructions = readme.match(/<!-- github-packages-start -->([\s\S]*?)<!-- github-packages-end -->/)?.[1]
assert.ok(instructions?.includes('npx ' + name + '@latest'))
const start = readme.indexOf('## Quick start')
const end = readme.indexOf('A site that only reads published content', start)
assert.ok(start >= 0 && end > start)
const scopedGuide = readme.slice(0, start) +
  '## Quick start\n\nYou need Node.js ' + manifest.engines.node + ' and a browser that supports passkeys.' +
  '\n\n' + instructions.trim() + '\n\n' + readme.slice(end)
writeFileSync('package/README.md', scopedGuide.replaceAll(npmName, name))
const llms = readFileSync('package/llms.txt', 'utf8')
writeFileSync('package/llms.txt', llms.replaceAll(npmName, name))

const result = execFileSync('npm', ['pack', './package', '--ignore-scripts', '--json'], { encoding: 'utf8' })
const [pack] = Object.values(JSON.parse(result))
assert.equal(pack.name, name)
assert.equal(pack.version, manifest.version)
renameSync(pack.filename, 'github.tgz')
console.log(pack.id, pack.integrity)
