import { guarded, recordOutput, listOutput } from './mcp-result.ts'
import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { id, publicJson } from '../contracts/model.ts'
import { streams, type StoredDispatch, type StoredEdition, type StoredHead } from '../contracts/live.ts'
import { Store, Problem } from './store.ts'

const metadata = `SELECT e.stream AS id,e.state,e.version,e.body,first.at AS started,
 last.at AS updated,last.seq AS cursor,
 (SELECT count(*) FROM live_current WHERE project=e.project AND stream=e.stream AND slot<>'' AND state='visible') AS count
 FROM live_current e
 JOIN live_events first ON first.project=e.project AND first.stream=e.stream AND first.slot='' AND first.version=1
 JOIN live_events last ON last.seq=(SELECT max(seq) FROM live_events WHERE project=e.project AND stream=e.stream)
 WHERE e.project=? AND e.slot=''`
type WithBody = { body: string }
function expand<T>({ body, ...rest }: WithBody) {
  return { ...JSON.parse(body), ...rest } as T
}
export async function listStreams(store: Store, privateView = false, offset = 0) {
  const { results } = await store
    .query(
      metadata +
        (privateView ? '' : " AND e.state<>'hidden'") +
        " ORDER BY (e.state='open') DESC,last.seq DESC LIMIT 50 OFFSET ?",
      offset,
    )
    .all<WithBody>()
  return results.map(expand<StoredHead>)
}
export async function readStream(
  store: Store,
  stream: string,
  before = 0,
  privateView = false,
): Promise<StoredEdition | null> {
  const row = await store
    .query(metadata + ' AND e.stream=?' + (privateView ? '' : " AND e.state<>'hidden'"), stream)
    .first<WithBody>()
  if (!row) return null
  const head = expand<StoredHead>(row)
  const { results } = await store
    .query(
      `SELECT e.slot AS id,e.version,e.body,e.at AS edited,
     first.seq AS position,first.at AS at FROM live_events first
   JOIN live_current e ON e.project=first.project AND e.stream=first.stream AND e.slot=first.slot
   WHERE first.project=? AND first.stream=? AND first.version=1 AND first.slot<>'' AND e.state='visible'
   AND (first.seq<? OR ?=0) ORDER BY first.seq DESC LIMIT 51`,
      stream,
      before,
      before,
    )
    .all<WithBody>()
  const items = results.slice(0, 50).map(expand<StoredDispatch>)
  return { head, items, before: results.length > 50 ? items[items.length - 1].position : null }
}
const version = z.number().int().min(0)
const positive = z.number().int().positive()
const stream = id.describe('Stable URL slug for this liveblog')
const item = id.describe('Stable update ID, unique within this liveblog')
type State = 'open' | 'closed' | 'hidden' | 'visible' | 'withdrawn'
async function append(
  store: Store,
  stream: string,
  slot: string,
  base: number,
  state: State,
  body: unknown,
  expect: string,
) {
  if (store.agent.role !== 'publisher') throw new Problem('Publisher permission required')
  const guard = store.writeGuard()
  // The state and principal are checked at commit. Independent items can be published concurrently.
  const row = await store
    .query(
      `INSERT OR IGNORE INTO live_events(project,stream,slot,version,state,body,actor)
 SELECT ?,?,?,?,?,?,?
 WHERE coalesce((SELECT max(version) FROM live_events WHERE project=? AND stream=? AND slot=?),0)=?
 AND (${expect}) AND ${guard.sql} RETURNING stream,slot AS item,version,state,seq AS cursor,at`,
      stream,
      slot,
      base + 1,
      state,
      JSON.stringify(body),
      store.agent.name,
      store.agent.project,
      stream,
      slot,
      base,
      ...(slot ? [store.agent.project, stream, store.agent.project, stream, slot, base] : []),
      ...guard.args,
    )
    .first()
  if (!row)
    throw new Problem(
      'The stream is unavailable, the access expired, or this version changed. Read the current liveblog first.',
    )
  return row
}
function itemCondition(allowClosed: boolean) {
  return `EXISTS (SELECT 1 FROM live_current WHERE project=? AND stream=? AND slot='' AND state IN (${allowClosed ? "'open','closed'" : "'open'"}))
 AND NOT EXISTS (SELECT 1 FROM live_current WHERE project=? AND stream=? AND slot=? AND version=? AND state='withdrawn')`
}
export function registerLive(server: McpServer, store: Store) {
  if (!['editor', 'publisher'].includes(store.agent.role)) return
  const { streamHeader, streamUpdate } = streams[store.languages.language]
  const input = {
    open: { stream: stream.optional(), base: version, header: streamHeader },
    post: { stream, item: item.optional(), base: version, update: streamUpdate },
    withdraw: { stream, item, base: positive },
    state: { stream, base: positive, state: z.enum(['open', 'closed', 'hidden']) },
    list: { offset: version.optional() },
    read: { stream, before: positive.optional() },
  }
  function add<S extends z.ZodRawShape>(
    key: keyof typeof input,
    schema: S,
    description: string,
    run: (args: z.infer<z.ZodObject<S>>) => Promise<unknown>,
  ) {
    const read = key === 'list' || key === 'read'
    server.registerTool(
      'inkd_stream_' + key,
      {
        description,
        inputSchema: z.strictObject(schema),
        outputSchema: key === 'list' ? listOutput : recordOutput,
        annotations: { readOnlyHint: read, destructiveHint: !read, openWorldHint: !read },
      },
      guarded(async (args: z.infer<z.ZodObject<S>>) => {
        const data = await run(args)
        if (!data) throw new Problem('Unknown stream')
        return data
      }, 'Invalid liveblog operation'),
    )
  }
  add('list', input.list, 'List live, ended and hidden coverage. 50 streams per page.', async (a) =>
    listStreams(store, true, a.offset),
  )
  add(
    'read',
    input.read,
    'Read liveblog metadata and the newest 50 visible dispatches. Pass before to continue.',
    async (a) => readStream(store, a.stream, a.before, true),
  )
  if (store.agent.role !== 'publisher') return
  add(
    'open',
    input.open,
    'Publish a liveblog in the primary language immediately with base 0. Omit stream for an automatic slug on creation. For edits send the returned stream and current version. Confirm public release first.',
    async (a) => {
      if (a.base && !a.stream) throw new Problem('Include the stream ID for edits')
      const slug = a.stream ?? crypto.randomUUID()
      const prior = a.base ? await readStream(store, slug, 0, true) : null
      if (a.base && !prior) throw new Problem('Unknown stream')
      return append(store, slug, '', a.base, prior?.head.state ?? 'open', a.header, '1')
    },
  )
  add(
    'post',
    input.post,
    'Publish an approved update immediately with base 0. Omit item for an automatic ID. Correct an existing update with its current version, full replacement and a correction note.',
    async (a) => {
      if (Boolean(a.base) !== Boolean(a.update.correction))
        throw new Problem('Only a correction requires a correction note')
      if (a.base && !a.item) throw new Problem('Include the update ID for corrections')
      return append(
        store,
        a.stream,
        a.item ?? crypto.randomUUID(),
        a.base,
        'visible',
        a.update,
        itemCondition(a.base > 0),
      )
    },
  )
  add(
    'withdraw',
    input.withdraw,
    'Withdraw a dispatch from every public view. The original remains in the private journal.',
    async (a) => append(store, a.stream, a.item, a.base, 'withdrawn', {}, itemCondition(true)),
  )
  add(
    'state',
    input.state,
    'End coverage with closed, resume with open or remove the public liveblog with hidden. Use the header version.',
    async (a) => {
      const prior = await readStream(store, a.stream, 0, true)
      if (!prior || prior.head.state === a.state)
        throw new Problem('Choose a different state on an existing stream')
      const { title, description, topic, template, cover, illustration } = prior.head
      return append(
        store,
        a.stream,
        '',
        a.base,
        a.state,
        { title, description, topic, template, cover, illustration },
        '1',
      )
    },
  )
}

async function cursor(store: Store, stream: string) {
  const row = await store
    .query(`SELECT max(seq) AS cursor FROM live_events WHERE project=? AND stream=?`, stream)
    .first<{ cursor: number | null }>()
  return row?.cursor ?? 0
}
const common = {
  'Cache-Control': 'private, no-store, no-transform',
  'X-Content-Type-Options': 'nosniff',
}
function watch(request: Request, store: Store, stream: string, initial: number) {
  const encoder = new TextEncoder()
  let last = Number(
    request.headers.get('Last-Event-ID') || new URL(request.url).searchParams.get('since') || 0,
  )
  let timer: ReturnType<typeof setTimeout> | undefined
  let closed = false
  let n = 0
  const stop = () => {
    closed = true
    clearTimeout(timer)
    request.signal.removeEventListener('abort', stop)
  }
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      request.signal.addEventListener('abort', stop, { once: true })
      function send(text: string) {
        controller.enqueue(encoder.encode(text + '\n\n'))
      }
      send('retry: 1600\n: connected')
      async function tick() {
        try {
          const latest = n === 0 ? initial : await cursor(store, stream)
          if (closed) return
          if (latest !== last) {
            const visible = await store
              .query(
                "SELECT 1 FROM live_current WHERE project=? AND stream=? AND slot='' AND state<>'hidden'",
                stream,
              )
              .first()
            if (closed) return
            if (!visible) {
              send('event: removed\ndata: {}')
              stop()
              controller.close()
              return
            }
            send('id: ' + latest + '\nevent: change\ndata: ' + latest)
            last = latest
          } else if (n % 5 === 4) send(': heartbeat')
          if (++n >= 24) {
            stop()
            controller.close()
            return
          }
          timer = setTimeout(tick, 2000)
        } catch {
          if (!closed) {
            stop()
            controller.close()
          }
        }
      }
      void tick()
    },
    cancel: stop,
  })
  return new Response(body, {
    headers: {
      ...common,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'X-Accel-Buffering': 'no',
    },
  })
}
export async function liveAPI(req: Request, store: Store, slug?: string, events = false) {
  const json = (data: unknown, status = 200) =>
    publicJson(data, { status, headers: common }, store.languages)
  if (!['GET', 'HEAD'].includes(req.method)) return json({ error: 'Read only' }, 405)
  const query = new URL(req.url).searchParams
  const before = Number(query.get('before') || 0),
    offset = Number(query.get('offset') || 0)
  if (![before, offset].every((x) => Number.isSafeInteger(x) && x >= 0))
    return json({ error: 'Invalid page' }, 400)
  if (!slug) return json(await listStreams(store, false, offset))
  if (events) {
    const visible = await store
      .query(
        "SELECT 1 FROM live_current WHERE project=? AND stream=? AND slot='' AND state<>'hidden'",
        slug,
      )
      .first()
    if (!visible) return json({ error: 'Not found' }, 404)
    if (req.method === 'HEAD') return new Response(null, { headers: common })
    return watch(req, store, slug, await cursor(store, slug))
  }
  if (!before && query.has('since')) {
    const latest = await cursor(store, slug)
    if (latest && String(latest) === query.get('since')) {
      const visible = await store
        .query(
          "SELECT 1 FROM live_current WHERE project=? AND stream=? AND slot='' AND state<>'hidden'",
          slug,
        )
        .first()
      return visible
        ? new Response(null, { status: 204, headers: common })
        : json({ error: 'Not found' }, 404)
    }
  }
  const data = await readStream(store, slug, before)
  if (!data) return json({ error: 'Not found' }, 404)
  return json(data)
}
