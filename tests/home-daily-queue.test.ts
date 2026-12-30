import assert from 'node:assert/strict'
import test from 'node:test'
import { createHomeDailyQueue, runHomeDailyMutation } from '@/src/lib/home-daily-queue'

test('simultaneous home reward taps are both processed, strictly in order', async () => {
  const queue = createHomeDailyQueue()
  let endFirst!: () => void
  const barrier = new Promise<void>(resolve => { endFirst = resolve })
  const calls: string[] = []
  const a = queue.run(async () => { calls.push('checkin'); await barrier; calls.push('checkin-done'); return 7 }, () => true)
  const b = queue.run(async () => { calls.push('prescription'); return 13 }, () => true)
  await Promise.resolve()
  assert.deepEqual(calls, ['checkin'])
  endFirst()
  assert.deepEqual(await Promise.all([a,b]), [7,13])
  assert.deepEqual(calls, ['checkin','checkin-done','prescription'])
})

test('a failed first action does not lose a queued second action; a switched account cancels it', async () => {
  const queue = createHomeDailyQueue()
  let active = true
  const a = queue.run(async () => { throw Error('busy') }, () => true)
  const b = queue.run(async () => 13, () => true)
  await assert.rejects(a, /busy/)
  assert.equal(await b,13)
  let release!: () => void
  const blocker = new Promise<void>(r => { release=r })
  const c = queue.run(async () => blocker, () => true)
  let sent = false
  const d = queue.run(async () => { sent = true }, () => active)
  active = false
  release()
  await c
  await assert.rejects(d, { code: 'STALE_AUTH_SESSION' })
  assert.equal(sent,false)
})
test('only explicit pre-transaction busy receives one delayed retry', async () => {
  const { ApiError } = await import('@/src/api/client')
  let attempts = 0, waits = 0
  assert.equal(await runHomeDailyMutation(async () => {
    if (++attempts === 1) throw new ApiError(503, 'DAILY_MUTATION_BUSY', 'busy')
    return 42
  }, () => true, async () => { waits++ }),42)
  assert.deepEqual([attempts,waits],[2,1])
  attempts=0
  await assert.rejects(runHomeDailyMutation(async () => { attempts++; throw new ApiError(0,'TIMEOUT','timeout') }, () => true, async () => { waits++ }),{code:'TIMEOUT'})
  assert.deepEqual([attempts,waits],[1,1])
})