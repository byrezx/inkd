import { settings } from '@publication'
import '@fontsource-variable/vazirmatn'
import '@fontsource-variable/manrope'
import '@fontsource/newsreader/latin-600.css'
import '@fontsource/newsreader/latin-400-italic.css'
import '../reader.css'
import '../editorial.css'
import '../longform.css'
import '../imprint.css'
import '../live.css'
import '../panorama.css'
import '../journal.css'
import '../search.css'
export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ path?: string[] }>
}) {
  const en = ((await params).path?.[0] ?? settings().language) === 'en'
  return (
    <html lang={en ? 'en' : 'fa'} dir={en ? 'ltr' : 'rtl'}>
      <body>{children}</body>
    </html>
  )
}
