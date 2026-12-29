import assert from 'node:assert/strict'
import test from 'node:test'
import { AvatarFrameStore } from '../src/lib/avatar-frame-store'
import { createAvatarFrameApi, parsePurchaseIntent, parsePurchaseReceipt, type FrameArt } from '../src/api/avatar-frames'
import type { ApiClient } from '../src/api/client'
import { framePngOverlays,framePngBox } from '../src/lib/avatar-frame-png'
const art:FrameArt={frameId:'frame-1',name:'Frame',imageUrl:'https://fixture.invalid/frame.png',avatarScale:1,frameScale:1,avatarOffsetX:0,avatarOffsetY:0}
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))
test('batched equipped frame read, account fence and mutation wins over stale response',async()=>{
 let generation=1;const calls:number[][]=[];let resolve:((v:Record<number,FrameArt|null>)=>void)|undefined
 const store=new AvatarFrameStore(()=>generation,ids=>{calls.push(ids);return new Promise(r=>{resolve=r})})
 const a:(FrameArt|null)[]=[],b:(FrameArt|null)[]=[]
 const stopA=store.subscribe(1,v=>a.push(v)),stopB=store.subscribe(2,v=>b.push(v))
 await delay(60);assert.deepEqual(calls,[[1,2]])
 store.publish(1,art);resolve?.({1:null,2:art});await delay(0);assert.equal(a.at(-1),art);assert.equal(b.at(-1),art)
 generation++;const c:(FrameArt|null)[]=[];const stopC=store.subscribe(1,v=>c.push(v));assert.equal(c.at(-1),null);await delay(60);assert.deepEqual(calls,[[1,2],[1]])
 resolve?.({1:null});await delay(0);assert.equal(c.at(-1),null);stopA();stopB();stopC()
})
test('paid request and receipt remain bound to exact product, duration, version and key',async()=>{
 const calls:{path:string;body:unknown;options:unknown}[]=[]
 const intent=parsePurchaseIntent({productId:'product1',durationDays:30,ruleVersion:4,requestKey:'request-abc',price:74,name:'Frame'})
 const response={exchange:{id:'receipt1',productId:intent.productId,durationDays:30,requestKey:intent.requestKey,amount:74}}
 const client={post:async(path:string,body:unknown,options:unknown)=>{calls.push({path,body,options});return response},get:async(path:string,options:unknown)=>{calls.push({path,body:null,options});return response}} as unknown as Pick<ApiClient,'get'|'post'|'delete'>
 const api=createAvatarFrameApi(client);assert.equal((await api.purchase(intent)).id,'receipt1');assert.equal((await api.receipt(intent))?.id,'receipt1');assert.deepEqual(calls[0].body,{durationDays:30,requestKey:'request-abc',ruleVersion:4});assert.equal(calls[1].path,'/api/market/avatar-frames/purchases/request-abc');assert.throws(()=>parsePurchaseReceipt({exchange:{...response.exchange,durationDays:60}},intent));assert.throws(()=>parsePurchaseReceipt({exchange:{...response.exchange,amount:127}},intent));assert.throws(()=>parsePurchaseIntent({...intent,durationDays:1}))
})

test('PNG layer parser preserves non-square art and rejects non-COS asset instructions',()=>{
 const assetUrl='https://fixture.cos.ap-guangzhou.myqcloud.com/avatar-frame-effect-png/2026-12/00000000-0000-0000-0000-000000000000.png'
 const raw={id:'overlay',assetUrl,sourceWidth:832,sourceHeight:1009,scale:1,offsetX:20,offsetY:-10,layer:'BACK',motion:{type:'STAR_TWINKLE',duration:4,speed:2}}
 const layers=framePngOverlays({enabled:true,pngOverlays:[raw,{...raw,id:'bad',assetUrl:'https://untrusted.invalid/file.png'}]});assert.equal(layers.length,1);const box=framePngBox(100,layers[0]);assert.equal(box.height,100);assert.ok(Math.abs(box.width-832/1009*100)<.0001);assert.equal(box.centerX,70);assert.equal(box.centerY,40);assert.equal(layers[0].motion?.speed,2)
})
