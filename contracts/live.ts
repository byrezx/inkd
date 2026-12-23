import type { Language } from './languages.ts'
import { z } from 'zod'
import { id, translated, type EditionFields, type Theme } from './model.ts'
function createStreams(primary: Language) {
  const localized = (chars: number) => translated(z.string().trim().min(1).max(chars), primary)
  const url = z.url({ protocol: /^https$/ }).max(1600)
  const image = z.strictObject({ src: url, alt: localized(350) })
  const streamHeader = z.strictObject({
    title: localized(155),
    description: localized(640),
    topic: localized(52),
    template: id.optional(),
    cover: image.optional(),
    illustration: z.enum(['signal', 'observatory']).optional(),
  })
  const streamUpdate = z.strictObject({
    title: localized(205),
    text: localized(4500),
    key: z.boolean().optional(),
    byline: z.union([localized(90), z.array(localized(90)).min(1).max(20)]).optional(),
    source: z.strictObject({ url, label: localized(120) }).optional(),
    image: image.optional(),
    correction: localized(500).optional(),
  })
  return { streamHeader, streamUpdate }
}
export const streams = { en: createStreams('en'), fa: createStreams('fa') }
const { streamUpdate, streamHeader } = streams.en
export type StoredHead = z.infer<typeof streamHeader> & {
  id: string
  state: 'open' | 'closed' | 'hidden'
  version: number
  started: string
  updated: string
  cursor: number
  count: number
}
export type StoredDispatch = z.infer<typeof streamUpdate> & {
  id: string
  version: number
  at: string
  edited: string
  position: number
}
export type StoredEdition = { head: StoredHead; items: StoredDispatch[]; before: number | null }
export type StreamHead = EditionFields<StoredHead>
export type Dispatch = EditionFields<StoredDispatch>
export type LiveEdition = EditionFields<StoredEdition>
export type Identity = Pick<Theme, 'brand' | 'mark'> &
  Partial<Pick<Theme, 'design' | 'accent' | 'paper' | 'ink'>>
