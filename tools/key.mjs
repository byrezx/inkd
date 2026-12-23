import { randomKey, fingerprint, initialize } from './credentials.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
const name = process.argv[2]
if (name === '--renew-setup') {
  initialize(true)
} else {
  if (!name || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(name))
    throw Error('Use npm run agent:key -- <key-label>')
  const dir = resolve(process.env.INKD_DATA || '.data', 'keys')
  mkdirSync(dir, { mode: 0o700, recursive: true })
  const file = resolve(dir, name + '.token')
  const token = randomKey('inkd_agent_')
  writeFileSync(file, token + '\n', { flag: 'wx', mode: 0o600 })
  console.log('Private key file', file)
  console.log('Share only this fingerprint with the owner')
  console.log(fingerprint(token))
}
