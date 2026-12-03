import test from 'node:test'
import assert from 'node:assert/strict'
import { doorPreloadBudget, doorPreloadPostIds, doorTimestamp } from '../src/lib/door-playback-policy'
test('preloading is bounded by memory, disk and observed network pressure', () => {
  assert.equal(doorPreloadBudget(8*1024**3,20*1024**3),2)
  assert.equal(doorPreloadBudget(2*1024**3,20*1024**3),1)
  assert.equal(doorPreloadBudget(8*1024**3,200*1024**2),1)
  assert.equal(doorPreloadBudget(8*1024**3,20*1024**3,true),1)
  const posts=Array.from({length:100},(_,i)=>({id:String(i),media:[{type:'VIDEO'}]}))
  assert.deepEqual(doorPreloadPostIds(posts,[4,5],2),['4','5'])
  assert.deepEqual(doorPreloadPostIds(posts,[4],2),['4','5'])
  assert.deepEqual(doorPreloadPostIds(posts,[4],1),['4'])
  assert.deepEqual(doorPreloadPostIds(posts,[99],2),['99'])
  assert.deepEqual(doorPreloadPostIds(posts,[],2),[])
})
test('timestamps use a fixed Beijing format across device locales and day boundaries', () => {
  assert.equal(doorTimestamp('2026-11-28T11:27:00Z'),'2026-11-28 19:27')
  assert.equal(doorTimestamp('2026-11-28T20:00:00Z'),'2026-11-29 04:00')
  assert.equal(doorTimestamp('invalid'),'')
})

test('a visible comment tail cannot steal the only preload slot from the next visible video',()=>{
  const posts=Array.from({length:4},(_,i)=>({id:'p'+i,media:[{id:'m'+i,type:'VIDEO'}]}))
  assert.deepEqual(doorPreloadPostIds(posts,[0,1],1,{'m0:0':0,'m1:0':1}),['p1'])
  assert.deepEqual(doorPreloadPostIds(posts,[0,1],2,{'m0:0':0,'m1:0':1}),['p1','p2'])
  assert.deepEqual(doorPreloadPostIds(posts,[0,1],1,{'m0:0':0.9,'m1:0':0.2},'m1:0'),['p1'])
  assert.deepEqual(doorPreloadPostIds(posts,[0,1],1,{'m0:0':0,'m1:0':1},'m0:0'),['p1'])
})
