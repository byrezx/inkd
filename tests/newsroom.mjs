// A throwaway publication with real HTTP, MCP, migrations and role checks.
import { serve } from '@hono/node-server'
import { createHash, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createEngine } from 'inkd-cms/engine'
import { connectHttp } from '../tools/client.mjs'

export async function newsroom(t, options = {}) {
  const data = mkdtempSync(join(tmpdir(), 'inkd-review-'))
  const access = JSON.stringify({
    project: 'paper', origin: 'http://localhost:8791', setupHash: 'a'.repeat(64),
    recoveryHash: 'b'.repeat(64), setupExpires: 0,
  })
  const engine = createEngine({ data, access, ...options })
  const db = new DatabaseSync(join(data, 'inkd.sqlite'))
  const server = serve({ hostname: '127.0.0.1', port: 0, fetch: engine.fetch })
  const clients = []
  t.after(async () => {
    await Promise.all(clients.map(client => client.close()))
    await new Promise(done => server.close(done))
    db.close()
    engine.close()
    rmSync(data, { recursive: true, force: true })
  })
  await once(server, 'listening')
  const url = new URL('http://127.0.0.1:' + server.address().port + '/mcp')
  const editorKey = join(data, 'test-editor.token')
  const roles = {}
  for (const role of ['owner', 'reader', 'editor', 'publisher']) {
    const owner = role === 'owner'
    const token = (owner ? 'inkd_owner_' : 'inkd_agent_') + randomBytes(32).toString('base64url')
    if (role === 'editor') writeFileSync(editorKey, token, { mode: 0o600 })
    const digest = createHash('sha256').update(token).digest('hex')
    if (owner) db.prepare(`INSERT INTO access_owners(project,credential,public_key,counter,recovery_hash,session_hash,expires)
      VALUES ('paper','test','test',0,'test',?,unixepoch()+300)`).run(digest)
    else db.prepare(`INSERT INTO access_grants(project,name,role,fingerprint,expires,action)
      VALUES ('paper',?,?,?,unixepoch()+300,'grant')`).run(role, role, digest)
    const { client, call } = await connectHttp(url, token)
    clients.push(client)
    await client.readResource({ uri: 'inkd://workspace/AGENTS.md' })
    await call('schema', { kind: 'post' })
    roles[role] = call
  }
  for (const [kind, id] of [['template','journal'], ['post','hello-world']]) {
    const body = readFileSync('examples/journal/starter/' + id + '.json', 'utf8')
    db.prepare(`INSERT INTO journal(project,kind,id,version,state,live,body,actor,action)
      VALUES ('paper',?,?,1,'live',1,?,'fixture','publish')`).run(kind, id, body)
  }
  const key = { kind: 'post', id: 'hello-world' }
  const edit = (base, title = 'Private revision') => roles.editor('patch', {
    ...key, base, changes: [{ op: 'replace', path: ['title', 'en'], value: title }],
  })
  const transition = (base, action) => roles.owner('transition', { ...key, base, action })
  const publicPost = async () => (await fetch(new URL('/v1/paper/posts/hello-world', url))).json()
  return { ...roles, key, db, editorKey, url, engine, edit, transition, publicPost }
}
