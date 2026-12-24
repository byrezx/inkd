import { connect } from './client.mjs'

const [kind, id, from, to, ...extra] = process.argv.slice(2)
if (!kind || !id || extra.length || [from, to].some((v) => v && !/^[1-9]\d*$/.test(v)))
  throw Error('Use inkd diff <kind> <id> [from] [to]')
const { client, call } = await connect()
try {
  const query = { kind, id, from: from && Number(from), to: to && Number(to) }
  const first = await call('diff', query)
  console.log(kind, id, '·', first.from ?? 'empty', '→', first.to, '·', first.total, 'changes')
  let page = first
  const quote = (value) => JSON.stringify(value).replace(/[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '�')
  while (true) {
    for (const change of page.changes) {
      console.log('@@', quote(change.path), change.truncated ? '(excerpt)' : '')
      if ('before' in change) console.log('-', quote(change.before))
      if ('after' in change) console.log('+', quote(change.after))
    }
    if (page.next === null) break
    page = await call('diff', { kind, id, from: first.from ?? undefined, to: first.to, offset: page.next })
  }
} finally {
  await client.close()
}
