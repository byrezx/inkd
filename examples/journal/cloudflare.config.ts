import { bindings, defineConfig, defineWorker } from 'cf/config'

export default defineConfig({
  worker: defineWorker({
    name: process.env.INKD_SITE_NAME || 'inkd-site',
    entrypoint: 'vinext/server/fetch-handler',
    compatibilityDate: '2026-12-17',
    assets: {
      htmlHandling: 'none',
      notFoundHandling: 'none',
      runWorkerFirst: [
        '/*',
        '!/_next/static/*',
        '!/*/_next/static/*',
        '!/icon.svg',
        '!/inkd.svg',
        '!/ridge.webp',
        '!/relay.svg',
        '!/swallow.webp',
      ],
    },
    env: {
      INKD_LANGUAGE: bindings.text(process.env.INKD_LANGUAGE ?? 'en'),
      INKD_SECONDARY_LANGUAGE: bindings.text(process.env.INKD_SECONDARY_LANGUAGE ?? ''),

      INKD_PROJECT: bindings.text(process.env.INKD_PROJECT ?? 'journal'),
      INKD_PUBLIC_URL: bindings.text(process.env.INKD_PUBLIC_URL ?? ''),
      ASSETS: bindings.assets(),
      INKD_ORIGIN: bindings.text(process.env.INKD_ORIGIN ?? 'http://127.0.0.1:8791'),
    },
  }),
})
