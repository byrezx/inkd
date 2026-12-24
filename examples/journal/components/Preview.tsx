'use client'
import { useEffect, useRef, useState } from 'react'
import { Eye, LockKeyhole, X } from 'lucide-react'
import type { Lang, SiteRoutes } from '../../../contracts/model'
import type { Edition } from '../reader'
import { Reader } from './Reader'

type Snapshot = Edition & { version: number; routes: SiteRoutes }

async function openPreview(fragment: string, lang: Lang): Promise<Snapshot> {
  const match = /^#(\d{1,5})\/([a-zA-Z0-9_-]{43})$/.exec(fragment)
  if (!match || window.top !== window.self || !['localhost', '127.0.0.1'].includes(location.hostname))
    throw Error()
  const response = await fetch('http://127.0.0.1:' + match[1] + '/' + match[2], {
    cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw Error()
  const data = await response.json() as Record<string, unknown>
  const { contracts, id } = await import('../../../contracts/model')
  const { models } = contracts[lang]
  if (typeof data.version !== 'number' || !Number.isSafeInteger(data.version) || data.version < 1) throw Error()
  return {
    slug: id.parse(data.slug),
    version: data.version,
    routes: models.routes.parse(data.routes),
    post: models.post.parse(data.post) as Edition['post'],
    theme: models.template.parse(data.theme) as Edition['theme'],
    network: data.network ? models.dataset.parse(data.network) as Edition['network'] : null,
  }
}

export function Preview({ lang }: { lang: Lang }) {
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [state, setState] = useState<'loading' | 'failed' | 'closed'>('loading')
  const started = useRef(false)
  const fa = lang === 'fa'
  const label = fa ? 'پیش‌نمایش خصوصی' : 'Private preview'
  useEffect(() => {
    if (started.current) return
    started.current = true
    const fragment = location.hash
    history.replaceState(null, '', location.pathname)
    openPreview(fragment, lang).then(setSnapshot, () => setState('failed'))
  }, [lang])
  if (!snapshot) return (
    <main className="previewLanding">
      <LockKeyhole size={29} strokeWidth={1.6} />
      <h1>{label}</h1>
      <p role="status">{state === 'loading' ? (fa ? 'در حال بارگذاری…' : 'Opening the selected revision…')
        : state === 'closed' ? (fa ? 'پیش‌نمایش بسته شد.' : 'Preview closed.')
        : (fa ? 'پیوند در دسترس نیست. دوباره از ترمینال پیش‌نمایش بسازید.'
          : 'This link is unavailable. Run inkd preview again and open the new link on this computer.')}</p>
    </main>
  )
  return <>
    <Reader {...snapshot} lang={lang} posts={[]} archive={false} about={false} live={false}
      bilingual={false} preview />
    <aside className="previewBadge">
      <Eye size={16} /> {label} · v{snapshot.version}
      <button aria-label={fa ? 'بستن' : 'Close preview'} onClick={() => {
        setSnapshot(undefined)
        setState('closed')
      }}><X size={17} /></button>
    </aside>
  </>
}
