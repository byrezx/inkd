import { serve } from '@hono/node-server'
import { createEngine } from './engine.ts'

const engine = createEngine({
  data: process.env.INKD_DATA,
  access: process.env.INKD_ACCESS,
  language: process.env.INKD_LANGUAGE,
  secondaryLanguage: process.env.INKD_SECONDARY_LANGUAGE,
})
async function tick() {
  try {
    const { blocked } = await engine.runScheduled()
    if (blocked) console.warn('Blocked scheduled posts:', blocked, 'Check inkd_schedules.')
  } catch {
    console.error('Scheduled delivery failed. Check the database and migrations.')
  }
}
const timer = setInterval(tick, 30000)
timer.unref()
const server = serve(
  {
    hostname: process.env.HOST || '127.0.0.1',
    port: Number(process.env.INKD_ENGINE_PORT || process.env.PORT || 8791),
    fetch: (request) => engine.fetch(request),
  },
  ({ port }) => {
    console.log('Inkd engine listening on http://localhost:' + port + '/admin')
    void tick()
  },
)
for (const signal of ['SIGTERM', 'SIGINT'])
  process.once(signal, () => {
    clearInterval(timer)
    server.close(() => engine.close())
  })
