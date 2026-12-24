import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { configSchema } from '../contracts/access.ts'
import { publicationLanguages, type LanguageConfig } from '../contracts/languages.ts'
import type { Database } from './database.ts'
import { deliver } from './delivery.ts'
import engine from './worker.ts'

// Migrations ship with the package, two levels above the compiled dist/src folder.
const migrations = fileURLToPath(new URL('../../migrations', import.meta.url))

export type EngineOptions = {
  /** Private folder for the SQLite database and access.json. */
  data?: string
  /** Contents of access.json. Read from the data folder when omitted. */
  access?: string
  language?: string
  secondaryLanguage?: string
}

/** Run the CMS inside any Node server or framework that speaks Request and Response. */
export function createEngine(options: EngineOptions = {}) {
  const dir = resolve(options.data ?? '.data')
  const access = options.access ?? readFileSync(join(dir, 'access.json'), 'utf8')
  const { project } = configSchema.parse(JSON.parse(access))
  const languages: LanguageConfig = {
    INKD_LANGUAGE: options.language,
    INKD_SECONDARY_LANGUAGE: options.secondaryLanguage,
  }
  publicationLanguages(languages)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const sqlite = new DatabaseSync(join(dir, 'inkd.sqlite'))
  try {
    sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON')
    sqlite.exec('CREATE TABLE IF NOT EXISTS migrations (file TEXT PRIMARY KEY)')
    for (const file of readdirSync(migrations)
      .filter((f) => f.endsWith('.sql'))
      .sort()) {
      sqlite.exec('BEGIN IMMEDIATE')
      try {
        if (!sqlite.prepare('SELECT 1 FROM migrations WHERE file=?').get(file)) {
          sqlite.exec(readFileSync(join(migrations, file), 'utf8'))
          sqlite.prepare('INSERT INTO migrations (file) VALUES (?)').run(file)
        }
        sqlite.exec('COMMIT')
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      }
    }
  } catch (error) {
    sqlite.close()
    throw error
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
  return {
    fetch: (request: Request) => engine.fetch(request, { DB: db, INKD_ACCESS: access, ...languages }),
    runScheduled: () => deliver(db, project),
    close: () => sqlite.close(),
  }
}
