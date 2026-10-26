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
  assert.deepEqual(disposed, [])
  second.release()
  assert.deepEqual(disposed, [])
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
