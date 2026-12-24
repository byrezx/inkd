import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { id, kind, editorialState } from '../contracts/model.ts'
import { streams } from '../contracts/live.ts'
import { guarded, recordOutput } from './mcp-result.ts'
import { maxRecordBytes, Problem, reservedPostIds, type Store } from './store.ts'

const format = 'inkd/1'
const count = z.number().int().nonnegative()
const snapshot = z.strictObject({ journal: count, events: count, total: count })
const cursor = z.strictObject({ snapshot, after: count })
const batch = z.uuid()
const fields = {
  id,
  version: z.number().int().positive(),
  at: z.iso.datetime(),
  body: z.record(z.string(), z.unknown()),
}
const revision = z.union([
  z.strictObject({
    ...fields,
    kind,
    slot: z.literal(''),
    state: editorialState,
    action: z.enum(['save', 'patch', 'restore', 'submit', 'approve', 'publish', 'archive', 'request_changes']),
    live: z.number().int().positive().nullable(),
  }),
  z.strictObject({
    ...fields,
    kind: z.literal('stream'),
    slot: z.union([id, z.literal('')]),
    state: z.enum(['open', 'closed', 'hidden', 'visible', 'withdrawn']),
    action: z.literal('stream'),
    live: z.null(),
  }),
])
type Revision = z.infer<typeof revision>
const languages = z
  .array(z.enum(['en', 'fa']))
  .min(1)
  .max(2)
const request = z.strictObject({
  action: z.enum(['start', 'stage', 'preview', 'apply', 'cancel']),
  batch: batch.optional(),
  format: z.literal(format).optional(),
  languages: languages.optional(),
  total: count.optional(),
  offset: count.optional(),
  rows: z.array(revision).min(1).max(32).optional(),
  expected: snapshot.optional(),
  confirm: z.literal('IMPORT').optional(),
  extend: z.boolean().optional(),
})
type Request = z.infer<typeof request>
const watermarks = `SELECT
  coalesce((SELECT max(rowid) FROM journal WHERE project=?),0) AS journal,
  coalesce((SELECT max(seq) FROM live_events WHERE project=?),0) AS events,
  (SELECT count(*) FROM journal WHERE project=?) + (SELECT count(*) FROM live_events WHERE project=?) AS total`
async function current(store: Store) {
  const p = store.agent.project
  return snapshot.parse(await store.query(watermarks, p, p, p).first())
}

// Both source journals are append-only. Freeze their upper bounds across all export calls.
async function exportPage(store: Store, next?: z.infer<typeof cursor>) {
  const mark = next?.snapshot ?? (await current(store))
  let after = next?.after ?? 0
  const rows: Revision[] = []
  let size = 0
  const query =
    after < mark.journal
      ? store.query(
          `SELECT rowid AS pos,kind,id,'' AS slot,version,state,live,body,action,at FROM journal
        WHERE project=? AND rowid>? AND rowid<=? ORDER BY rowid LIMIT 8`,
          after,
          mark.journal,
        )
      : store.statement(
          `SELECT seq+? AS pos,'stream' AS kind,stream AS id,slot,version,state,NULL AS live,body,'stream' AS action,at FROM live_events
        WHERE project=? AND seq>? AND seq<=? ORDER BY seq LIMIT 8`,
          mark.journal,
          store.agent.project,
          after - mark.journal,
          mark.events,
        )
  const page = await query.all<Omit<Revision, 'body'> & { pos: number; body: string }>()
  for (const { pos, body, ...row } of page.results) {
    const entry = revision.parse({ ...row, body: JSON.parse(body) })
    size += new TextEncoder().encode(JSON.stringify(entry)).length + 1
    if (rows.length && size > 880000) break
    rows.push(entry)
    after = pos
  }
  const more = after < mark.journal + mark.events
  if (more && !rows.length) throw new Problem('Source changed. Restart the export.')
  return {
    format,
    languages: store.languages.languages,
    total: mark.total,
    rows,
    next: more ? { snapshot: mark, after } : null,
  }
}

function validate(store: Store, row: Revision) {
  let body
  if (row.kind === 'stream') {
    const { streamHeader, streamUpdate } = streams[store.languages.language]
    if (!row.slot) {
      if (
        !['open', 'closed', 'hidden'].includes(row.state) ||
        (row.version === 1 && row.state !== 'open')
      )
        throw new Problem('Invalid stream header state')
      body = streamHeader.parse(row.body)
    } else if (row.state === 'withdrawn' && row.version > 1) {
      body = z.strictObject({}).parse(row.body)
    } else {
      const item = streamUpdate.parse(row.body)
      if (row.state !== 'visible' || Boolean(item.correction) !== row.version > 1)
        throw new Problem('Invalid dispatch or correction')
      body = item
    }
  } else {
    if (row.action === 'restore' && row.version === 1) throw new Problem('Missing revision to restore')
    if (row.kind === 'routes' && row.id !== 'site') throw new Problem('Invalid routes ID')
    if (row.kind === 'post' && reservedPostIds.includes(row.id))
      throw new Problem('Reserved publication slug')
    body = store.models[row.kind].parse(row.body)
    if (new TextEncoder().encode(JSON.stringify(body)).length > maxRecordBytes)
      throw new Problem('Record exceeds 800 KB')
  }
  return { ...row, body }
}

// Check the revision chain, including private drafts on top of a different public revision.
const broken = `SELECT r.kind,r.id,r.version FROM import_rows r
 LEFT JOIN import_rows p ON p.project=r.project AND p.batch=r.batch AND p.kind=r.kind
   AND p.id=r.id AND p.slot=r.slot AND p.version=r.version-1
 WHERE r.project=? AND r.batch=? AND (
   (r.version>1 AND (p.version IS NULL OR p.ordinal>=r.ordinal OR p.state='withdrawn'))
   OR (r.kind='stream' AND r.slot<>'' AND NOT EXISTS (
     SELECT 1 FROM import_rows h WHERE h.project=r.project AND h.batch=r.batch AND h.kind='stream'
       AND h.id=r.id AND h.slot='' AND h.version=1 AND h.ordinal<r.ordinal))
   OR (r.kind<>'stream' AND (
     r.live IS NOT CASE r.action WHEN 'publish' THEN r.version WHEN 'archive' THEN NULL ELSE p.live END
     OR r.state<>CASE r.action WHEN 'publish' THEN 'live' WHEN 'approve' THEN 'approved'
       WHEN 'submit' THEN 'review' WHEN 'archive' THEN 'archived' ELSE 'draft' END
     OR (r.action IN ('publish','approve','submit','archive','request_changes') AND (p.version IS NULL OR p.body<>r.body))
     OR (r.action='publish' AND p.state<>'approved') OR (r.action='approve' AND p.state<>'review')
     OR (r.action='request_changes' AND p.state NOT IN ('review','approved'))
     OR (r.action='submit' AND p.state<>'draft')
   ))
 ) LIMIT 1`

// Evaluate the combined target and incoming content, without exposing staged rows to public queries.
const missing = `WITH combined AS (
   SELECT kind,id,version,live,state,body FROM journal WHERE project=?
   UNION ALL SELECT kind,id,version,live,state,body FROM import_diff
     WHERE project=? AND batch=? AND kind<>'stream' AND comparison='new'
 ), latest AS (
   SELECT kind,id,max(version) AS version,live,state FROM combined GROUP BY kind,id
 ), public AS (
   SELECT c.kind,c.id,c.body FROM combined c JOIN latest l ON c.kind=l.kind AND c.id=l.id AND c.version=l.live
 )
 SELECT p.id FROM public p WHERE p.kind='post' AND (
   NOT EXISTS (SELECT 1 FROM public WHERE kind='template' AND id=p.body->>'$.template')
   OR (p.body->>'$.network' IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public WHERE kind='dataset' AND id=p.body->>'$.network'))
 )
 UNION ALL
 SELECT r.id FROM public r WHERE r.kind='routes' AND r.body->>'$.template' IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM public WHERE kind='template' AND id=r.body->>'$.template')
 UNION ALL
 SELECT l.id FROM latest l JOIN public r ON r.kind='routes' AND l.kind='post' AND l.state<>'archived'
   AND l.id IN (r.body->>'$.archive',r.body->>'$.about')
 LIMIT 1`

async function inspect(store: Store, key: string) {
  const expected = await current(store)
  const info = await store
    .query(
      `SELECT b.total,count(r.ordinal) AS staged,
    sum(r.comparison='new') AS additions, sum(r.comparison='same') AS unchanged,
    sum(r.comparison='conflict') AS conflicts,
    sum(r.comparison='new' AND ((r.kind<>'stream' AND EXISTS (
      SELECT 1 FROM journal WHERE project=r.project AND kind=r.kind AND id=r.id))
      OR (r.kind='stream' AND EXISTS (SELECT 1 FROM live_events WHERE project=r.project AND stream=r.id)))) AS extensions
    FROM import_batches b LEFT JOIN import_diff r ON b.project=r.project AND b.batch=r.batch
    WHERE b.project=? AND b.batch=? AND b.expires>unixepoch() GROUP BY b.total`,
      key,
    )
    .first<{
      total: number
      staged: number
      additions: number
      unchanged: number
      conflicts: number
      extensions: number
    }>()
  if (!info || info.total !== info.staged) throw new Problem('Incomplete or expired import')
  const bad = await store.query(broken, key).first<{ kind: string; id: string; version: number }>()
  if (bad) throw new Problem(`Invalid revision chain for ${bad.kind}/${bad.id} at ${bad.version}`)
  const conflicts = await store
    .query(
      `SELECT DISTINCT kind,id FROM import_diff
    WHERE project=? AND batch=? AND comparison='conflict' LIMIT 20`,
      key,
    )
    .all()
  if (!info.conflicts) {
    const issue = await store.query(missing, store.agent.project, key).first<{ id: string }>()
    if (issue) throw new Problem('Missing published dependency or route collision for ' + issue.id)
  }
  const changes = await store
    .query(
      `SELECT kind,id,max(version) AS version,state,live
    FROM import_diff WHERE project=? AND batch=? AND comparison='new' AND slot=''
    GROUP BY kind,id ORDER BY kind,id LIMIT 20`,
      key,
    )
    .all()
  return { ...info, conflictKeys: conflicts.results, changes: changes.results, expected }
}

async function importArchive(store: Store, input: Request) {
  const { action, batch: key } = input
  const guard = store.writeGuard()
  const project = store.agent.project
  if (action === 'start') {
    if (
      input.format !== format ||
      !input.total ||
      !input.languages ||
      input.languages.join() !== store.languages.languages.join()
    )
      throw new Problem('Provide a nonempty inkd/1 archive with matching publication languages in order')
    const batch = crypto.randomUUID()
    await store.query('DELETE FROM import_batches WHERE project=? AND expires<=unixepoch()').run()
    const result = await store
      .query(
        `INSERT INTO import_batches(project,batch,total)
      SELECT ?,?,? WHERE ${guard.sql}`,
        batch,
        input.total,
        ...guard.args,
      )
      .run()
    if (!result.meta.changes) throw new Problem('Owner session expired')
    return { batch }
  }
  if (!key) throw new Problem('Provide the batch returned by start')
  if (action === 'cancel') {
    await store
      .query(
        `DELETE FROM import_batches WHERE project=? AND batch=? AND ${guard.sql}`,
        key,
        ...guard.args,
      )
      .run()
    return { cancelled: true }
  }
  if (action === 'stage') {
    if (!input.rows || input.offset === undefined) throw new Problem('Provide rows and offset')
    const rows = input.rows.map((row) => validate(store, row))
    const result = await store
      .query(
        `INSERT INTO import_rows
      SELECT ?,?,?+j.key,j.value->>'$.kind',j.value->>'$.id',j.value->>'$.slot',j.value->>'$.version',
        j.value->>'$.state',j.value->>'$.live',j.value->'$.body',j.value->>'$.action',j.value->>'$.at'
      FROM json_each(?) j WHERE EXISTS (
        SELECT 1 FROM import_batches WHERE project=? AND batch=? AND expires>unixepoch() AND total>=?
      ) AND (SELECT coalesce(max(ordinal)+1,0) FROM import_rows WHERE project=? AND batch=?)=? AND ${guard.sql}`,
        key,
        input.offset,
        JSON.stringify(rows),
        project,
        key,
        input.offset + rows.length,
        project,
        key,
        input.offset,
        ...guard.args,
      )
      .run()
    if (result.meta.changes !== rows.length)
      throw new Problem('Wrong offset, expired batch or expired owner session')
    return { offset: input.offset + rows.length }
  }
  const plan = await inspect(store, key)
  if (action === 'preview') return plan
  if (
    input.confirm !== 'IMPORT' ||
    !input.expected ||
    JSON.stringify(input.expected) !== JSON.stringify(plan.expected)
  )
    throw new Problem('Preview again and confirm IMPORT with the expected destination snapshot')
  if (plan.conflicts) throw new Problem('Conflicting revisions. No records imported.')
  if (plan.extensions && !input.extend)
    throw new Problem('Appending to existing history requires extend')
  // The final update rechecks the owner, both target journals and active assignments at commit.
  const result = await store
    .query(
      `UPDATE import_batches SET committed=1
    WHERE project=? AND batch=? AND expires>unixepoch() AND ${guard.sql}
    AND (SELECT journal=? AND events=? AND total=? FROM (${watermarks}))
    AND NOT EXISTS (SELECT 1 FROM editorial_assignments a JOIN import_diff r
      ON r.project=a.project AND r.kind=a.kind AND r.id=a.id AND r.version=a.version+1
      WHERE a.project=? AND r.batch=? AND r.comparison='new' AND a.expires>unixepoch())`,
      key,
      ...guard.args,
      plan.expected.journal,
      plan.expected.events,
      plan.expected.total,
      project,
      project,
      project,
      project,
      project,
      key,
    )
    .run()
  if (!result.meta.changes)
    throw new Problem('Destination changed, active assignment or expired access. Preview again.')
  return { imported: plan.additions, unchanged: plan.unchanged }
}

export function registerTransfer(server: McpServer, store: Store) {
  if (!store.agent.admin) return
  server.registerTool(
    'inkd_export',
    {
      description:
        'Owner only. Export private publication history, without credentials. Start with {} and pass next as cursor until null. Keep rows private.',
      inputSchema: z.strictObject({ cursor: cursor.optional() }),
      outputSchema: recordOutput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded(({ cursor: next }: { cursor?: z.infer<typeof cursor> }) => exportPage(store, next)),
  )
  server.registerTool(
    'inkd_import',
    {
      description:
        'Owner only. Start with format, languages and total. Stage rows in order with batch and offset. Preview before applying with expected and confirm IMPORT. Apply can publish immediately. Cancel to discard.',
      inputSchema: request,
      outputSchema: recordOutput,
      annotations: { destructiveHint: true, openWorldHint: true },
    },
    guarded(
      (input: Request) => importArchive(store, input),
      'Import failed. Check duplicate revisions and the migration version.',
    ),
  )
}
