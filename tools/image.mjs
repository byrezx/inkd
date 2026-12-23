import { readFileSync } from 'node:fs'
import { endpoint, ownerToken, requireSecure } from './client.mjs'
import { credential } from './credentials.mjs'

const [file, flag, ...extra] = process.argv.slice(2)
if (!file || extra.length || (flag && flag !== '--owner'))
  throw Error('Use npm run image -- <file.png|jpg|webp|avif> [--owner]')
const body = readFileSync(file)
requireSecure(endpoint)
const response = await fetch(new URL('/media', endpoint), {
  method: 'POST',
  redirect: 'error',
  headers: {
    Authorization: 'Bearer ' + (flag ? await ownerToken() : credential()),
    'Content-Type': 'application/octet-stream',
  },
  body,
})
const result = await response.json().catch(() => ({}))
if (!response.ok) {
  console.error(result.error ?? 'Upload failed with status ' + response.status)
  process.exitCode = 1
} else console.log(JSON.stringify(result, null, 2))
