import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { contracts } from '../dist/contracts/model.js'
import { validate } from '../dist/src/validation.js'

const input = { kind: 'post', id: 'story', version: 1 }
function fixture(overrides) {
  const body = { ...JSON.parse(readFileSync('examples/journal/starter/hello-world.json')), ...overrides }
  return {
    agent: { project: 'news' }, languages: { language: 'en', secondary: 'fa' }, models: contracts.en.models,
    get: async () => ({ body: JSON.stringify(body), version: 1, state: 'draft' }),
    publicRecord: async (kind) => kind === 'template' ? {} : null,
  }
}
test('validation distinguishes missing dependencies and incomplete translations', async () => {
  const result = await validate(fixture({ network: 'missing' }), { ...input, assets: [] })
  assert.equal(result.errors, 2)
  assert.ok(result.warnings > 0)
  assert.ok(result.issues.some((i) => i.path.join('.') === 'title.fa'))
  assert.ok((await validate(fixture(), { ...input, assets: ['/relay.svg'] })).valid)
  assert.equal((await validate(fixture({ cover: '' }), input)).valid, false)
})
test('validation only checks managed objects, never arbitrary URLs', async (t) => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected external request'))
  const origin = 'https://news.example'
  const key = 'news/' + 'a'.repeat(64) + '.png'
  const bucket = { head: async (value) => { assert.equal(value, key); return null } }
  const media = { origin, bucket }
  const receipt = await validate(fixture({ cover: origin + '/media/' + key }), input, media)
  assert.equal(receipt.errors, 1)
  assert.ok((await validate(fixture({ cover: 'https://other.example/image.png' }), input, media)).valid)
})
