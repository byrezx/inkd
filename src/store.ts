import type { Languages } from '../contracts/languages.ts'
import type { Database } from './database.ts'
import { Problem } from './problem.ts'
import { type Kind, contracts, type EditorialState, type Transition } from '../contracts/model.ts'
export type Agent = {
  project: string
  role: 'reader' | 'editor' | 'publisher'
  name: string
  fingerprint: string
  admin?: number
}
type Version = {
  kind: Kind
  id: string
  body: string
  version: number
  state: EditorialState
  live: number | null
  at: string
  actor: string
}
export { Problem }
export const maxRecordBytes = 800_000
export const reservedPostIds = ['reports', 'AGENTS', 'live', 'about', 'index']
type WriteRequest = { kind: Kind; id: string; base: number } & (
  | { action: 'save' | 'patch'; body: unknown }
  | { action: 'restore'; version: number }
  | { action: Transition }
)

const workflow = {
  submit: { from: 'draft', to: 'review' },
  approve: { from: 'review', to: 'approved' },
  publish: { from: 'approved', to: 'live' },
} as const satisfies Record<Exclude<Transition, 'archive'>, { from: EditorialState; to: EditorialState }>

// The live pointer changes only on publication or archival. Edits always start a fresh draft.
function nextState(action: WriteRequest['action'], prev: Version | null, role: Agent['role']) {
  if (action === 'save' || action === 'patch' || action === 'restore') return 'draft'
  if (!prev) throw new Problem('Missing record')
  if (action !== 'submit' && role !== 'publisher') throw new Problem('Publisher permission required')
  if (action === 'archive') return 'archived'
  const rule = workflow[action]
  if (prev.state !== rule.from) throw new Problem('Invalid transition')
  return rule.to
}

export class Store {
  constructor(
    private db: Database,
    public agent: Agent,
    readonly languages: Languages,
  ) {}
  get models() {
    return contracts[this.languages.language].models
  }
  query(sql: string, ...args: (string | number | null)[]) {
    return this.db.prepare(sql).bind(this.agent.project, ...args)
  }
  statement(sql: string, ...args: (string | number | null)[]) {
    return this.db.prepare(sql).bind(...args)
  }
  // Check current credentials inside the mutation as well as at request dispatch.
  writeGuard() {
    const { project, name, role, fingerprint } = this.agent
    return {
      sql: 'EXISTS (SELECT 1 FROM access_live WHERE project=? AND name=? AND role=? AND fingerprint=?)',
      args: [project, name, role, fingerprint],
    }
  }
  can(kind: Kind, write = false) {
    const role = this.agent.role
    return (
      Object.hasOwn(this.models, kind) &&
      (role === 'publisher' || role === 'editor' || (!write && role === 'reader'))
    )
  }
  async get(kind: Kind, id: string, version?: number) {
    if (!this.can(kind)) throw new Problem('Unauthorized')
    return this.query(
      'SELECT * FROM journal WHERE project=? AND kind=? AND id=? ' +
        (version ? 'AND version=?' : 'ORDER BY version DESC LIMIT 1'),
      kind,
      id,
      ...(version ? [version] : []),
    ).first<Version>()
  }
  publicRecord(kind: Kind, id: string) {
    return this.query(
      'SELECT id,version,at,body FROM published WHERE project=? AND kind=? AND id=?',
      kind,
      id,
    ).first<Pick<Version, 'id' | 'version' | 'at' | 'body'>>()
  }
  async find(kind: Kind, q: string, offset: number, state?: EditorialState) {
    if (!this.can(kind)) throw new Problem('Unauthorized')
    const rows = await this.query(
      `SELECT kind,id,version,live,state,at,
      coalesce(body->>'$.title',body->>'$.brand',body->>'$.name') AS name
      FROM current_records WHERE project=? AND kind=? AND instr(lower(body||id),lower(?))>0
      AND (state!='archived' OR ?='archived') AND (? IS NULL OR state=?)
      ORDER BY at DESC,id LIMIT 30 OFFSET ?`,
      kind,
      q,
      state ?? null,
      state ?? null,
      state ?? null,
      offset,
    ).all()
    return rows.results
  }
  async write(input: WriteRequest) {
    const { kind, id, base, action } = input
    if (kind === 'routes' && id !== 'site') throw new Problem('Use id site for publication routes')
    if (kind === 'post' && reservedPostIds.includes(id)) throw new Problem('Reserved publication slug')
    if (!this.can(kind, true)) throw new Problem('Unauthorized')
    const prev = await this.get(kind, id)
    if ((prev?.version ?? 0) !== base)
      throw new Problem('Version conflict. Read the current record first.')
    // Existing publications may already have a story called stories.
    if (kind === 'post' && id === 'stories' && !prev) throw new Problem('Reserved archive slug')
    const version = base + 1
    const state = nextState(action, prev, this.agent.role)
    const live = state === 'archived' ? null : state === 'live' ? version : (prev?.live ?? null)
    // A template or dataset can change while an agent is publishing a different record.
    // Check references in the same SQL statement as the revision insert.
    const requirements: string[] = []
    const args: (string | number)[] = []
    const requirePublished = (dependency: 'template' | 'dataset', target: string) => {
      requirements.push('EXISTS (SELECT 1 FROM published WHERE project=? AND kind=? AND id=?)')
      args.push(this.agent.project, dependency, target)
    }
    let body = prev?.body
    if (input.action === 'restore') {
      const past = await this.get(kind, id, input.version)
      if (!past) throw new Problem('No such revision')
      body = JSON.stringify(this.models[kind].parse(JSON.parse(past.body)))
    } else if (input.action === 'save' || input.action === 'patch') {
      body = JSON.stringify(this.models[kind].parse(input.body))
    }
    if (!body) throw new Problem('Missing record body')
    if (state === 'draft' && new TextEncoder().encode(body).length > maxRecordBytes)
      throw new Problem('Record exceeds 800 KB')
    // Check both sides of a slug claim within the write to serialize concurrent publications.
    if (kind === 'routes' && state !== 'archived') {
      const routes = this.models.routes.parse(JSON.parse(body))
      requirements.push(
        "NOT EXISTS (SELECT 1 FROM current_records WHERE project=? AND kind='post' AND id IN (?,?) AND state<>'archived')",
      )
      args.push(this.agent.project, routes.archive, routes.about)
      if (state === 'live' && routes.template) requirePublished('template', routes.template)
    }
    if (kind === 'post' && state !== 'archived') {
      requirements.push(
        "NOT EXISTS (SELECT 1 FROM published WHERE project=? AND kind='routes' AND id='site' AND ? IN (body->>'$.archive',body->>'$.about'))",
      )
      args.push(this.agent.project, id)
    }
    if (state === 'archived' && (kind === 'template' || kind === 'dataset')) {
      requirements.push(
        "NOT EXISTS (SELECT 1 FROM published WHERE project=? AND kind='post' AND json_extract(body,?)=?)",
      )
      args.push(this.agent.project, kind === 'dataset' ? '$.network' : '$.template', id)
      if (kind === 'template') {
        requirements.push(
          "NOT EXISTS (SELECT 1 FROM published WHERE project=? AND kind='routes' AND body->>'$.template'=?)",
        )
        args.push(this.agent.project, id)
      }
    } else if (state === 'live' && kind === 'post') {
      requirements.push(
        "NOT EXISTS (SELECT 1 FROM publication_schedule WHERE project=? AND id=? AND version=? AND status='scheduled')",
      )
      args.push(this.agent.project, id, base)
      const post = this.models.post.parse(JSON.parse(body))
      requirePublished('template', post.template)
      if (post.network) requirePublished('dataset', post.network)
    }
    // The compound primary key serializes competing writes to the same base.
    const guard = this.writeGuard()
    const result = await this.query(
      `INSERT OR IGNORE INTO journal (project,kind,id,version,state,live,body,actor,action)
       SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (
        SELECT 1 FROM editorial_assignments
        WHERE project=? AND kind=? AND id=? AND version=? AND expires>unixepoch() AND owner<>?
       ) AND ${[guard.sql, ...requirements].join(' AND ')}`,
      kind,
      id,
      version,
      state,
      live,
      body,
      this.agent.name,
      action,
      this.agent.project,
      kind,
      id,
      base,
      this.agent.name,
      ...guard.args,
      ...args,
    ).run()
    if (!result.meta.changes) {
      if (kind === 'routes' && state !== 'archived')
        throw new Problem(
          'Check for an existing post or page at either slug, an unpublished template, a version conflict or expired access.',
        )
      if (kind === 'post' && state !== 'archived') {
        if (state === 'live' && await this.query(
          "SELECT 1 FROM publication_schedule WHERE project=? AND id=? AND status='scheduled'", id,
        ).first()) throw new Problem('Ask the owner to cancel the scheduled publication first.')
        const current = await this.publicRecord('routes', 'site')
        const paths = current && this.models.routes.parse(JSON.parse(current.body))
        if (paths && [paths.archive, paths.about].includes(id))
          throw new Problem('Slug already used by a publication route')
      }
      const reason = !requirements.length
        ? ''
        : action === 'archive'
          ? ' A live article or the publication may still reference this record.'
          : ' Verify that the template and any dataset are published.'
      throw new Problem('Version conflict, active assignment or missing permission.' + reason)
    }
    return { kind, id, version, state, live }
  }
}
