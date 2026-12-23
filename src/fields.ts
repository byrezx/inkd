import { z } from 'zod'
import { Problem } from './store.ts'
export const fieldPath = z
  .array(z.union([z.string().min(1).max(120), z.number().int().nonnegative()]))
  .max(12)
export type Path = z.infer<typeof fieldPath>
export const patch = z.strictObject({
  op: z.enum(['replace', 'insert', 'remove']),
  path: fieldPath.min(1),
  value: z.unknown().optional(),
})
function validBranch(node: unknown, segment: Path[number]): node is Record<string, unknown> {
  return (
    node !== null &&
    typeof node === 'object' &&
    (Array.isArray(node)
      ? typeof segment === 'number'
      : typeof segment === 'string' && !['__proto__', 'prototype', 'constructor'].includes(segment))
  )
}
export function at(root: unknown, path: Path): unknown {
  let current = root
  for (const segment of path) {
    if (!validBranch(current, segment) || !Object.hasOwn(current, segment))
      throw new Problem('Unknown field')
    current = current[segment]
  }
  return current
}
export function apply(root: unknown, changes: z.infer<typeof patch>[]) {
  for (const change of changes) {
    const { op, path, value } = change
    const parent = at(root, path.slice(0, -1)),
      key = path.at(-1)!
    if (!validBranch(parent, key)) throw new Problem('Invalid path')
    if (op !== 'remove' && value === undefined) throw new Problem('Value required')
    if (op !== 'insert' && !Object.hasOwn(parent, key)) throw new Problem('Unknown field')
    if (op === 'insert') {
      if (Array.isArray(parent) && typeof key === 'number' && key <= parent.length)
        parent.splice(key, 0, value)
      else if (!Array.isArray(parent) && !Object.hasOwn(parent, key)) parent[key] = value
      else throw new Problem('Invalid insertion')
    } else if (op === 'replace') parent[key] = value
    else if (Array.isArray(parent) && typeof key === 'number') parent.splice(key, 1)
    else delete parent[key]
  }
  return root
}
