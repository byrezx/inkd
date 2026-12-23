import { createHash } from 'node:crypto'
import { createReadStream, openSync, closeSync, writeFileSync, unlinkSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { connectOwner } from './client.mjs'

const [command, file, ...flags] = process.argv.slice(2)
const apply = flags.includes('--apply')
const extend = flags.includes('--extend')
if (
  !file?.endsWith('.inkd.jsonl') ||
  !['export', 'import'].includes(command) ||
  flags.some((f) => !['--apply', '--extend'].includes(f)) ||
  (command === 'export' && flags.length) ||
  (extend && !apply)
) {
  console.error(
    'Use npm run export -- site.inkd.jsonl or npm run import -- site.inkd.jsonl [--apply [--extend]]',
  )
  process.exit(2)
}

async function save(call) {
  const output = openSync(file, 'wx', 0o600)
  const hash = createHash('sha256')
  function write(data) {
    const line = JSON.stringify(data) + '\n'
    hash.update(line)
    writeFileSync(output, line)
  }
  let complete = false
  try {
    let cursor,
      total,
      count = 0
    do {
      const page = await call('export', cursor ? { cursor } : {})
      if (!cursor) {
        total = page.total
        write({ format: page.format, languages: page.languages, total })
      }
      if (page.rows.length) write(page.rows)
      count += page.rows.length
      cursor = page.next
    } while (cursor)
    if (count !== total) throw Error('Export interrupted. Retry with a fresh snapshot.')
    writeFileSync(output, JSON.stringify({ sha256: hash.digest('hex') }) + '\n')
    complete = true
    console.log('Saved', count, 'private revisions to', file)
  } finally {
    closeSync(output)
    if (!complete) unlinkSync(file)
  }
}

async function readArchive(consume) {
  const input = createReadStream(file)
  const hash = createHash('sha256')
  let header,
    checksum,
    offset = 0
  try {
    for await (const line of createInterface({ input, crlfDelay: Infinity })) {
      if (checksum !== undefined) throw Error('Unexpected content after archive checksum')
      let data
      try {
        data = JSON.parse(line)
      } catch {
        throw Error('Invalid archive JSON')
      }
      if (!header) {
        if (
          data?.format !== 'inkd/1' ||
          !Array.isArray(data.languages) ||
          !Number.isSafeInteger(data.total)
        )
          throw Error('Invalid Inkd archive')
        header = { format: data.format, languages: data.languages, total: data.total }
      } else if (Array.isArray(data)) {
        if (consume) await consume(offset, data)
        offset += data.length
      } else {
        if (typeof data?.sha256 !== 'string') throw Error('Invalid archive footer')
        checksum = data.sha256
        continue
      }
      hash.update(line + '\n')
    }
  } finally {
    input.destroy()
  }
  if (!header || offset !== header.total || checksum !== hash.digest('hex'))
    throw Error('Incomplete or modified archive. Check the original export.')
  return { ...header, checksum }
}

async function load(call, archive) {
  if (!archive.total) return console.log('Empty export. No changes.')
  const { checksum, ...header } = archive
  const { batch } = await call('import', { action: 'start', ...header })
  let applied = false
  try {
    const verified = await readArchive((offset, rows) =>
      call('import', { action: 'stage', batch, offset, rows }),
    )
    if (verified.checksum !== checksum) throw Error('File changed during import')
    const plan = await call('import', { action: 'preview', batch })
    const { additions, extensions, unchanged, conflicts, conflictKeys, expected } = plan
    console.log('Revisions', { additions, extensions, unchanged, conflicts })
    if (plan.changes.length) {
      console.log('Changed records and stream headers (up to 20)')
      console.table(plan.changes)
    }
    if (conflicts) {
      console.error('Conflicting records', conflictKeys)
      throw Error('Import blocked. No revisions changed.')
    }
    if (!apply || !additions) {
      console.log(
        additions
          ? 'Preview only. Review before using --apply' + (extensions ? ' --extend' : '') + '.'
          : 'No changes needed.',
      )
      return
    }
    if (extensions && !extend)
      throw Error('Review the existing histories before using --apply --extend.')
    const result = await call('import', { action: 'apply', batch, expected, confirm: 'IMPORT', extend })
    applied = true
    console.log('Imported', result.imported, 'revisions.')
  } finally {
    if (!applied)
      await call('import', { action: 'cancel', batch }).catch(() =>
        console.error('Staging cleanup pending. The batch expires in one hour.'),
      )
  }
}

try {
  const archive = command === 'import' ? await readArchive() : null
  const { client, call } = await connectOwner()
  try {
    if (archive) await load(call, archive)
    else await save(call)
  } finally {
    await client.close()
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
