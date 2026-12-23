import { readFileSync, statSync } from 'node:fs'
import { extname } from 'node:path'
import { parseArgs } from 'node:util'
import { maxSourceBytes } from '../dist/contracts/ingest.js'
import { connect, connectOwner } from './client.mjs'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    title: { type: 'string' },
    deck: { type: 'string' },
    author: { type: 'string' },
    category: { type: 'string' },
    date: { type: 'string' },
    format: { type: 'string' },
    source: { type: 'string' },
    'source-name': { type: 'string' },
    template: { type: 'string' },
    cover: { type: 'string' },
    alt: { type: 'string' },
    preview: { type: 'boolean' },
    owner: { type: 'boolean' },
  },
})
const [id, file] = positionals
if (!id || !file || positionals.length > 2 || (values.owner && file === '-'))
  throw Error(
    'Use inkd ingest <slug> <file or -> [--title --deck --author --category --date --source --source-name --format --template --cover --alt --preview --owner]',
  )
if (file !== '-' && statSync(file).size > maxSourceBytes)
  throw Error('The file is over 900 KB. Split it into chapters or sections and ingest each one.')
const content = readFileSync(file === '-' ? 0 : file, 'utf8')
if (Buffer.byteLength(content) > maxSourceBytes)
  throw Error('The source exceeds 900 KB. Split it into smaller sections.')
const formats = {
  '.csv': 'csv',
  '.tsv': 'csv',
  '.json': 'json',
  '.md': 'markdown',
  '.markdown': 'markdown',
  '.html': 'html',
  '.htm': 'html',
}
const { client, call } = values.owner ? await connectOwner() : await connect()
try {
  const { languages } = await call('schema', { kind: 'post' })
  const local = (value) => value && { [languages.required[0]]: value }
  const result = await call('ingest', {
    id,
    content,
    title: local(values.title),
    deck: local(values.deck),
    author: local(values.author),
    category: local(values.category),
    sourceName: local(values['source-name']),
    alt: local(values.alt),
    date: values.date,
    format: values.format ?? formats[extname(file).toLowerCase()],
    source: values.source,
    template: values.template,
    cover: values.cover,
    preview: values.preview,
  })
  console.log(JSON.stringify(result, null, 2))
} finally {
  await client.close()
}
