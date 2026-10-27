import assert from 'node:assert/strict'
import test from 'node:test'
import { AsyncResourceCache } from '../src/lib/async-resource-cache'

type Resource = { id: string; dispose: () => void }
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test('async cache shares one in-flight load for the same resource key', async () => {
  let loads = 0
  const disposed: string[] = []
  const cache = new AsyncResourceCache<Resource>(4)
  const load = async () => {
    loads += 1
    await wait(5)
    return { id: 'same', dispose: () => disposed.push('same') }
  }

  const [first, second] = await Promise.all([cache.acquire('badge', load), cache.acquire('badge', load)])
  assert.equal(loads, 1)
  assert.equal(first.value, second.value)
  first.release()
  first.release()
  assert.deepEqual(disposed, [])
  second.release()
  assert.deepEqual(disposed, [])
})

test('LRU eviction defers disposal and reacquiring during the grace period cancels it', async () => {
  const disposed: string[] = []
  const cache = new AsyncResourceCache<Resource>(1, 25)
  const load = (id: string) => async () => ({ id, dispose: () => disposed.push(id) })
  const first = await cache.acquire('first', load('first'))
  first.release()
  const second = await cache.acquire('second', load('second'))
  second.release()

  assert.deepEqual(disposed, [])
  const returned = await cache.acquire('first', load('duplicate-first'))
  assert.equal(returned.value.id, 'first')
  await wait(35)
  assert.deepEqual(disposed, [])
  returned.release()
  await wait(35)
  assert.deepEqual(disposed, ['second'])
})

test('clear during an in-flight load keeps an active lease valid then disposes exactly once', async () => {
  let resolveLoad!: (value: Resource) => void
  const disposed: string[] = []
  const cache = new AsyncResourceCache<Resource>(2)
  const pendingLoad = new Promise<Resource>((resolve) => { resolveLoad = resolve })
  const leasePending = cache.acquire('pending', () => pendingLoad)
  cache.clear()
  resolveLoad({ id: 'pending', dispose: () => disposed.push('pending') })
  const lease = await leasePending

  assert.equal(lease.value.id, 'pending')
  assert.deepEqual(disposed, [])
  lease.release()
  lease.release()
  cache.clear()
  assert.deepEqual(disposed, ['pending'])
})

test('failed loads are removed so an explicit retry can succeed', async () => {
  const cache = new AsyncResourceCache<Resource>(2)
  await assert.rejects(cache.acquire('badge', async () => { throw new Error('decode failed') }))
  assert.equal(cache.has('badge'), false)
  const lease = await cache.acquire('badge', async () => ({ id: 'recovered', dispose: () => undefined }))
  assert.equal(lease.value.id, 'recovered')
  lease.release()
})
