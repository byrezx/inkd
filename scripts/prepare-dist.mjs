import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// tsc leaves old modules behind when a source file is renamed or removed.
for (const dir of ['dist/src', 'dist/contracts']) rmSync(dir, { recursive: true, force: true })
mkdirSync('dist', { recursive: true })

// Only ship the list and checksums. Journal is optional and has its own frontend toolchain.
const root = 'examples/journal'
const files = {}
function collect(dir = '') {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = dir + entry.name
    if (entry.isDirectory() && (dir || ['app', 'components', 'public'].includes(entry.name))) {
      if (!entry.name.startsWith('.') && !['dist', 'node_modules'].includes(entry.name)) collect(path + '/')
    } else if (
      entry.isFile() &&
      !entry.name.startsWith('.') &&
      entry.name !== 'next-env.d.ts' &&
      (/\.(tsx?|css|svg|webp)$/.test(entry.name) || ['package.json', 'tsconfig.json'].includes(path))
    ) {
      files[path] = createHash('sha256')
        .update(readFileSync(join(root, path)))
        .digest('hex')
    }
  }
}
collect()
writeFileSync('dist/journal.json', JSON.stringify(files, null, 2) + '\n')
