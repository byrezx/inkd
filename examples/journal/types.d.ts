/// <reference types="vinext/types" />
declare module '@publication' {
  export function settings(): {
    publicURL?: string
    origin: string
    project: string
    language: 'en' | 'fa'
    secondary?: 'en' | 'fa'
    languages: ('en' | 'fa')[]
  }
}
