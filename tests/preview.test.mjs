import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { newsroom } from './newsroom.mjs'

test('private preview resolves one pinned edition and cannot change public reads', async (t) => {
  const { edit, reader, key, url, publicPost } = await newsroom(t, { secondaryLanguage: 'fa' })
  await edit(1)
  await edit(2, 'Newer draft')
  const snapshot = await reader('preview', { id: key.id, version: 2 })
  assert.equal(snapshot.post.title.fa, 'Private revision')
  assert.equal(snapshot.theme.brand.en, 'Inkd Journal')
  assert.equal(snapshot.routes.archive, 'stories')
  await assert.rejects(reader('preview', { id: key.id, version: 10 }), /Revision not found/)
  const api = new URL('/v1/paper/posts/hello-world?version=2&preview=true', url)
  assert.deepEqual(await (await fetch(api)).json(), await publicPost())
  assert.equal((await publicPost()).post.title.en, 'The six o’clock boat')
})

test('CLI hands off one preview to the selected local origin only', { timeout: 15000 }, async (t) => {
  const { edit, editorKey, url } = await newsroom(t)
  await edit(1)
  const child = spawn(process.execPath, ['bin/inkd.mjs', 'preview', 'hello-world', '2'], {
    env: { PATH: process.env.PATH, INKD_TOKEN_FILE: editorKey, INKD_ENDPOINT: url.href },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  t.after(() => child.kill())
  const exit = once(child, 'exit')
  const [chunk] = await once(child.stdout, 'data')
  const link = new URL(chunk.toString().trim())
  assert.equal(link.pathname, '/en/_/preview')
  const target = 'http://127.0.0.1:' + link.hash.slice(1)
  const open = (origin) => fetch(target, { headers: { origin }, redirect: 'error' })
  assert.equal((await open('https://other.example')).status, 404)
  const view = await open(link.origin)
  assert.equal(view.headers.get('Access-Control-Allow-Origin'), link.origin)
  assert.match(view.headers.get('cache-control'), /no-store/)
  assert.equal((await view.json()).post.title.en, 'Private revision')
  assert.equal((await exit)[0], 0)
  await assert.rejects(open(link.origin))
})
