import { marked } from 'marked'
import { parse, type DefaultTreeAdapterTypes as Tree } from 'parse5'
import { Problem } from './problem.ts'
import { formats, maxSourceBytes, type Format } from '../contracts/ingest.ts'
export { formats, maxSourceBytes, type Format }

// Turn untidy source material into plain article blocks. Nothing is executed, fetched or invented.
// Whatever cannot be represented is counted in the report, so an agent can tell the owner about it.
export type RawBlock =
  | { type: 'heading' | 'text' | 'quote'; value: string }
  | { type: 'list'; ordered: boolean; items: string[]; levels?: number[] }
  | { type: 'code'; code: string; language?: string }
  | { type: 'table'; columns: string[]; rows: string[][]; caption?: string }
  | { type: 'figure'; src: string; caption: string }
type Found = { title?: string; deck?: string; author?: string; date?: string; language?: string }
export type Ingested = Found & {
  blocks: RawBlock[]
  report: {
    format: Format
    blocks: Record<string, number>
    omitted: Record<string, number>
    detected: Found
    warnings: string[]
  }
}

const maxText = 14000
const maxRows = 500
const maxColumns = 24
const squash = (value: string) => value.replace(/[\s\u00a0]+/g, ' ').trim()

function safeCut(value: string, length: number) {
  const last = value.charCodeAt(length - 1)
  return last >= 0xd800 && last <= 0xdbff ? length - 1 : length
}

class Collector {
  blocks: RawBlock[] = []
  omitted: Record<string, number> = {}
  warnings = new Set<string>()
  constructor(private base?: string) {}
  // Relative addresses only make sense when the caller says where the page came from.
  address(value: string) {
    if (!value || value.startsWith('#')) return null
    try {
      const url = new URL(value, this.base)
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : null
    } catch {
      return null
    }
  }
  omit(what: string, count = 1) {
    this.omitted[what] = (this.omitted[what] ?? 0) + count
  }
  clip(value: string, length: number, what: string) {
    if (value.length <= length) return value
    const end = safeCut(value, length)
    this.omit(what, value.length - end)
    return value.slice(0, end)
  }
  prose(type: 'heading' | 'text' | 'quote', input: string) {
    let value = input.trim()
    while (value.length > maxText) {
      const end = value.lastIndexOf('. ', maxText)
      const cut = end > maxText / 2 ? end + 1 : safeCut(value, maxText)
      this.blocks.push({ type, value: value.slice(0, cut).trim() })
      value = value.slice(cut).trim()
    }
    if (value) this.blocks.push({ type, value })
  }
  list(ordered: boolean, input: { text: string; level: number }[], join = false) {
    const kept = input
      .map(({ text, level }) => ({
        text: this.clip(text.trim(), maxText, 'list characters'),
        level,
      }))
      .filter((i) => i.text)
    const items = kept.map((item) => item.text)
    const last = this.blocks.at(-1)
    if (kept.some(({ level }) => level > 6)) this.warnings.add('List indentation was limited to six levels.')
    if (
      join &&
      last?.type === 'list' &&
      last.ordered === ordered &&
      !last.levels &&
      last.items.length + items.length <= 2000
    ) {
      last.items.push(...items)
      return
    }
    for (let i = 0; i < kept.length; i += 2000) {
      const levels = kept.slice(i, i + 2000).map((item) => Math.min(item.level, 6))
      this.blocks.push({
        type: 'list',
        ordered,
        items: items.slice(i, i + 2000),
        ...(levels.some(Boolean) && { levels }),
      })
    }
  }
  code(source: string, language?: string) {
    const code = source.replace(/^\n+|\s+$/g, '')
    if (code)
      this.blocks.push({
        type: 'code',
        code: this.clip(code, 100000, 'characters of long code'),
        ...(language && { language: this.clip(language, 40, 'code language characters') }),
      })
  }
  table(rows: string[][], header: boolean, caption?: string) {
    const width = rows.reduce((n, row) => Math.max(n, row.length), 0)
    if (!width) return
    if (width > maxColumns) this.omit('table columns', width - maxColumns)
    const fit = (row: string[]) =>
      Array.from({ length: Math.min(width, maxColumns) }, (_, i) =>
        this.clip(row[i] ?? '', 2000, 'table cell characters'),
      )
    const columns = fit(header ? rows[0] : []).map((name, i) => name || 'Column ' + (i + 1))
    const body = rows.slice(header ? 1 : 0)
    if (body.length > maxRows) this.omit('table rows', body.length - maxRows)
    if (body.length)
      this.blocks.push({
        type: 'table',
        columns,
        rows: body.slice(0, maxRows).map(fit),
        ...(caption && { caption: this.clip(caption, 2000, 'caption characters') }),
      })
  }
}

type Element = Tree.Element
const isElement = (node: Tree.Node): node is Element => 'tagName' in node
const attribute = (node: Element, name: string) => node.attrs.find((a) => a.name === name)?.value
const children = (node: Tree.Node) => ('childNodes' in node ? node.childNodes : [])
function* walk(node: Tree.Node): Generator<Element> {
  for (const child of children(node)) {
    if (isElement(child)) yield child
    yield* walk(child)
  }
}
const rawText = (node: Tree.Node): string =>
  node.nodeName === '#text'
    ? (node as Tree.TextNode).value
    : node.nodeName === 'br'
      ? '\n'
      : children(node).map(rawText).join('')

const ignored = new Set(['script', 'style', 'noscript', 'template', 'head', 'link', 'meta', 'hr'])
const furniture = new Set([
  'nav',
  'footer',
  'form',
  'button',
  'input',
  'select',
  'textarea',
  'dialog',
  'menu',
])
const embedded = new Set(['iframe', 'video', 'audio', 'object', 'embed', 'canvas', 'svg'])
const containers = new Set(
  'address article blockquote body center details dd div dl dt fieldset figure h1 h2 h3 h4 h5 h6 header html li main ol p pre section summary table ul'.split(
    ' ',
  ),
)
const hiddenStyle =
  /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?![.\d])|opacity\s*:\s*0(?![.\d])/i

function fromHtml(source: string, out: Collector): Found {
  const document = parse(source)
  const meta = (...names: string[]) => {
    for (const name of names) {
      const tag = all.find(
        (e) =>
          e.tagName === 'meta' && (attribute(e, 'property') ?? attribute(e, 'name'))?.toLowerCase() === name,
      )
      const value = tag && squash(attribute(tag, 'content') ?? '')
      if (value) return value
    }
    return undefined
  }

  // Hidden text is a common carrier for injected instructions. A reader of the page never saw it.
  function skip(node: Element) {
    const { tagName: tag } = node
    if (ignored.has(tag) && tag !== 'head' && tag !== 'meta') {
      if (tag === 'script' || tag === 'style') out.omit(tag + ' elements')
      return true
    }
    if (
      attribute(node, 'hidden') !== undefined ||
      attribute(node, 'aria-hidden')?.trim().toLowerCase() === 'true' ||
      hiddenStyle.test(attribute(node, 'style') ?? '')
    ) {
      if (squash(rawText(node))) out.omit('hidden elements')
      return true
    }
    // Tutorials often put substantive examples in sidebars.
    if (
      tag === 'aside' &&
      ![...walk(node)].some((e) => ['pre', 'table', 'figure', 'blockquote'].includes(e.tagName))
    ) {
      out.omit('sidebars')
      return true
    }
    if (furniture.has(tag) || ['navigation', 'search', 'banner'].includes(attribute(node, 'role') ?? '')) {
      out.omit('navigation and controls')
      return true
    }
    if (embedded.has(tag)) {
      out.omit('embedded media')
      return true
    }
    // Such as "Not to be confused with" and "Main article" on a wiki.
    if (/(?:^|\s)hatnote(?:\s|$)/.test(attribute(node, 'class') ?? '')) {
      out.omit('links to related pages')
      return true
    }
    if (tag === 'sup' && [...walk(node)].some((e) => attribute(e, 'href')?.includes('#'))) {
      out.omit('footnote markers')
      return true
    }
    return false
  }
  // Filter once, before choosing a root or reading metadata, code, captions or table cells.
  function prune(node: Tree.Node) {
    if (!('childNodes' in node)) return
    node.childNodes = node.childNodes.filter((child) => !isElement(child) || !skip(child))
    for (const child of node.childNodes) prune(child)
  }
  prune(document)
  const all = [...walk(document)]
  function image(node: Element, caption = '') {
    const src = out.address(attribute(node, 'src') ?? '')
    const label = caption || squash(attribute(node, 'alt') ?? '')
    if (!label) return out.omit('images without a description')
    if (!src) return out.omit('images without an HTTPS address')
    out.blocks.push({ type: 'figure', src, caption: out.clip(label, maxText, 'caption characters') })
    out.warnings.add('Images still load from their original site. Check the rights, then upload copies.')
  }
  function inline(node: Tree.Node, images: Element[]): string {
    if (node.nodeName === '#text') return (node as Tree.TextNode).value.replace(/[\s\u00a0]+/g, ' ')
    if (!isElement(node) || ignored.has(node.tagName)) return ''
    if (node.tagName === 'br') return '\n'
    if (node.tagName === 'img') {
      images.push(node)
      return ''
    }
    const text = node.childNodes.map((child) => inline(child, images)).join('')
    if (node.tagName !== 'a') return containers.has(node.tagName) ? ' ' + text + ' ' : text
    const target = attribute(node, 'href') ?? ''
    const href = out.address(target)
    if (!href) {
      if (target && !target.startsWith('#')) out.omit('relative or non-HTTPS links')
      return text
    }
    const label = squash(text).replace(/[[\]]/g, '')
    return label && '[' + label + '](' + href.replaceAll('(', '%28').replaceAll(')', '%29') + ')'
  }
  const tidy = (value: string) =>
    value
      .replace(/ *\n */g, '\n')
      .replace(/ {2,}/g, ' ')
      .trim()
  function flat(node: Tree.Node) {
    const images: Element[] = []
    const value = tidy(inline(node, images))
    return { value, images }
  }
  function listItems(node: Element, level = 0): { text: string; level: number }[] {
    return node.childNodes.flatMap((child) => {
      if (!isElement(child)) return []
      const nested: ReturnType<typeof listItems> = []
      const own = child.childNodes.filter((part) => {
        if (!isElement(part) || !['ul', 'ol'].includes(part.tagName)) return true
        nested.push(...listItems(part, level + 1))
        return false
      })
      const images: Element[] = []
      const value = tidy(own.map((part) => inline(part, images)).join(''))
      images.forEach((img) => image(img))
      return [...(value ? [{ text: value.replaceAll('\n', ' '), level }] : []), ...nested]
    })
  }
  function table(node: Element) {
    const inner = [...walk(node)]
    // Only read direct rows. Walking into nested layout tables twice duplicates their text.
    const rows = node.childNodes
      .filter(isElement)
      .flatMap((child) =>
        child.tagName === 'tr'
          ? [child]
          : child.childNodes.filter(isElement).filter((e) => e.tagName === 'tr'),
      )
    const cells = rows.map((row) => row.childNodes.filter(isElement).filter((e) => /^t[dh]$/.test(e.tagName)))
    if (
      inner.some((e) => e.tagName === 'table') ||
      attribute(node, 'role') === 'presentation' ||
      cells.every((row) => row.length < 2)
    )
      return cells.flat().forEach((cell) => blocks(cell.childNodes))

    // Expand merged cells in place so values stay under the correct column headers.
    const span = (cell: Element, key: string) => Math.max(1, parseInt(attribute(cell, key) ?? '', 10) || 1)
    const carry = new Map<number, { through: number; value: string }>()
    const headers: string[][] = []
    const body: string[][] = []
    let width = 0
    for (const [index, row] of cells.entries()) {
      const values: string[] = []
      for (const [column, { through, value }] of carry) {
        if (index <= through) values[column] = value
        else carry.delete(column)
      }
      let col = 0
      let header = !body.length && row.some((cell) => cell.tagName === 'th')
      for (const cell of row) {
        while (values[col] !== undefined) col++
        const across = Math.min(1000, span(cell, 'colspan'))
        const down = span(cell, 'rowspan')
        if (across > 1 || down > 1) out.warnings.add('A table had merged cells. Compare it with the source.')
        const value = flat(cell).value.replaceAll('\n', ' ')
        if ((cell.tagName === 'td' && value) || attribute(cell, 'scope')?.startsWith('row')) header = false
        for (let k = col; k < Math.min(col + across, maxColumns); k++) {
          values[k] = value
          if (down > 1) carry.set(k, { through: index + down - 1, value })
        }
        col += across
      }
      width = Math.max(width, col, values.length)
      if (values.some(Boolean)) (header ? headers : body).push(values)
    }
    if (width > maxColumns) out.omit('table columns', width - maxColumns)
    const columns = Array.from({ length: Math.min(width, maxColumns) }, (_, i) =>
      [...new Set(headers.map((row) => row[i]).filter(Boolean))].join(' / '),
    )
    const caption = inner.find((e) => e.tagName === 'caption')
    out.table([columns, ...body], true, caption && flat(caption).value)
  }
  function blocks(nodes: Tree.Node[]) {
    let pending = ''
    let images: Element[] = []
    const flush = () => {
      for (const paragraph of tidy(pending).split(/\n{2,}/)) out.prose('text', paragraph)
      images.forEach((img) => image(img))
      pending = ''
      images = []
    }
    for (const node of nodes) {
      const wraps =
        isElement(node) &&
        (containers.has(node.tagName) || [...walk(node)].some((e) => containers.has(e.tagName)))
      if (!wraps) {
        pending += inline(node, images)
        continue
      }
      flush()
      if (ignored.has(node.tagName)) continue
      const { tagName: tag } = node
      if (/^h[1-6]$/.test(tag)) {
        out.prose('heading', squash(flat(node).value.replace(/\[([^\]]+)\]\(https:[^)]+\)/g, '$1')))
      } else if (tag === 'ul' || tag === 'ol') {
        out.list(tag === 'ol', listItems(node))
      } else if (tag === 'pre') {
        const code = node.childNodes.find(isElement)
        const language = (attribute(code ?? node, 'class') ?? '').match(/lang(?:uage)?-([\w+#-]+)/)?.[1]
        out.code(rawText(node), language)
      } else if (tag === 'blockquote') {
        out.prose('quote', flat(node).value)
      } else if (tag === 'table') {
        table(node)
      } else if (tag === 'dl') {
        const items: string[] = []
        for (const entry of [...walk(node)].filter((e) => e.tagName === 'dt' || e.tagName === 'dd')) {
          const { value } = flat(entry)
          if (entry.tagName === 'dt' || !items.length) items.push(value)
          else items.push(items.pop() + ': ' + value)
        }
        out.list(
          false,
          items.map((text) => ({ text, level: 0 })),
        )
      } else if (tag === 'figure') {
        const caption = [...walk(node)].find((e) => e.tagName === 'figcaption')
        const pictures = [...walk(node)].filter((e) => e.tagName === 'img')
        if (pictures.length) pictures.forEach((img) => image(img, caption && squash(rawText(caption))))
        else blocks(node.childNodes)
      } else blocks(node.childNodes)
    }
    flush()
  }

  const size = (node: Element) => rawText(node).length
  const root =
    all.find((e) => e.tagName === 'main' || attribute(e, 'role') === 'main') ??
    all.filter((e) => e.tagName === 'article').sort((a, b) => size(b) - size(a))[0] ??
    all.find((e) => e.tagName === 'body')!
  if (!root) throw new Problem('No readable content found')
  blocks(root.childNodes)
  const titleTag = all.find((e) => e.tagName === 'title')
  const heading = [...walk(root)].find((e) => e.tagName === 'h1' && squash(rawText(e)))
  const date = meta('article:published_time', 'date', 'dc.date', 'dcterms.date')?.match(
    /^\d{4}-\d{2}-\d{2}/,
  )?.[0]
  return {
    title:
      meta('og:title') ?? (heading && squash(rawText(heading))) ?? (titleTag && squash(rawText(titleTag))),
    deck: meta('og:description', 'description'),
    author: meta('author', 'article:author', 'dc.creator'),
    date,
    language: attribute(
      all.find((e) => e.tagName === 'html')!,
      'lang',
    )
      ?.slice(0, 2)
      .toLowerCase(),
  }
}

function fromMarkdown(source: string, out: Collector): Found {
  const front = source.match(/^---\n([\s\S]*?)\n---\n/)
  const fields: Record<string, string> = {}
  for (const line of front?.[1].split('\n') ?? []) {
    const [, key, value] = line.match(/^(\w+):\s*["']?(.*?)["']?\s*$/) ?? []
    if (key && value) fields[key.toLowerCase()] = value
  }
  // Markdown footnotes become plain numbered notes, so the text they hold is kept.
  const markdown = source.slice(front?.[0].length ?? 0)
  const notes = new Set(Array.from(markdown.matchAll(/^\[\^([^\]\s]+)\]:/gm), (match) => match[1]))
  const body = markdown.replace(/\[\^([^\]\s]+)\](:[ \t]*)?/g, (match, name, definition) =>
    notes.has(name) ? (definition ? '\n' : ' ') + '\\[' + name + '\\]' + (definition ? ' ' : '') : match,
  )
  const found = fromHtml(marked.parse(body, { async: false, gfm: true }), out)
  return {
    title: fields.title ?? found.title,
    deck: fields.description ?? fields.summary,
    author: fields.author,
    date: fields.date?.match(/^\d{4}-\d{2}-\d{2}/)?.[0],
  }
}

export function parseDelimited(source: string, delimiter: string, limit = Infinity) {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const endRow = () => {
    row.push(cell.trim())
    if (row.some(Boolean)) rows.push(row)
    row = []
    cell = ''
  }
  for (let i = 0; i < source.length && rows.length < limit; i++) {
    const char = source[i]
    if (quoted) {
      if (char !== '"') cell += char
      else if (source[i + 1] === '"') cell += source[++i]
      else quoted = false
    } else if (char === '"' && !cell.trim()) {
      quoted = true
      cell = ''
    } else if (char === delimiter) {
      row.push(cell.trim())
      cell = ''
    } else if (char === '\n') endRow()
    else cell += char
  }
  if (quoted && limit === Infinity)
    throw new Problem('Unclosed quote in delimited data. Check the source file.')
  if (rows.length < limit) endRow()
  return rows
}
function delimiter(source: string, explicit = false) {
  // Prefer consistent columns to a comma in an occasional label.
  const candidates = [',', '\t', ';'].map((mark) => ({ mark, rows: parseDelimited(source, mark, 6) }))
  for (const { mark, rows } of candidates) {
    if (rows.length < 2 || rows[0].length < 2 || rows.some((row) => row.length !== rows[0].length)) continue
    if (!explicit) {
      // Common prose also contains commas. Require more evidence for short inputs.
      if (
        mark === ',' &&
        (/^[^"\n]*, /.test(source.trimStart()) || (rows.length === 2 && !/["0-9]/.test(rows[1].join(''))))
      )
        continue
      if (rows[0].some((cell) => cell.length >= 60 || /[.!?]$/.test(cell))) continue
    }
    return mark
  }
  if (explicit) return candidates.find(({ rows }) => rows[0]?.length > 1)?.mark
  return undefined
}

function fromJson(source: string, out: Collector): Found {
  let data: unknown
  try {
    data = JSON.parse(source)
  } catch {
    throw new Problem('Invalid JSON. Supply a list of records.')
  }
  const records =
    Array.isArray(data) &&
    data.length > 0 &&
    data.every((row) => row && typeof row === 'object' && !Array.isArray(row))
      ? (data as Record<string, unknown>[])
      : null
  if (!records)
    throw new Problem(
      'JSON needs a list of records. Pick the relevant list or text out of it, then try again.',
    )
  const kept = records.slice(0, maxRows)
  const keys = new Set(kept.flatMap((row) => Object.keys(row)))
  const columns = [...keys].slice(0, maxColumns)
  if (keys.size > maxColumns) out.omit('table columns', keys.size - maxColumns)
  if (records.length > maxRows) out.omit('table rows', records.length - maxRows)
  const cell = (value: unknown) =>
    value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value)
  if (kept.some((row) => Object.values(row).some((value) => value && typeof value === 'object')))
    out.warnings.add('Nested JSON values are shown as raw JSON.')
  const rows = kept.map((row) => columns.map((key) => (Object.hasOwn(row, key) ? cell(row[key]) : '')))
  out.table([columns, ...rows], true)
  return {}
}

// A word broken at its hyphen, as in multi-⏎hazard, continues without a space.
const unwrap = (lines: string[]) =>
  lines.reduce(
    (text, line) =>
      text.trimEnd() + (/\p{L}-\s*$/u.test(text) && /^\s*\p{Ll}/u.test(line) ? '' : ' ') + line.trim(),
  )

function fromText(source: string, out: Collector): Found {
  const bullet = /^\s*(?:[-*•–]|\(?\d{1,3}[.)])\s+/
  const chunks = source.split(/\n[ \t]*\n+/).map((chunk) => chunk.split('\n').map((line) => line.trimEnd()))
  for (const raw of chunks) {
    const lines = raw.filter((line) => line.trim())
    if (!lines.length) continue
    // Bulletins and reports label a section on its own line, such as .MARINE... or SUMMARY:
    const label = lines[0].trim().match(/^\.?(\p{Lu}[^\p{Ll}]{2,78}?)(?:\.{3}|:)$/u)
    if (label) {
      out.prose('heading', squash(label[1]))
      lines.shift()
      raw.splice(0, raw.findIndex((line) => line.trim()) + 1)
      if (!lines.length) continue
    }
    if (!lines.some((line) => /[\p{L}\p{N}]/u.test(line))) {
      out.omit('separator lines', lines.length)
      continue
    }
    if (bullet.test(lines[0])) {
      const items: string[] = []
      for (const line of lines)
        if (bullet.test(line)) items.push(line.replace(bullet, ''))
        else items.push(unwrap([items.pop()!, line]))
      out.list(
        /^\s*\(?\d/.test(lines[0]),
        items.map((text) => ({ text, level: 0 })),
        true,
      )
      continue
    }
    // Columns lined up with spaces lose their meaning when wrapped.
    if (lines.length > 2 && lines.filter((line) => /\S {3,}\S/.test(line)).length > lines.length / 2) {
      out.code(raw.join('\n'))
      continue
    }
    // The last line of a paragraph can be any length.
    const full = lines.length > 1 ? lines.slice(0, -1) : lines
    const average = full.reduce((sum, line) => sum + line.length, 0) / full.length
    const short = lines.length === 1 && lines[0].trim().length <= 80 && !/[.!?,;:"”]$/.test(lines[0].trim())
    if (short) out.prose('heading', squash(lines[0]))
    // Long lines were wrapped by an editor. Short ones are deliberate, as in verse or a transcript.
    else out.prose('text', average > 45 ? squash(unwrap(lines)) : lines.map(squash).join('\n'))
  }
  return {}
}

function detect(source: string): Format {
  if (/^\s*[[{]/.test(source)) {
    try {
      JSON.parse(source)
      return 'json'
    } catch {}
  }
  if (/^\s*<(?:!doctype|\?xml|!--|[a-z][a-z0-9]*[\s>])/i.test(source)) return 'html'
  if (delimiter(source)) return 'csv'
  const strong = [/^#{1,6} \S/m, /^```/m, /^\|?[ :|-]*-{3,}[ :|-]*\|[ :|-]*$/m, /^---\n\w+:/]
  const weak = [/\[[^\]\n]+\]\(\S+\)/, /(?:^|\s)\*\*[^\s*]/m]
  return strong.some((sign) => sign.test(source)) || weak.every((sign) => sign.test(source))
    ? 'markdown'
    : 'text'
}

export function ingest(content: string, requested?: Format, address?: string): Ingested {
  if (new TextEncoder().encode(content).length > maxSourceBytes)
    throw new Problem('The source exceeds 900 KB. Split it into smaller sections.')
  const source = content.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n')
  if (
    /^(?:%PDF|PK\x03\x04|\{\\rtf)/.test(source) ||
    /[\x00-\x08\x0e-\x1a]|\ufffd{3}/.test(source.slice(0, 20000))
  )
    throw new Problem('This looks like a PDF, Word file or other binary. Extract its text first.')
  if (!source.trim()) throw new Problem('The source is empty')
  const format = requested ?? detect(source)
  if (!formats.includes(format)) throw new Problem('Unknown format. Use ' + formats.join(', ') + '.')
  const out = new Collector(address)
  let found: Found = {}
  if (format === 'html' || format === 'markdown') {
    try {
      found = format === 'html' ? fromHtml(source, out) : fromMarkdown(source, out)
    } catch (error) {
      if (error instanceof RangeError) throw new Problem('The markup is nested too deeply to read')
      throw error
    }
  }
  if (format === 'csv') {
    const rows = parseDelimited(source, delimiter(source, true) ?? ',')
    if (rows.some((row) => row.length !== rows[0].length))
      out.warnings.add('Rows have different lengths. Check the delimiter and missing cells.')
    out.table(rows, true)
  } else if (format === 'json') found = fromJson(source, out)
  else if (format === 'text') found = fromText(source, out)
  if (!out.blocks.length) throw new Problem('No readable content found')

  // The first heading is the title of most documents. Do not repeat it in the body.
  const first = out.blocks[0]
  const same = (a?: string, b?: string) => !!a && !!b && squash(a).toLowerCase() === squash(b).toLowerCase()
  if (format === 'text' && out.blocks.length === 1 && first.type === 'heading') first.type = 'text'
  if (
    first.type === 'heading' &&
    (!found.title || same(first.value, found.title) || found.title.startsWith(first.value + ' '))
  ) {
    found.title ??= first.value
    out.blocks.shift()
  }
  if (!out.blocks.length) throw new Problem('Only a title was found')
  for (const key of ['title', 'deck', 'author'] as const)
    if (found[key]) found[key] = out.clip(found[key], maxText, key + ' characters')
  const blocks: Record<string, number> = {}
  for (const { type } of out.blocks) blocks[type] = (blocks[type] ?? 0) + 1
  return {
    ...found,
    blocks: out.blocks,
    report: { format, blocks, omitted: out.omitted, detected: found, warnings: [...out.warnings] },
  }
}
