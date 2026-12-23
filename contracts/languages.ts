export type Language = 'en' | 'fa'
export type LanguageConfig = {
  INKD_LANGUAGE?: string
  INKD_SECONDARY_LANGUAGE?: string
}

function supported(value: string): Language {
  if (value === 'fa' || value === 'en') return value
  throw Error('Inkd supports en (English) and fa (Persian).')
}

export function publicationLanguages({ INKD_LANGUAGE, INKD_SECONDARY_LANGUAGE }: LanguageConfig = {}) {
  const language = supported(INKD_LANGUAGE || 'en')
  const secondary = INKD_SECONDARY_LANGUAGE ? supported(INKD_SECONDARY_LANGUAGE) : undefined
  if (language === secondary) throw Error('Choose two different languages, or omit the second language.')
  return { language, secondary, languages: secondary ? [language, secondary] : [language] }
}
export type Languages = ReturnType<typeof publicationLanguages>
