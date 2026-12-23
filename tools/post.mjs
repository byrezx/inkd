import { connect, connectOwner } from './client.mjs'
import { readFileSync } from 'node:fs'
const [, , tool, file, flag] = process.argv
if (!tool || !file || (flag && (flag !== '--owner' || file === '-')))
  throw Error(
    'Use npm run post -- <tool without inkd_> <arguments.json or -> [--owner]. Owner mode needs a file.',
  )
const input = JSON.parse(readFileSync(file === '-' ? 0 : file, 'utf8'))
const { client, call } = flag === '--owner' ? await connectOwner() : await connect()
try {
  console.log(JSON.stringify(await call(tool, input), null, 2))
} finally {
  await client.close()
}
