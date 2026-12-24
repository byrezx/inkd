import { randomBytes, createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
export const project = process.env.INKD_PROJECT || 'journal'
if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(project)) throw Error('Invalid INKD_PROJECT')
const dir = resolve(process.env.INKD_DATA || '.data')
export const configFile = resolve(dir, 'access.json')
export function agentKeyFile(name) {
  if (!name || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(name))
    throw Error('Use an agent key label with letters, numbers, underscores or hyphens')
  return resolve(dir, 'keys', name + '.token')
}
const write = (file, data) => writeFileSync(file, data + '\n', { mode: 0o600, flag: 'wx' })
export const randomKey = (prefix) => prefix + randomBytes(32).toString('base64url')
export const fingerprint = (value) => createHash('sha256').update(value).digest('hex')
export function provision(path, production = false, refresh = false) {
  const origin =
    process.env.INKD_ADMIN_ORIGIN ||
    (production ? '' : 'http://localhost:' + (process.env.INKD_ENGINE_PORT || process.env.PORT || 8791))
  if (
    !origin ||
    new URL(origin).origin !== origin ||
    !(
      origin.startsWith('https://') ||
      (!production && new URL(origin).hostname === 'localhost' && origin.startsWith('http:'))
    )
  )
    throw Error('Set INKD_ADMIN_ORIGIN to the exact HTTPS engine origin without a path')
  const file = resolve(path)
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const now = Math.floor(Date.now() / 1000)
  const setup = randomKey('inkd_setup_')
  const recovery = randomKey('inkd_recover_')
  const config = {
    origin,
    project,
    setupHash: fingerprint(setup),
    recoveryHash: fingerprint(recovery),
    setupExpires: now + 86400,
  }
  const parts = [file + '.setup', file + '.recovery', file]
  if (!refresh && parts.some((p) => existsSync(p)))
    throw Error('An access kit already exists. Keep the original private files.')
  if (refresh) {
    const prior = JSON.parse(readFileSync(file, 'utf8'))
    const previous = production ? JSON.parse(prior.INKD_ACCESS) : prior
    if (project !== previous.project || origin !== previous.origin)
      throw Error('Use the same project and origin')
    // The recovery kit is retained. This cannot reset an enrolled owner.
    config.recoveryHash = previous.recoveryHash
    write(file + '.setup.new', setup)
    renameSync(file + '.setup.new', file + '.setup')
  } else {
    write(file + '.setup', setup)
    write(file + '.recovery', recovery)
  }
  const raw = JSON.stringify(config)
  writeFileSync(file, (production ? JSON.stringify({ INKD_ACCESS: raw }) : raw) + '\n', {
    mode: 0o600,
    flag: refresh ? 'w' : 'wx',
  })
  console.log('Owner sign-in', origin + '/admin')
  console.log('Private setup code (24 hours)', file + '.setup')
  console.log('Store separately offline', file + '.recovery')
  return raw
}
export function initialize(refresh = false) {
  if (process.env.INKD_ACCESS) {
    if (refresh) throw Error('Renew setup in the original access files, then update INKD_ACCESS and restart.')
    return
  }
  if (!existsSync(configFile) || refresh) provision(configFile, false, refresh)
}
export function credential() {
  const file = process.env.INKD_TOKEN_FILE
  if (!file) throw Error('Set INKD_TOKEN_FILE to your agent token file')
  const token = readFileSync(resolve(file), 'utf8').trim()
  if (!/^inkd_agent_[A-Za-z0-9_-]{43}$/.test(token)) throw Error('Expected an Inkd agent token')
  return token
}
