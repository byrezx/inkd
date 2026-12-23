import { z } from 'zod'
import { Problem } from './store.ts'

// Every successful tool has an output schema, machine data and a matching text rendition.
const row = z.record(z.string(), z.unknown())
export const recordOutput = z.strictObject({ data: row })
export const listOutput = z.strictObject({ data: z.array(row) })

export function guarded<T>(run: (input: T) => unknown, fallback = 'Request failed') {
  return async (input: T) => {
    try {
      const data = await run(input)
      if (!data || typeof data !== 'object') throw new Error('Missing tool result')
      const structuredContent = { data }
      return {
        structuredContent,
        content: [{ type: 'text' as const, text: JSON.stringify(structuredContent) }],
      }
    } catch (error) {
      const message =
        error instanceof Problem
          ? error.message
          : error instanceof z.ZodError
            ? error.issues
                .slice(0, 8)
                .map((i) => i.path.join('.') + ' ' + i.message)
                .join('\n')
            : fallback
      return { isError: true as const, content: [{ type: 'text' as const, text: message }] }
    }
  }
}
