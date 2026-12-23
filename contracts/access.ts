import { z } from 'zod'
import { id } from './model.ts'

export const digest = z.string().regex(/^[0-9a-f]{64}$/)
export const configSchema = z.strictObject({
  project: id,
  origin: z.string().refine((value) => {
    try {
      const u = new URL(value)
      return (
        u.origin === value &&
        (u.protocol === 'https:' || (u.protocol === 'http:' && u.hostname === 'localhost'))
      )
    } catch {
      return false
    }
  }),
  setupHash: digest,
  recoveryHash: digest,
  setupExpires: z.number().int(),
})
export type AccessConfig = z.infer<typeof configSchema>
