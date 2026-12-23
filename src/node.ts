import { serve } from '@hono/node-server'
import { createEngine } from './engine.ts'

const engine = createEngine({
  data: process.env.INKD_DATA,
  access: process.env.INKD_ACCESS,
  language: process.env.INKD_LANGUAGE,
  secondaryLanguage: process.env.INKD_SECONDARY_LANGUAGE,
})
const server = serve(
  {
    hostname: process.env.HOST || '127.0.0.1',
    port: Number(process.env.INKD_ENGINE_PORT || process.env.PORT || 8791),
    fetch: (request) => engine.fetch(request),
  },
  ({ port }) => console.log('Inkd engine listening on http://localhost:' + port + '/admin'),
)
for (const signal of ['SIGTERM', 'SIGINT'])
  process.once(signal, () => server.close(() => engine.close()))
