import type { LiveEdition, StreamHead } from '../contracts/live.ts'
import type { Network, PublicRoutes, Story, Theme } from '../contracts/model.ts'

export type Edition = {
  slug: string
  post: Story
  theme: Theme
  network: Network | null
  updated: string
}
export type Listing = Pick<
  Story,
  'title' | 'date' | 'category' | 'cover' | 'minutes' | 'deck' | 'summary' | 'author' | 'page'
> & { id: string; updated: string }
export type ReaderOptions = {
  /** CMS address without a path, for example https://cms.example.com */
  origin: string
  project?: string
  /** Extra fetch options, such as Next.js revalidation settings. */
  init?: RequestInit | (RequestInit & Record<string, unknown>)
}

// Keep the reader usable in browsers without loading the validation or server modules.
function segment(value: string) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(value))
    throw Error('Invalid Inkd identifier')
  return value
}

/** Read published content from any frontend. Needs no token and never sees drafts. */
export function createReader({ origin, project = 'journal', init }: ReaderOptions) {
  const base = new URL('/v1/' + segment(project) + '/', origin)
  async function request<T>(path: string, query: Record<string, string | number | undefined> = {}) {
    const url = new URL(path, base)
    for (const [key, value] of Object.entries(query)) if (value) url.searchParams.set(key, String(value))
    const response = await fetch(url, init)
    if (response.status === 404) return null
    if (!response.ok) throw Error('Inkd request failed with status ' + response.status)
    return (await response.json()) as T
  }
  return {
    /** Up to 100 published articles, newest first. Set pages for standalone pages instead. */
    posts: async (options: { search?: string; offset?: number; pages?: boolean } = {}) =>
      (await request<Listing[]>('posts', { ...options, pages: options.pages ? 1 : undefined })) ?? [],
    post: (id: string) => request<Edition>('posts/' + segment(id)),
    routes: () => request<PublicRoutes>('routes'),
    streams: async (offset?: number) => (await request<StreamHead[]>('streams', { offset })) ?? [],
    stream: (id: string, before?: number) => request<LiveEdition>('streams/' + segment(id), { before }),
  }
}
