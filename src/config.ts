import { homedir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { id } from '../contracts/model.ts'

const language = z.enum(['en', 'fa'])
export const projectConfig = z
  .strictObject({
    project: id.default('journal'),
    language: language.default('en'),
    secondaryLanguage: language.optional(),
    port: z.number().int().min(1).max(65535).default(8791),
    data: z.string().min(1).default('.data'),
    cloudflare: z
      .strictObject({
        worker: z.string().min(1).default('inkd-engine'),
        origin: z
          .url({ protocol: /^https$/ })
          .refine(
            (value) => URL.canParse(value) && new URL(value).origin === value,
            'Use the exact HTTPS origin without a path, credentials or trailing slash',
          ),
        database: z.strictObject({ name: z.string().min(1).default('inkd'), id: z.uuid() }),
        images: z.string().min(1).optional().describe('R2 bucket name'),
        secretsFile: z.string().min(1).optional(),
      })
      .optional(),
  })
  .refine((config) => config.language !== config.secondaryLanguage, {
    path: ['secondaryLanguage'],
    message: 'Choose a different language or omit secondaryLanguage',
  })
export type InkdConfig = z.input<typeof projectConfig>

/** Typed helper for inkd.config.ts. */
export const defineConfig = (config: InkdConfig) => config

/** Settings the commands and the engine read. Existing environment variables win. */
export function settings(input: unknown, target: 'local' | 'cloudflare' = 'local') {
  const config = projectConfig.parse(input)
  const { cloudflare } = config
  if (target === 'cloudflare' && !cloudflare) throw Error('Add a cloudflare section to inkd.config.ts first')
  const secrets = cloudflare?.secretsFile ?? join('~/.config/inkd', cloudflare?.worker ?? '', 'worker.json')
  return {
    INKD_PROJECT: config.project,
    INKD_LANGUAGE: config.language,
    INKD_SECONDARY_LANGUAGE: config.secondaryLanguage,
    INKD_DATA: config.data,
    INKD_ENGINE_PORT: String(config.port),
    PORT: String(config.port),
    ...(target === 'cloudflare' && cloudflare
      ? {
          INKD_ENGINE_NAME: cloudflare.worker,
          INKD_ADMIN_ORIGIN: cloudflare.origin,
          INKD_ENDPOINT: cloudflare.origin + '/mcp',
          INKD_DATABASE_NAME: cloudflare.database.name,
          INKD_DATABASE_ID: cloudflare.database.id,
          INKD_MEDIA_BUCKET: cloudflare.images,
          INKD_SECRETS_FILE: secrets.replace(/^~(?=\/)/, homedir()),
        }
      : {}),
  }
}
