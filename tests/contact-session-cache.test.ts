import test from 'node:test'
import assert from 'node:assert/strict'
import { ContactSessionCache } from '../src/lib/contact-session-cache'
test('last authorized contacts snapshot avoids entry flash but no stale account or group cache is reusable across identity',()=>{const cache=new ContactSessionCache<string[]>();cache.set('ownerA:1',null,['a']);cache.set('ownerA:1','group',['groupA']);assert.deepEqual(cache.get('ownerA:1',null),['a']);assert.deepEqual(cache.get('ownerA:1','group'),['groupA']);assert.equal(cache.get('ownerB:1',null),undefined);assert.equal(cache.get('ownerA:1','group'),undefined);cache.set('ownerA:2',null,['a2']);cache.clear('ownerA:2');assert.equal(cache.get('ownerA:2',null),undefined)})

test('directory reads prewarm, share in-flight work, skip fresh duplicate requests, and preserve stale on network failure',async()=>{
 let now=1,calls=0,resolve!:(x:string[])=>void
 const cache=new ContactSessionCache<string[]>(()=>now)
 const loader=()=>{calls++;return new Promise<string[]>(done=>{resolve=done})}
 const one=cache.read('owner:1',null,loader),two=cache.read('owner:1',null,loader)
 assert.equal(one,two);await Promise.resolve();assert.equal(calls,1);resolve(['friend'])
 await one;assert.deepEqual(cache.get('owner:1',null),['friend'])
 assert.deepEqual(await cache.read('owner:1',null,loader),['friend']);assert.equal(calls,1)
 now+=31_000
 assert.deepEqual(cache.get('owner:1',null),['friend'])
 await assert.rejects(cache.read('owner:1',null,async()=>{throw {status:503}}))
 assert.deepEqual(cache.get('owner:1',null),['friend'])
 await assert.rejects(cache.read('owner:1',null,async()=>{throw {status:403}}))
 assert.equal(cache.get('owner:1',null),undefined)
})
test('pending directory cannot write old identity after account switch or mutation invalidation',async()=>{
 let release!:(v:string[])=>void
 const cache=new ContactSessionCache<string[]>()
 const pending=cache.read('ownerA:1',null,()=>new Promise<string[]>(r=>{release=r}))
 await Promise.resolve();assert.equal(cache.get('ownerB:2',null),undefined)
 cache.set('ownerB:2',null,['B']);release(['A']);await pending
 assert.deepEqual(cache.get('ownerB:2',null),['B'])
 const older=cache.read('ownerB:2',null,()=>new Promise<string[]>(r=>{release=r}),true)
 await Promise.resolve();cache.clear('ownerB:2');cache.set('ownerB:2',null,['updated']);release(['stale']);await older
 assert.deepEqual(cache.get('ownerB:2',null),['updated'])
})
