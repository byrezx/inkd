import { readFileSync } from 'node:fs'
import { connect } from './client.mjs'
const [id, main, translation, template] = process.argv.slice(2)
if (!id || !main)
  throw Error('Expected a slug, primary file, optional translation (or -) and optional template ID')
const { client, call } = await connect()
try {
  const { languages } = await call('schema', { kind: 'post' })
  const [primary] = languages.required
  const [secondary] = languages.optional
  const source = { [primary]: readFileSync(main, 'utf8') }
  if (translation && translation !== '-') {
    if (!secondary)
      throw Error('This publication has no secondary language. Pass the primary file only.')
    source[secondary] = readFileSync(translation, 'utf8')
  }
  console.log(await call('markdown', { id, source, template }))
} finally {
  await client.close()
}
