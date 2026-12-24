import { bindings, defineConfig, defineWorker, triggers } from 'cf/config'
export default defineConfig({
  worker: defineWorker({
    name: process.env.INKD_ENGINE_NAME || 'inkd-engine',
    entrypoint: './src/worker.ts',
    compatibilityDate: '2026-12-17',
    compatibilityFlags: ['nodejs_compat'],
    triggers: [triggers.scheduled({ schedule: '* * * * *' })],
    env: {
      INKD_LANGUAGE: bindings.text(process.env.INKD_LANGUAGE ?? 'en'),
      INKD_SECONDARY_LANGUAGE: bindings.text(process.env.INKD_SECONDARY_LANGUAGE ?? ''),
      DB: bindings.d1({
        name: process.env.INKD_DATABASE_NAME || 'inkd',
        id: process.env.INKD_DATABASE_ID || '00000000-0000-4000-8000-000000000001',
      }),
      ...(process.env.INKD_MEDIA_BUCKET
        ? { MEDIA: bindings.r2({ name: process.env.INKD_MEDIA_BUCKET }) }
        : {}),
      INKD_ACCESS: bindings.secret(),
    },
  }),
})
