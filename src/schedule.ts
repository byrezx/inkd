import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { id } from '../contracts/model.ts'
import { guarded, listOutput, recordOutput } from './mcp-result.ts'
import { Problem, type Store } from './store.ts'

const positive = z.number().int().positive()
const key = { id, base: positive }
const schedule = z.strictObject({
  ...key,
  at: z.iso.datetime({ offset: true, precision: 0 }).describe('Future ISO timestamp with seconds and Z or an explicit offset'),
  confirm: positive.optional().describe('Owner only. Sequence number of the exact proposal to confirm.'),
})
const cancel = z.strictObject({ ...key, seq: positive })
const list = z.strictObject({ id: id.optional(), before: positive.optional() })
const fields = "seq,id,version AS base,actor,status,strftime('%Y-%m-%dT%H:%M:%SZ',due,'unixepoch') AS at"

async function plan(store: Store, input: z.infer<typeof schedule>) {
  const due = Date.parse(input.at) / 1000
  if (!Number.isSafeInteger(due)) throw new Problem('Invalid schedule time')
  const { admin, name, project } = store.agent
  const { id, base, confirm } = input
  if (confirm && !admin) throw new Problem('Only the owner can confirm a release time.')
  const guard = store.writeGuard()
  const ready = `EXISTS (SELECT 1 FROM ready_posts WHERE project=? AND id=? AND version=?)
    AND ?>unixepoch() AND ${guard.sql}`
  const args = [project, id, base, due, ...guard.args] as const
  const query = confirm
    ? store.statement(
        `UPDATE publication_schedule SET status='scheduled',updated=unixepoch()
         WHERE project=? AND seq=? AND id=? AND version=? AND due=? AND status='proposed'
         AND ${ready} RETURNING ${fields}`,
        project, confirm, id, base, due, ...args,
      )
    : store.statement(
        `INSERT OR IGNORE INTO publication_schedule(project,id,version,due,actor,status)
         SELECT ?,?,?,?,?,? WHERE ${ready} RETURNING ${fields}`,
        project, id, base, due, name, admin ? 'scheduled' : 'proposed', ...args,
      )
  const job = await query.first()
  if (!job) throw new Problem('Check the approved revision, dependencies, assignment, future time and existing schedule.')
  return job
}

async function unschedule(store: Store, { id, base, seq }: z.infer<typeof cancel>) {
  const guard = store.writeGuard()
  const job = await store.query(
    `UPDATE publication_schedule SET status='cancelled',updated=unixepoch()
     WHERE project=? AND seq=? AND id=? AND version=? AND status IN ('proposed','scheduled')
       AND (?=1 OR (status='proposed' AND actor=?)) AND ${guard.sql} RETURNING ${fields}`,
    seq, id, base, Number(!!store.agent.admin), store.agent.name, ...guard.args,
  ).first()
  if (!job) throw new Problem('No matching schedule you can cancel.')
  return job
}

export function registerSchedules(server: McpServer, store: Store) {
  server.registerTool('inkd_schedules', {
    inputSchema: list, outputSchema: listOutput, annotations: { readOnlyHint: true, openWorldHint: false },
    description: 'Private post schedules in reverse creation order. Pass the last seq as before for older pages.',
  }, guarded(async ({ id, before }: z.infer<typeof list>) => {
    const rows = await store.query(
      `SELECT ${fields} FROM publication_schedule
       WHERE project=? AND (? IS NULL OR id=?) AND (? IS NULL OR seq<?) ORDER BY seq DESC LIMIT 30`,
      id ?? null, id ?? null, before ?? null, before ?? null,
    ).all()
    return rows.results
  }))
  if (store.agent.role !== 'publisher') return
  server.registerTool('inkd_schedule', {
    inputSchema: schedule, outputSchema: recordOutput,
    description: store.agent.admin
      ? 'Authorize future public release of this approved post. Confirm a proposal with its seq, exact time and base.'
      : 'Propose a time for an approved post. The owner must confirm the proposal before it can publish.',
  }, guarded((input: z.infer<typeof schedule>) => plan(store, input)))
  server.registerTool('inkd_unschedule', {
    inputSchema: cancel, outputSchema: recordOutput,
    description: 'Cancel your own proposal. Only the owner can cancel confirmed schedules.',
  }, guarded((input: z.infer<typeof cancel>) => unschedule(store, input)))
}
