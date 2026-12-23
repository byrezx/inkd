import { connectOwner } from './client.mjs'
import { fingerprint, randomKey } from './credentials.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { randomUUID } from 'node:crypto'

const [action, ...args] = process.argv.slice(2)
function usage() {
  console.error(`Use npm run owner -- <command>
 list [offset]                  audit [offset]
 grant <name> <role> <minutes> [fingerprint]
 update <name> <version> <role> [minutes]
 rotate <name> <version> [fingerprint]
 revoke <name> <version>        revoke-all "REVOKE ALL"
 logout
Omit the fingerprint on grant or rotate to create a new private key file.
Paste only the owner session token at the hidden prompt. Never supply secrets as arguments.`)
  process.exit(2)
}
const [name, v, third, fourth] = args
const counts = {
  list: [0, 1],
  audit: [0, 1],
  logout: [0],
  grant: [3, 4],
  update: [3, 4],
  rotate: [2, 3],
  revoke: [2],
  'revoke-all': [1],
}
if (!Object.hasOwn(counts, action) || !counts[action].includes(args.length)) usage()
let input = {}
let generated
const isKey = action === 'grant' || action === 'rotate'
if (isKey || action === 'update' || action === 'revoke') {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(name)) usage()
  input.name = name
  if (action !== 'grant') input.version = Number(v)
  if (action === 'grant' || action === 'update') {
    input.role = action === 'grant' ? v : third
    const minutes = action === 'grant' ? third : fourth
    if (minutes) input.minutes = Number(minutes)
  }
  if (isKey) {
    const id = action === 'grant' ? fourth : third
    if (id === undefined) generated = randomKey('inkd_agent_')
    input.fingerprint = id ?? fingerprint(generated)
    if (!/^[a-f0-9]{64}$/.test(input.fingerprint)) usage()
  }
} else if (action === 'revoke-all') input.confirm = name
else if (name) input.offset = Number(name)

const { client, call } = await connectOwner()
try {
  if (generated) {
    const dir = resolve(process.env.INKD_DATA || '.data', 'keys')
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    const file = resolve(dir, name + '-' + randomUUID().slice(0, 10) + '.token')
    writeFileSync(file, generated + '\n', { mode: 0o600, flag: 'wx' })
    console.log('New private key file', file)
    console.log('Wait for the access result before sharing it.')
  }
  console.log(JSON.stringify(await call('access_' + action.replace('-', '_'), input), null, 2))
} finally {
  await client.close()
}
