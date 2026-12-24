import test from 'node:test'
import assert from 'node:assert/strict'
import { compareBodies, diff } from '../dist/src/diff.js'

test('diff distinguishes insertions, removals and null, including nested content', () => {
  const { changes } = compareBodies({ n: null, items: ['a'] }, { items: ['b', null] })
  assert.deepEqual(changes.map(({ op, path }) => [op, path]), [
    ['remove', ['n']], ['replace', ['items', 0]], ['insert', ['items', 1]],
  ])
  assert.equal(changes[0].before, null)
  assert.equal(compareBodies({ a: 1, b: 2 }, { b: 2, a: 1 }).total, 0)
})

test('diff pages long reviews and marks excerpts', () => {
  const items = Array(28).fill('a'.repeat(700))
  const page = compareBodies([], items)
  assert.equal(page.total, 28)
  assert.equal(page.next, 25)
  assert.equal(page.changes[0].truncated, true)
  assert.equal(compareBodies([], items, 25).changes.length, 3)
})

test('diff selects the published base and fails closed for missing revisions', async () => {
  const get = async (_, id, version = 5) => [1, 5].includes(version)
    ? { version, live: 1, body: JSON.stringify({ id, version }) } : null
  const input = { kind: 'post', id: 'story' }
  assert.equal((await diff({ get }, input)).from, 1)
  await assert.rejects(diff({ get }, { ...input, from: 3 }), /Source revision/)
  await assert.rejects(diff({ get }, { ...input, to: 4 }), /Target revision/)
})
