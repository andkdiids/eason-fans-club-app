import assert from 'node:assert/strict'
import test from 'node:test'
import { syncListeningQueue } from '../src/features/easmusic/listening-sync'
const stats = { todaySeconds: 2, totalSeconds: 2, onlineSeconds: 0, localSeconds: 2 }
const event = { eventId: 'one', source: 'LOCAL' as const, seconds: 2, startedAt: '2026-11-17T01:00:00Z', endedAt: '2026-11-17T01:00:02Z' }
test('offline failure retains events and a successful retry only acknowledges returned request IDs', async () => {
  let acks: string[] = []; let fail = true
  const deps = { owner: 'a', currentOwner: () => 'a', pending: async () => [event], upload: async () => { if (fail) throw Error('offline'); return { acknowledgedEventIds: ['one', 'other-owner-event'], stats } }, ack: async (_: string, ids: string[]) => { acks = ids } }
  await assert.rejects(syncListeningQueue(deps), /offline/); assert.deepEqual(acks, [])
  fail = false; assert.deepEqual(await syncListeningQueue(deps), stats); assert.deepEqual(acks, ['one'])
})
test('an account switch during upload prevents acknowledgment and preserves the old owner record', async () => {
  let owner = 'a'; let acked = false
  await syncListeningQueue({ owner, currentOwner: () => owner, pending: async () => [event], upload: async () => { owner = 'b'; return { acknowledgedEventIds: ['one'], stats } }, ack: async () => { acked = true } })
  assert.equal(acked, false)
})
test('catch-up drains a bounded number of batches and never includes native-only metadata', async () => {
  let uploads = 0; let pending = Array.from({ length: 65 }, (_, i) => ({ ...event, eventId: String(i), uri: 'private-file' }))
  await syncListeningQueue({ owner: 'a', currentOwner: () => 'a', pending: async () => pending, upload: async events => { uploads++; assert.doesNotMatch(JSON.stringify(events), /private-file|uri/); assert.ok(events.length <= 30); return { acknowledgedEventIds: events.map(e => e.eventId), stats } }, ack: async (_owner, ids) => { pending = pending.filter(e => !ids.includes(e.eventId)) } })
  assert.equal(uploads, 3); assert.equal(pending.length, 0)
})

test('overlapping device events are archived separately from accepted events and do not block later catch-up', async () => {
  let acks: string[] = []; let rejects: string[] = []
  await syncListeningQueue({ owner: 'a', currentOwner: () => 'a', pending: async () => [event, { ...event, eventId: 'overlap' }], upload: async () => ({ acknowledgedEventIds: ['one'], rejectedEventIds: ['overlap'], stats }), ack: async (_, ids) => { acks = ids }, reject: async (_, ids) => { rejects = ids } })
  assert.deepEqual(acks, ['one']); assert.deepEqual(rejects, ['overlap'])
})
