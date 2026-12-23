import { publicationLanguages } from '../../contracts/languages'
import { env } from 'cloudflare:workers'
export function settings() {
  const config = env as unknown as {
    INKD_ORIGIN: string
    INKD_PUBLIC_URL: string
    INKD_PROJECT: string
    INKD_LANGUAGE: string
    INKD_SECONDARY_LANGUAGE: string
  }
  return {
    publicURL: config.INKD_PUBLIC_URL,
    origin: config.INKD_ORIGIN,
    project: config.INKD_PROJECT,
    ...publicationLanguages({
      INKD_LANGUAGE: config.INKD_LANGUAGE,
      INKD_SECONDARY_LANGUAGE: config.INKD_SECONDARY_LANGUAGE,
    }),
  }
}
