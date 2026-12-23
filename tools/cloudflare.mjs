import { execFileSync } from 'node:child_process'
import { lstatSync, mkdirSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { project, provision } from './credentials.mjs'
import { configSchema } from '../dist/contracts/access.js'

const [command, flag, ...extra] = process.argv.slice(2)
const keys = command === 'keys'
if (
  !['keys', 'deploy'].includes(command) ||
  extra.length ||
  (flag && flag !== (keys ? '--renew-setup' : '--dry-run'))
)
  throw Error('Use npx inkd keys [--renew-setup] or npx inkd deploy [--dry-run]')

const origin = process.env.INKD_ADMIN_ORIGIN
if (!origin?.startsWith('https://') || new URL(origin).origin !== origin)
  throw Error('Set INKD_ADMIN_ORIGIN to the exact HTTPS origin without a path or trailing slash')
const worker = process.env.INKD_ENGINE_NAME || 'inkd-engine'
if (origin.endsWith('.workers.dev') && !origin.startsWith('https://' + worker + '.'))
  throw Error('INKD_ADMIN_ORIGIN must match INKD_ENGINE_NAME')

const path = process.env.INKD_SECRETS_FILE
if (!path) throw Error('Set INKD_SECRETS_FILE to a private path outside this repository')
if (keys) mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
const file = join(realpathSync(dirname(path)), basename(path))
if (!relative(realpathSync('.'), file).startsWith('..' + sep))
  throw Error('Keep the secrets file outside the repository')

if (keys && !flag) {
  provision(file, true)
} else {
  const stat = lstatSync(file)
  if (!stat.isFile() || (process.platform !== 'win32' && stat.mode & 0o077))
    throw Error('Use a private regular file with permissions 600')
  const secrets = JSON.parse(readFileSync(file, 'utf8'))
  if (Object.keys(secrets).length !== 1 || !secrets.INKD_ACCESS)
    throw Error('Expected the secret file created by npx inkd keys')
  const config = configSchema.parse(JSON.parse(secrets.INKD_ACCESS))
  if (config.origin !== origin || config.project !== project)
    throw Error('The project and owner origin must match the original access configuration')
  if (keys) {
    provision(file, true, true)
  } else {
    const database = process.env.INKD_DATABASE_ID
    if (
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(database || '') ||
      database === '00000000-0000-4000-8000-000000000001'
    )
      throw Error('Set INKD_DATABASE_ID to the UUID returned by cf d1 create')
    execFileSync(
      resolve('node_modules/.bin/cf'),
      ['deploy', '--secrets-file', file, ...(flag ? [flag] : [])],
      { stdio: 'inherit' },
    )
  }
}
