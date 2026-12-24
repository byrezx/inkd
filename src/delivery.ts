import type { Database } from './database.ts'

// Select a bounded batch and recheck authorization, revision and dependencies inside the same write.
// The scheduled_delivery trigger records the public version before this statement commits.
export async function deliver(db: Database, project: string) {
  const result = await db.prepare(
    `UPDATE publication_schedule AS s SET updated=unixepoch(), status=CASE
       WHEN status='proposed' THEN 'expired'
       WHEN EXISTS (SELECT 1 FROM ready_posts p
         WHERE p.project=s.project AND p.id=s.id AND p.version=s.version) THEN 'published'
       ELSE 'blocked' END
     WHERE seq IN (
       SELECT seq FROM publication_schedule WHERE project=? AND status IN ('scheduled','proposed')
         AND due<=unixepoch() ORDER BY due,seq LIMIT 25
     ) RETURNING status`,
  ).bind(project).all<{ status: string }>()
  const count = (status: string) => result.results.filter(row => row.status === status).length
  return { published: count('published'), blocked: count('blocked'), expired: count('expired') }
}
