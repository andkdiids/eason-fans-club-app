import assert from 'node:assert/strict'
import test from 'node:test'
import { RefCountedCache } from '../src/lib/ref-counted-cache'

test('native resource leases share a value and defer disposal until the final owner releases it', () => {
  const disposed: string[] = []
  const cache = new RefCountedCache<{ id: string; dispose: () => void }>(2)
  const create = (id: string) => ({ id, dispose: () => disposed.push(id) })
  const first = cache.acquire('artwork', () => create('shared'))
  const second = cache.acquire('artwork', () => create('unused'))

  assert.equal(first.value, second.value)
  assert.equal(cache.getReferenceCount('artwork'), 2)
  first.release()
  first.release()
  assert.equal(disposed.length, 0)
  second.release()
  assert.equal(disposed.length, 0)
})

test('LRU eviction disposes only unleased resources and clear waits for active views', () => {
  const disposed: string[] = []
  const cache = new RefCountedCache<{ id: string; dispose: () => void }>(1)
  const create = (id: string) => ({ id, dispose: () => disposed.push(id) })
  const active = cache.acquire('active', () => create('active'))
  cache.acquire('idle', () => create('idle')).release()
  assert.deepEqual(disposed, ['idle'])
  cache.clear()
  assert.deepEqual(disposed, ['idle'])
  active.release()
  assert.deepEqual(disposed, ['idle', 'active'])
})

test('grace-period eviction keeps native resources alive through renderer commits and reuses a returning key', async () => {
  const disposed: string[] = []
  const cache = new RefCountedCache<{ id: string; dispose: () => void }>(1, 30)
  const create = (id: string) => ({ id, dispose: () => disposed.push(id) })
  const first = cache.acquire('picture-a', () => create('picture-a'))
  first.release()
  const second = cache.acquire('picture-b', () => create('picture-b'))
  second.release()

  assert.equal(disposed.length, 0)
  const returning = cache.acquire('picture-a', () => create('duplicate-picture-a'))
  assert.equal(returning.value, first.value)
  assert.equal(disposed.length, 0)

  returning.release()
  await new Promise((resolve) => setTimeout(resolve, 45))
  assert.ok(disposed.includes('picture-b'))
  assert.ok(!disposed.includes('picture-a'))
  assert.ok(!disposed.includes('duplicate-picture-a'))

  const third = cache.acquire('picture-c', () => create('picture-c'))
  third.release()
  await new Promise((resolve) => setTimeout(resolve, 45))
  assert.ok(disposed.includes('picture-a'))
})

test('explicit cache clear disposes pending evictions immediately', () => {
  const disposed: string[] = []
  const cache = new RefCountedCache<{ id: string; dispose: () => void }>(1, 10_000)
  const create = (id: string) => ({ id, dispose: () => disposed.push(id) })
  const first = cache.acquire('first', () => create('first'))
  first.release()
  const second = cache.acquire('second', () => create('second'))
  second.release()

  cache.clear()
  assert.deepEqual(disposed.sort(), ['first', 'second'])
})
