import { z } from 'zod'
import { id, kind } from '../contracts/model.ts'
import { Store, Problem, type Agent } from './store.ts'

// One short reservation per editorial record. It only applies to the given revision.
const key = { kind: kind.exclude(['routes']), id, base: z.number().int().positive() }
export const assignment = z.strictObject({
  ...key,
  action: z.enum(['claim', 'handoff', 'release']),
  to: id.optional(),
  note: z.string().trim().max(500).optional(),
  minutes: z.number().int().min(1).max(60).optional(),
})
export const inbox = z.strictObject({
  all: z.boolean().optional(),
  offset: z.number().int().nonnegative().optional(),
})
export function editors(agents: Agent[], store: Store) {
  return agents
    .filter((a) => a.project === store.agent.project && ['editor', 'publisher'].includes(a.role))
    .map(({ name, role }) => ({ name, role }))
}
export async function queue(store: Store, agents: Agent[], input: z.infer<typeof inbox>) {
  const rows = await store
    .query(
      `SELECT a.kind,a.id,a.version AS base,r.state,a.owner,a.sender,a.note,datetime(a.expires,'unixepoch') AS expiresUTC
   FROM editorial_assignments a JOIN current_records r USING(project,kind,id,version)
   WHERE a.project=? AND a.expires>unixepoch() AND (?=1 OR a.owner=?) ORDER BY a.expires,a.kind,a.id LIMIT 30 OFFSET ?`,
      input.all ? 1 : 0,
      store.agent.name,
      input.offset ?? 0,
    )
    .all()
  return { self: store.agent.name, team: editors(agents, store), assignments: rows.results }
}
export async function assign(store: Store, agents: Agent[], input: z.infer<typeof assignment>) {
  const { kind, id, base, action, to, note, minutes } = input
  const self = store.agent.name
  const guard = store.writeGuard()
  if (action === 'release') {
    const result = await store
      .query(
        'DELETE FROM editorial_assignments WHERE project=? AND kind=? AND id=? AND version=? AND owner=? AND ' +
          guard.sql,
        kind,
        id,
        base,
        self,
        ...guard.args,
      )
      .run()
    if (!result.meta.changes) throw new Problem('No matching assignment owned by your agent')
    return { released: true }
  }
  if (action === 'handoff' && (!to || to === self || !editors(agents, store).some((a) => a.name === to)))
    throw new Problem('Choose another editorial agent from inkd_inbox')
  if (action === 'claim' && to) throw new Problem('Use handoff to assign another agent')
  const owner = to ?? self
  const result = await store
    .query(
      `INSERT INTO editorial_assignments(project,kind,id,version,owner,sender,note,expires)
    SELECT ?,?,?,?,?,?,?,min(unixepoch()+?,
      (SELECT expires FROM access_live WHERE project=? AND name=?)) WHERE EXISTS (
      SELECT 1 FROM current_records WHERE project=? AND kind=? AND id=? AND version=?)
    AND ${guard.sql} AND EXISTS (SELECT 1 FROM access_live WHERE project=? AND name=? AND role IN ('editor','publisher'))
    ON CONFLICT(project,kind,id) DO UPDATE SET version=excluded.version,owner=excluded.owner,
      sender=excluded.sender,note=excluded.note,expires=excluded.expires
    WHERE editorial_assignments.version<>excluded.version OR editorial_assignments.expires<=unixepoch()
      OR editorial_assignments.owner=excluded.sender`,
      kind,
      id,
      base,
      owner,
      self,
      note ?? '',
      (minutes ?? 15) * 60,
      store.agent.project,
      owner,
      store.agent.project,
      kind,
      id,
      base,
      ...guard.args,
      store.agent.project,
      owner,
    )
    .run()
  if (!result.meta.changes)
    throw new Problem('Revision changed or reserved. Check inkd_inbox and read again.')
  return { kind, id, base, owner, minutes: minutes ?? 15 }
}
