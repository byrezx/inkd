import { Problem } from './store.ts'
import type { Language } from '../contracts/languages.ts'

// A deliberately small input grammar keeps translated blocks aligned.
// No HTML, scripts, remote includes or front matter are evaluated.
function split(source: string) {
  const [title, deck, ...chunks] = source
    .trim()
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n+/)
    .map((line) => line.trim())
  if (!/^# [^\n]+$/.test(title) || !deck || /^(#|>)/.test(deck) || !chunks.length)
    throw new Problem('Expected a # title, an introduction and body blocks separated by blank lines')
  if (chunks.length > 150) throw new Problem('Maximum 150 Markdown blocks')
  const blocks = chunks.map((chunk) => {
    if (/^## [^\n]+$/.test(chunk)) return { type: 'heading', value: chunk.slice(3) }
    if (chunk.split('\n').every((l) => l.startsWith('> ')))
      return { type: 'quote', value: chunk.replace(/^> /gm, '') }
    if (/^(#|>|```|~~~|---|!\[|<)/m.test(chunk))
      throw new Problem('Use ## headings, > quotes and paragraphs. Separate blocks with blank lines.')
    // A single line break inside a Markdown paragraph is only wrapping.
    return { type: 'text', value: chunk.replace(/[ \t]*\n[ \t]*/g, ' ') }
  })
  return { title: title.slice(2), deck, blocks }
}
export function parsePair(source: Partial<Record<Language, string>>, primary: Language) {
  const secondary = primary === 'en' ? 'fa' : 'en'
  const raw = source[primary]
  if (!raw) throw new Problem('Missing source.' + primary)
  const main = split(raw)
  const extra = source[secondary] === undefined ? undefined : split(source[secondary])
  if (extra && main.blocks.length !== extra.blocks.length)
    throw new Problem('The languages have different block counts')
  const pair = (text: string, translation?: string) =>
    translation === undefined ? { [primary]: text } : { [primary]: text, [secondary]: translation }
  const blocks = main.blocks.map(({ type, value }, i) => {
    const other = extra?.blocks[i]
    if (other && other.type !== type) throw new Problem('Block types differ at position ' + (i + 1))
    const copy = pair(value, other?.value)
    return type === 'heading' ? { type, label: copy } : { type, copy }
  })
  return { title: pair(main.title, extra?.title), deck: pair(main.deck, extra?.deck), blocks }
}
