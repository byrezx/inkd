import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { serve } from '@hono/node-server'
import type { Database } from './database.ts'
import engine from './worker.ts'
import { configSchema } from '../contracts/access.ts'

const dir = resolve(process.env.INKD_DATA || '.data')
mkdirSync(dir, { recursive: true, mode: 0o700 })
const credentials = process.env.INKD_ACCESS || readFileSync(resolve(dir, 'access.json'), 'utf8')
configSchema.parse(JSON.parse(credentials))
const sqlite = new DatabaseSync(resolve(dir, 'inkd.sqlite'))
sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON')
sqlite.exec('CREATE TABLE IF NOT EXISTS migrations (file TEXT PRIMARY KEY)')
for (const file of readdirSync('migrations')
  .filter((f) => f.endsWith('.sql'))
  .sort()) {
  sqlite.exec('BEGIN IMMEDIATE')
  try {
    if (!sqlite.prepare('SELECT 1 FROM migrations WHERE file=?').get(file)) {
      sqlite.exec(readFileSync(resolve('migrations', file), 'utf8'))
      sqlite.prepare('INSERT INTO migrations (file) VALUES (?)').run(file)
    }
    sqlite.exec('COMMIT')
  } catch (error) {
    sqlite.exec('ROLLBACK')
    throw error
  }
}
const db: Database = {
  prepare(sql) {
    const stmt = sqlite.prepare(sql)
    return {
      bind(...params) {
        return {
          async first<T>() {
            return (stmt.get(...params) as T | undefined) ?? null
          },
          async all<T>() {
            return { results: stmt.all(...params) as T[] }
          },
          async run() {
            return { meta: { changes: Number(stmt.run(...params).changes) } }
          },
        }
      },
    }
  },
}
const server = serve(
  {
    hostname: process.env.HOST || '127.0.0.1',
    port: Number(process.env.PORT || 8791),
    fetch: (request) =>
      engine.fetch(request, {
        DB: db,
        INKD_ACCESS: credentials,
        INKD_LANGUAGE: process.env.INKD_LANGUAGE,
        INKD_SECONDARY_LANGUAGE: process.env.INKD_SECONDARY_LANGUAGE,
      }),
  },
  ({ port }) => console.log('Inkd engine listening on port', port),
)
for (const signal of ['SIGTERM', 'SIGINT'])
  process.once(signal, () => server.close(() => sqlite.close()))
