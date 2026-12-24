// Diagnostics never create an access kit, open a writable DB or print credentials.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { configSchema } from '../dist/contracts/access.js'
import { cmsVersion, protocolRevision } from '../dist/contracts/mcp.js'
import { connect, endpoint, requireSecure } from './client.mjs'

if (process.argv.length > 2) throw Error('Use inkd doctor [--remote]')
requireSecure(endpoint)
const project = process.env.INKD_PROJECT || 'journal'
const local = !process.env.INKD_ENDPOINT
const data = process.env.INKD_DATA || '.data'
const config = ['ts', 'mts', 'mjs', 'js'].some((ext) => existsSync('inkd.config.' + ext))
const fail = (name, help) => {
  console.error('FAIL', name, '—', help)
  process.exitCode = 1
}

console.log('Inkd', cmsVersion, '· Node', process.version)
console.log(config ? 'OK config' : 'WARN No config file. Using environment and defaults.', '·', project)
if (local) {
  try {
    const cfg = configSchema.parse(JSON.parse(process.env.INKD_ACCESS || readFileSync(join(data, 'access.json'), 'utf8')))
    if (cfg.project !== project || cfg.origin !== (process.env.INKD_ADMIN_ORIGIN || 'http://localhost:' + endpoint.port))
      fail('access', 'Check the project and owner origin against your original configuration.')
    else console.log('OK access configuration')
  } catch {
    fail('access', 'Run inkd dev for first setup or check your existing private access file.')
  }
  let db
  try {
    db = new DatabaseSync(join(data, 'inkd.sqlite'), { readOnly: true })
    const applied = new Set(db.prepare('SELECT file FROM migrations').all().map((row) => row.file))
    const missing = readdirSync(new URL('../migrations/', import.meta.url))
      .filter((file) => file.endsWith('.sql') && !applied.has(file))
    if (missing.length) fail('database', 'Pending migrations. Restart the local CMS.')
    else if (db.prepare('PRAGMA quick_check(1)').get().quick_check !== 'ok')
      fail('database', 'SQLite reported a problem. Check a backup before making changes.')
    else console.log('OK SQLite and migrations')
  } catch {
    fail('database', 'Check the data folder and start inkd dev to initialize SQLite.')
  } finally {
    db?.close()
  }
} else console.log('SKIP local SQLite and access files for a remote endpoint')

try {
  const res = await fetch(new URL('/health', endpoint), { redirect: 'error', signal: AbortSignal.timeout(5000) })
  const status = await res.json()
  if (!res.ok || status.service !== 'inkd' || !status.ok) throw Error()
  if (status.mcpProtocol !== protocolRevision) fail('protocol', 'Upgrade the CLI and CMS together.')
  else console.log('OK server and MCP protocol')
  if (status.version !== cmsVersion) console.log('WARN Server and CLI versions differ.')
} catch {
  fail('server', 'Check the address, port and whether the CMS is running.')
}

if (!process.env.INKD_TOKEN_FILE) {
  console.log('SKIP authenticated MCP. Set INKD_TOKEN_FILE to check agent access.')
} else {
  let session
  try {
    session = await connect()
    const schema = await session.call('schema', { kind: 'post' })
    if (schema.project !== project) fail('MCP', 'The agent is connected to another project.')
    else if (schema.languages.required[0] !== (process.env.INKD_LANGUAGE || 'en') ||
      (schema.languages.optional[0] || '') !== (process.env.INKD_SECONDARY_LANGUAGE || ''))
      fail('MCP', 'Check the primary and secondary languages in the configuration.')
    else console.log('OK authenticated MCP and publication settings')
  } catch {
    fail('MCP', 'Check the key file, grant lifetime and endpoint. Run inkd check for details.')
  } finally {
    await session?.client.close()
  }
}
