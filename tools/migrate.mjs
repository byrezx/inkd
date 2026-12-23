import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const flags = process.argv.slice(2)
if (flags.some((flag) => !['--local', '--dry-run'].includes(flag)))
  throw Error('Use inkd migrate [--local] [--dry-run]')
if (!process.env.INKD_DATABASE_ID) throw Error('Set the D1 database id in inkd.config.ts')
execFileSync(
  resolve('node_modules/.bin/cf'),
  [
    ...['d1', 'migrations', 'apply', process.env.INKD_DATABASE_ID],
    ...['--dir', fileURLToPath(new URL('../migrations', import.meta.url))],
    ...flags,
  ],
  { stdio: 'inherit' },
)
