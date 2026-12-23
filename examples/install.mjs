import { readFileSync } from 'node:fs'
import { connectOwner } from '../tools/client.mjs'

const [action, ...extra] = process.argv.slice(2)
if (!['--publish', '--template-only'].includes(action) || extra.length)
  throw Error('Use npm run example -- --publish or npm run example -- --template-only')

const { client, call } = await connectOwner()
try {
  const { languages } = await call('schema', { kind: 'post' })
  if (languages.required[0] !== 'en')
    throw Error('The Journal example requires English as its primary language.')
  const records = [{ kind: 'template', id: 'journal' }]
  if (action === '--publish') records.push({ kind: 'post', id: 'hello-world' })
  const pending = []
  for (const key of records) {
    let current
    try {
      current = await call('read', key)
    } catch (error) {
      if (!error.message.includes('Not found')) throw error
    }
    if (current && current.state !== 'live')
      throw Error('Review the existing revision of ' + key.id + ' first.')
    if (!current) pending.push(key)
  }
  if (pending.some(({ kind }) => kind === 'post')) {
    for (const filter of [{}, { state: 'archived' }]) {
      if ((await call('find', { kind: 'post', ...filter })).length)
        throw Error('Sample stories can only be added to an empty publication.')
    }
  }
  for (const key of pending) {
    const file = new URL('./journal/starter/' + key.id + '.json', import.meta.url)
    const body = JSON.parse(readFileSync(file, 'utf8'))
    let row = await call('save', { ...key, base: 0, body })
    for (const action of ['submit', 'approve', 'publish'])
      row = await call('transition', { ...key, base: row.version, action })
    console.log('Published', key.id)
  }
  if (!pending.length) console.log('Already published. No changes made.')
} finally {
  await client.close()
}
