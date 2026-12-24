import { z } from 'zod'
import { id, kind } from '../contracts/model.ts'
import type { Path } from './fields.ts'
import { Problem, type Store } from './store.ts'

const revision = z.number().int().positive()
export const comparison = z.strictObject({
  kind, id,
  from: revision.optional().describe('Default to the live revision, or the preceding revision'),
  to: revision.optional().describe('Default to the current revision'),
  offset: z.number().int().nonnegative().optional(),
})

// This is a positional comparison for review, not a sequence of patches to replay.
export function compareBodies(left: unknown, right: unknown, offset = 0) {
  const changes: { op: string; path: Path; before?: unknown; after?: unknown; truncated?: boolean }[] = []
  let total = 0
  function visit(a: unknown, b: unknown, path: Path) {
    if (a === b) return
    if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
      const keys = new Set([...Object.keys(a), ...Object.keys(b)])
      for (const key of keys) {
        const get = (value: object) => Object.hasOwn(value, key) ? Reflect.get(value, key) : undefined
        visit(get(a), get(b), [...path, Array.isArray(a) ? Number(key) : key])
      }
      return
    }
    if (total++ < offset || changes.length >= 25) return
    let truncated = false
    const excerpt = (value: unknown) => {
      if (value === undefined) return undefined
      const text = typeof value === 'string' ? value : JSON.stringify(value)
      if (text.length <= 600) return value
      truncated = true
      return text.slice(0, 600).replace(/[\uD800-\uDBFF]$/, '') + '…'
    }
    changes.push({
      op: a === undefined ? 'insert' : b === undefined ? 'remove' : 'replace',
      path, before: excerpt(a), after: excerpt(b), truncated: truncated || undefined,
    })
  }
  visit(left, right, [])
  return { changes, total, next: offset + changes.length < total ? offset + changes.length : null }
}

export async function diff(store: Store, input: z.infer<typeof comparison>) {
  const { kind, id, offset } = input
  const to = await store.get(kind, id, input.to)
  if (!to) throw new Problem('Target revision not found')
  const from = input.from ?? (to.live && to.live !== to.version ? to.live : to.version - 1)
  const old = from ? await store.get(kind, id, from) : null
  if (from && !old) throw new Problem('Source revision not found')
  return {
    kind, id, from: from || null, to: to.version, fromState: old?.state ?? null, toState: to.state,
    ...compareBodies(old ? JSON.parse(old.body) : {}, JSON.parse(to.body), offset),
  }
}
