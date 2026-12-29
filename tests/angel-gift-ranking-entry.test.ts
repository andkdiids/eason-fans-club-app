import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { rankingEntryView } from '../src/lib/angel-gift-ranking-entry'

test('authenticated ranking entries survive loading and failure without fake counts; explicit disabled and logout hide them',()=>{
  assert.equal(rankingEntryView('',null).visible,false)
  assert.deepEqual(rankingEntryView('u:1:p',null),{visible:true,subtitle:'正在讀取…'})
  assert.deepEqual(rankingEntryView('u:1:p',{key:'u:1:p',state:'error'}),{visible:true,subtitle:'暫時未能讀取 · 點擊查看'})
  assert.equal(rankingEntryView('u:1:p',{key:'u:1:p',state:'disabled'}).visible,false)
  assert.deepEqual(rankingEntryView('u:1:p',{key:'u:1:p',state:'ready',counts:{periodDraws:66,lifetimeDraws:727}}),{visible:true,subtitle:'本期66次 · 累計727次'})
  assert.deepEqual(rankingEntryView('v:2:p',{key:'u:1:p',state:'ready',counts:{periodDraws:66,lifetimeDraws:727}}),{visible:true,subtitle:'正在讀取…'})
  assert.deepEqual(rankingEntryView('u:1:next',{key:'u:1:p',state:'disabled'}),{visible:true,subtitle:'正在讀取…'})
})
test('actual Angel Gift route explicitly locks portrait, ranking records stay retryable and both entries remain routed',()=>{
  const route=readFileSync('app/angel-gift.tsx','utf8')
  assert.match(route,/orientation: 'portrait'/)
  assert.doesNotMatch(route,/orientation: 'all'/)
  const entry=readFileSync('src/components/angel-gift/RankingEntries.tsx','utf8')
  assert.ok(entry.includes('rankingEntryView(key,result)'))
  assert.ok(entry.includes('if(!view.visible)return null'))
  assert.ok(entry.includes("pathname:'/angel-gift/ranking',params:{campaignId}"))
  assert.ok(entry.includes("pathname:'/angel-gift/ranking',params:{scope:'archive'}"))
  assert.ok(entry.includes('if(active)setResult({key,state:"error"})'))
})
