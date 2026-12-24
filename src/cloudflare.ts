import { bindings, defineConfig, defineWorker, triggers } from 'cf/config'
import { settings, type InkdConfig } from './config.ts'

/** Build the Worker definition for cloudflare.config.ts from the project's inkd.config.ts. */
export function cloudflare(config: InkdConfig) {
  const env = { ...settings(config, 'cloudflare'), ...process.env }
  return defineConfig({
    worker: defineWorker({
      name: env.INKD_ENGINE_NAME!,
      entrypoint: 'inkd-cms/worker',
      compatibilityDate: '2026-12-17',
      compatibilityFlags: ['nodejs_compat'],
      triggers: [triggers.scheduled({ schedule: '* * * * *' })],
      env: {
        INKD_LANGUAGE: bindings.text(env.INKD_LANGUAGE),
        INKD_SECONDARY_LANGUAGE: bindings.text(env.INKD_SECONDARY_LANGUAGE ?? ''),
        DB: bindings.d1({ name: env.INKD_DATABASE_NAME!, id: env.INKD_DATABASE_ID! }),
        ...(env.INKD_MEDIA_BUCKET ? { MEDIA: bindings.r2({ name: env.INKD_MEDIA_BUCKET }) } : {}),
        INKD_ACCESS: bindings.secret(),
      },
    }),
  })
}
