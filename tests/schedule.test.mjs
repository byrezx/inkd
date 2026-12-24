import assert from 'node:assert/strict'
import test from 'node:test'
import { newsroom } from './newsroom.mjs'

const when = (seconds = 3600) => new Date(Date.now() + seconds * 1000).toISOString().replace(/\.\d+Z$/, 'Z')
async function approved(t) {
  const room = await newsroom(t)
  await room.edit(1)
  await room.transition(2, 'submit')
  await room.transition(3, 'approve')
  const due = () => room.db.exec('UPDATE publication_schedule SET due=unixepoch()-1')
  return { ...room, due, plan: { id: room.key.id, base: 4, at: when() } }
}

test('an owner must authorize the exact time and revision, which publishes only once', async (t) => {
  const { owner, editor, reader, publisher, engine, publicPost, transition, plan, due, db } = await approved(t)
  await assert.rejects(editor('schedule', plan))
  await assert.rejects(reader('schedule', plan))
  await assert.rejects(owner('schedule', { ...plan, at: when(-60) }))
  await assert.rejects(owner('schedule', { ...plan, at: '2035-04-12T12:00:00' }))
  await assert.rejects(owner('schedule', { ...plan, base: 3 }))
  const proposal = await publisher('schedule', plan)
  assert.equal(proposal.status, 'proposed')
  const confirmation = { ...plan, confirm: proposal.seq }
  await assert.rejects(publisher('schedule', confirmation), /Only the owner/)
  await assert.rejects(owner('schedule', { ...confirmation, at: when(7200) }))
  assert.equal((await owner('schedule', confirmation)).status, 'scheduled')
  await assert.rejects(owner('schedule', plan))
  await assert.rejects(transition(4, 'publish'), /cancel the scheduled/)
  assert.equal((await engine.runScheduled()).published, 0)
  assert.doesNotMatch(JSON.stringify(await publicPost()), /Private revision/)
  db.exec('UPDATE access_owners SET session_hash=NULL')
  due()
  const runs = await Promise.all([engine.runScheduled(), engine.runScheduled()])
  assert.equal(runs[0].published + runs[1].published, 1)
  assert.equal((await publicPost()).post.title.en, 'Private revision')
  const [job] = await reader('schedules', { id: plan.id })
  assert.equal(job.status, 'published')
  assert.equal(db.prepare("SELECT count(*) AS n FROM journal WHERE version=5 AND state='live'").get().n, 1)
})

test('cancellation uses the job identity and edits invalidate prior approval', async (t) => {
  const { owner, publisher, engine, edit, publicPost, plan, due } = await approved(t)
  const job = await owner('schedule', plan)
  const key = { id: plan.id, base: plan.base, seq: job.seq }
  await assert.rejects(publisher('unschedule', key))
  assert.equal((await owner('unschedule', key)).status, 'cancelled')
  await owner('schedule', plan)
  await assert.rejects(owner('unschedule', key))
  await edit(4, 'Newer correction')
  due()
  assert.equal((await engine.runScheduled()).published, 0)
  assert.deepEqual((await owner('schedules')).map(row => row.status), ['superseded', 'cancelled'])
  assert.equal((await publicPost()).post.title.en, 'The six o’clock boat')
})

test('unconfirmed proposals expire and missing dependencies block delivery', async (t) => {
  const { owner, publisher, db, engine, due, plan } = await approved(t)
  await publisher('schedule', plan)
  due()
  assert.equal((await engine.runScheduled()).expired, 1)
  await owner('schedule', plan)
  db.exec("UPDATE journal SET live=NULL WHERE kind='template'")
  due()
  assert.deepEqual(await engine.runScheduled(), { published: 0, blocked: 1, expired: 0 })
  assert.equal((await owner('schedules'))[0].status, 'blocked')
})

test('owner account recovery cancels pending releases', async (t) => {
  const { owner, db, engine, due, plan } = await approved(t)
  await owner('schedule', plan)
  db.exec("UPDATE access_owners SET credential='replacement'")
  due()
  assert.equal((await engine.runScheduled()).published, 0)
  assert.equal(db.prepare('SELECT status FROM publication_schedule').get().status, 'cancelled')
})
