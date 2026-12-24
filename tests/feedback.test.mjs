import assert from 'node:assert/strict'
import test from 'node:test'
import { newsroom } from './newsroom.mjs'

test('feedback stays private, keeps the live pointer and returns review to draft atomically', async (t) => {
  const { editor, publisher, reader, key, edit, transition, publicPost } = await newsroom(t)
  await edit(1)
  await transition(2, 'submit')
  const input = { ...key, base: 3, note: 'Check the headline', path: ['title', 'en'] }
  await assert.rejects(reader('comment', input))
  await assert.rejects(editor('request_changes', input))
  await assert.rejects(editor('comment', { ...input, path: ['missing'] }), /Unknown field/)
  assert.equal((await editor('comment', input)).version, 3)
  const result = await publisher('request_changes', input)
  assert.deepEqual(result, { ...key, version: 4, state: 'draft', live: 1 })
  await assert.rejects(publisher('request_changes', input), /Version conflict/)
  const notes = await reader('comments', { ...key, version: 3 })
  assert.deepEqual(notes.map(n => n.action), ['request_changes', 'comment'])
  assert.deepEqual(notes[0].path, input.path)
  assert.equal((await reader('comments', { ...key, before: notes[0].seq })).length, 1)
  assert.doesNotMatch(JSON.stringify(await publicPost()), /Check the headline|Private revision/)
  assert.equal((await transition(4, 'submit')).version, 5)
})
