import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

// A checkout can use its own files. Installed copies download only the matching frontend.
export async function loadSite(root, version, dir) {
  const hashes = JSON.parse(readFileSync(join(root, 'dist/journal.json'), 'utf8'))
  const local =
    process.env.INKD_SITE_SOURCE ||
    (existsSync(join(root, 'examples/journal/package.json')) && join(root, 'examples/journal'))
  const base = 'https://raw.githubusercontent.com/byrezx/inkd/v' + version + '/examples/journal/'
  const files = Object.entries(hashes)
  const verified = new Map()
  async function load() {
    while (files.length) {
      const [path, expected] = files.pop()
      let bytes
      if (local) bytes = readFileSync(join(local, path))
      else {
        const response = await fetch(base + path, { signal: AbortSignal.timeout(20000) })
        if (!response.ok) throw Error('Could not download Journal v' + version + ' (' + response.status + ')')
        bytes = Buffer.from(await response.arrayBuffer())
      }
      if (createHash('sha256').update(bytes).digest('hex') !== expected)
        throw Error('Journal file does not match Inkd ' + version + ': ' + path)
      verified.set(path, bytes)
    }
  }
  // Download and verify the complete starter before creating any project files.
  await Promise.all(Array.from({ length: 6 }, load))
  for (const [path, bytes] of verified) {
    const file = join(dir, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, bytes, { flag: 'wx' })
  }
}
