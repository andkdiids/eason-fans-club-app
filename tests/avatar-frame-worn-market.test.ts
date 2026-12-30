import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createAvatarFrameApi, type FrameArt } from '../src/api/avatar-frames'
import type { ApiClient } from '../src/api/client'
import { AvatarFrameStore } from '../src/lib/avatar-frame-store'
import { allocateFrameEffectModes, normalizeFrameBuiltInEffects, planFrameBuiltInEffects, wornAvatarEffectPriority } from '../src/lib/avatar-frame-built-in-effects'

const read=(path:string)=>readFileSync(path,'utf8')
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))
const frame:FrameArt={frameId:'frame1',name:'test frame',imageUrl:'https://fixture.invalid/frame.png',avatarScale:1,frameScale:1.2,avatarOffsetX:0,avatarOffsetY:0,effects:{enabled:true,effects:[{type:'STAR_TWINKLE',count:4}]}}

test('public equipped payload reaches shared worn-avatar store with real effect configuration and no cross-account response',async()=>{
  const calls:string[]=[]
  let pending:(v:unknown)=>void=()=>{}
  let generation=1
  const client={get:async(path:string)=>{calls.push(path);return new Promise(resolve=>{pending=resolve})}} as unknown as Pick<ApiClient,'get'|'post'|'delete'>
  const api=createAvatarFrameApi(client),store=new AvatarFrameStore(()=>generation,api.equipped)
  const first:(FrameArt|null)[]=[]
  const stop=store.subscribe(17,item=>first.push(item))
  try {
    await delay(60)
    assert.deepEqual(calls,['/api/avatar-frames/equipped?uids=17'])
    pending({frames:{17:frame,18:{...frame,frameId:'excluded'}}})
    await delay(0)
    const effects=normalizeFrameBuiltInEffects(first.at(-1)?.effects)
    assert.equal(effects[0].type,'STAR_TWINKLE')
    const ordinaryProfilePriority=wornAvatarEffectPriority(58)
    assert.equal(allocateFrameEffectModes([1,ordinaryProfilePriority,1],true)[1],'full')
    assert.ok(planFrameBuiltInEffects(effects,58,'reduced',5)[0].particles.length>0)
    generation++
    const next:(FrameArt|null)[]=[]
    const unsubscribe=store.subscribe(17,item=>next.push(item))
    try {
      assert.equal(next.at(-1),null)
      await delay(60)
      pending({frames:{}})
      await delay(0)
      assert.equal(next.at(-1),null)
    } finally { unsubscribe() }
  } finally {stop()}
})

test('standard avatar paths request the bounded moving compositor, prioritized by visible route and size',()=>{
  const priorities=[18,20,28,32,40,42,46,58,68].map(wornAvatarEffectPriority)
  assert.ok(priorities.every(p=>p>=1))
  assert.deepEqual(allocateFrameEffectModes([1,2,3,5,2],true),['off','reduced','reduced','full','off'])
  assert.deepEqual(allocateFrameEffectModes([1,2,3,5,2],false),['off','off','off','off','off'])
  const avatar=read('src/components/Avatar.tsx')
  assert.match(avatar,/animate priority=\{wornAvatarEffectPriority\(size\)\}/)
  assert.match(avatar,/entry\.generation===generation/)
  assert.doesNotMatch(avatar,/size>=60/)
  const art=read('src/components/AvatarFrameArtLayer.tsx')
  assert.match(art,/animate&&focused&&!reduced/)
  assert.match(art,/slot==='full'&&requestedPriority<=1\?'reduced':slot/)
  const ranking=read('app/angel-gift/ranking.tsx')
  assert.match(ranking,/<Avatar uid=\{person.uid\}/)
  assert.doesNotMatch(ranking,/angelGiftRankingApi\.frames\(/)
  assert.match(read('app/entertainment/rankings.tsx'),/<RankShell rank=\{row.rank\} uid=\{row.user.uid\}/)
  assert.match(read('src/components/shun-master/ShunTreasureBox.tsx'),/<Avatar uid=\{item.uid\}/)
})

test('market category buttons point directly to the native actual avatar-frame market while preserving stickers',async()=>{
  const calls:string[]=[]
  const client={get:async(path:string)=>{
    calls.push(path)
    return {items:[{kind:'AVATAR_FRAME',id:'product1',name:'test',description:null,frame,creator:{uid:17,nickname:'creator'},available:true,ruleVersion:1,prices:{30:74,60:127},ownership:{state:'UNOWNED',equipped:false,recordId:null,expiresAt:null,canPurchase:true,renewal:false}}],total:1,page:1,pageSize:24,balance:1000}
  }} as unknown as Pick<ApiClient,'get'|'post'|'delete'>
  const catalog=await createAvatarFrameApi(client).market(1,'')
  assert.deepEqual(calls,['/api/market/avatar-frames?page=1&search='])
  assert.equal(catalog.items[0].frame?.frameId,'frame1')
  assert.equal(catalog.items[0].ownership.canPurchase,true)
  const tabs=read('src/components/MarketCategoryTabs.tsx')
  assert.doesNotMatch(tabs,/router\.replace/)
  const stickers=read('src/components/StickerMarketPanel.tsx')
  assert.match(stickers,/numColumns=\{2\}/)
  assert.match(stickers,/stickersApi\.list/)
  assert.match(stickers,/stickersApi\.add/)
  const address=read('app/avatar-frames.tsx')
  assert.match(address,/marketOnly=market==='1'/)
  const pager=read('src/components/MarketStore.tsx')
  assert.match(pager,/horizontal pagingEnabled/)
  assert.match(pager,/<StickerMarketPanel/)
  assert.match(pager,/<AvatarFramesAccount[^>]*marketOnly embedded/)
  const frames=read('src/components/AvatarFramesAccount.tsx')
  assert.match(frames,/useState<Tab>\(marketOnly\?'market':'owned'\)/)
  assert.match(frames,/avatarFrameApi\.market\(page,search\)/)
  assert.match(frames,/avatarFrameApi\.offers\(search\)/)
  assert.match(frames,/avatarFrameApi\.collection\(/)
  assert.match(frames,/avatarFrameApi\.purchase\(intent\)/)
})
