import { agentKeyFile, randomKey, fingerprint, initialize } from './credentials.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
const name = process.argv[2]
if (name === '--renew-setup') {
  initialize(true)
} else {
  if (!name) throw Error('Use npx inkd key <key-label>')
  const file = agentKeyFile(name)
  mkdirSync(dirname(file), { mode: 0o700, recursive: true })
  const token = randomKey('inkd_agent_')
  writeFileSync(file, token + '\n', { flag: 'wx', mode: 0o600 })
  console.log('Private key file', file)
  console.log('Share only this fingerprint with the owner')
  console.log(fingerprint(token))
}
