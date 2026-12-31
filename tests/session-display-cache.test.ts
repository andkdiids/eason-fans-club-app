import assert from 'node:assert/strict'
import test from 'node:test'
import { SessionReadCache, beijingDay } from '../src/lib/session-read-cache'

test('cached display reads return immediately and skip fresh repeat GETs, force refresh bypasses freshness', async () => {
  let generation = 1, now = 0, calls = 0
  const cache = new SessionReadCache(() => generation, () => now)
  const loader = async () => ++calls
  assert.equal(await cache.read('home', loader, 30_000), 1)
  assert.equal(cache.peek('home', 60_000), 1)
  assert.equal(await cache.read('home', loader, 30_000), 1)
  assert.equal(await cache.read('home', loader, 30_000, true), 2)
  now += 31_000
  assert.equal(cache.peek('home', 60_000), 2)
  assert.equal(await cache.read('home', loader, 30_000), 3)
  assert.equal(calls, 3)
  generation++
  assert.equal(cache.peek('home', 60_000), null)
})

test('in-flight reads deduplicate; mutation invalidation and owner generation fence late results', async () => {
  let generation = 1, resolve!: (value: string) => void
  const cache = new SessionReadCache(() => generation)
  const loader = () => new Promise<string>(done => { resolve = done })
  const first = cache.read('daily', loader)
  const same = cache.read('daily', loader, 0, true)
  assert.equal(first, same)
  await Promise.resolve()
  cache.forget('daily')
  cache.put('daily', 'confirmed write', 1)
  resolve('older read'); await first
  assert.equal(cache.peek('daily', 1000), 'confirmed write')
  const pending = cache.read('daily', loader)
  await Promise.resolve(); generation++
  assert.equal(cache.peek('daily', 1000), null)
  resolve('account one'); await pending
  assert.equal(cache.peek('daily', 1000), null)
})

test('transient failure preserves recent display snapshot, authorization and not-found failure evict', async () => {
  const cache = new SessionReadCache(() => 1)
  for (const status of [0, 503, 401, 403, 404, 410]) {
    cache.put('read', 'old data', 1)
    await assert.rejects(cache.read('read', async () => { throw { status } }))
    assert.equal(cache.peek('read', 1000), status === 0 || status === 503 ? 'old data' : null)
  }
})

test('cache is bounded by count and entry size; Beijing date rolls at UTC+8 midnight', () => {
  const cache = new SessionReadCache(() => 1)
  for (let i = 0; i < 70; i++) cache.put(`key${i}`, i, 1)
  assert.equal(cache.peek('key0', 1000), null)
  assert.equal(cache.peek('key69', 1000), 69)
  cache.put('oversize', 'x'.repeat(300_000), 1)
  assert.equal(cache.peek('oversize', 1000), null)
  assert.equal(beijingDay(Date.parse('2026-12-31T15:59:59Z')), '2026-12-31')
  assert.equal(beijingDay(Date.parse('2026-12-31T16:00:00Z')), '2027-01-01')
})

test('short freshness checks retain a recent display snapshot for transient refresh failures',async()=>{
 let now=0
 const cache=new SessionReadCache(()=>1,()=>now)
 cache.put('read','recent display',1)
 now=6000
 await assert.rejects(cache.read('read',async()=>{throw {status:503}},5000))
 assert.equal(cache.peek('read',15000),'recent display')
 await assert.rejects(cache.read('read',async()=>{throw {status:403}},5000))
 assert.equal(cache.peek('read',15000),null)
})
