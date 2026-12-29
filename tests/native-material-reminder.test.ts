import assert from 'node:assert/strict'
import test from 'node:test'
import type {ApiClient,ApiRequestOptions} from '../src/api/client'
import {createMaterialReminderApi,canDisplayReminder} from '../src/api/material-reminders'
import {acquireNativePopupBlocker,isNativeReminderSafeRoute,nativePopupBlocked} from '../src/lib/native-popup-priority'

const base={materialId:'fixture_material',activityKey:'DIRECT',redemptionDate:'2026-12-28',title:'Fixture material',description:null,imageUrl:'https://media.ecfc.fans/sample.png',linkedActivityId:null,exchangeStartAt:'2026-12-28T12:00:00.000Z',exchangeEndAt:'2026-12-28T15:00:00.000Z',displayStartAt:'2026-12-27T16:00:00.000Z',displayEndAt:'2026-12-28T15:00:00.000Z',state:'UPCOMING',href:'/material-redemptions/fixture_material'}
const claimed={...base,exposureId:'fixture_exposure'}
const requestNonce='12345678-1234-4234-8234-123456789012'
const serverNow='2026-12-28T00:00:00.000Z'

test('native reminder uses actual authenticated claim nonce, status and exact detail route',async()=>{
 const calls:{method:string;path:string;body?:unknown;options?:ApiRequestOptions}[]=[]
 const fake:Pick<ApiClient,'get'|'post'>={get:async<T>(path:string,options?:ApiRequestOptions)=>{calls.push({method:'GET',path,options});return (path.includes('?')?{ok:true,enabled:true,serverNow,items:[{exposureId:claimed.exposureId,card:{...claimed,state:'SOLD_OUT'}}]}:{ok:true,enabled:true,serverNow,nextCheckAt:null,candidates:[base]}) as T},post:async<T>(path:string,body?:unknown,options?:ApiRequestOptions)=>{calls.push({method:'POST',path,body,options});const action=(body as {action:string}).action;return (action==='claim'?{ok:true,enabled:true,serverNow,cards:[claimed]}:action==='click'?{ok:true,href:base.href}:{ok:true,attributed:true})as T}}
 const a=createMaterialReminderApi(fake),list=await a.list();assert.equal(list.candidates.length,1);assert.equal(canDisplayReminder(list.candidates[0]),true)
 const first=await a.claim(requestNonce,list.candidates),second=await a.claim(requestNonce,list.candidates)
 assert.deepEqual(first.cards,second.cards);assert.deepEqual(calls[1].body,calls[2].body)
 const status=await a.status([claimed.exposureId]);assert.equal(status.items[0].card?.state,'SOLD_OUT')
 assert.deepEqual(await a.click(requestNonce,first.cards[0]),{materialId:base.materialId,reminder:claimed.exposureId})
 await a.dismiss(requestNonce,[claimed.exposureId]);await a.attribute(claimed.exposureId,'order_fixture')
 assert.ok(calls.every(c=>c.options?.authenticated===true))
 assert.ok(calls.every(c=>c.path.startsWith('/api/material-redemptions/reminders')))
 await assert.rejects(a.claim('short',list.candidates))
})
test('native reminder rejects redirected route, duplicate candidates and mismatched exposures',async()=>{
 const fake={get:async<T>()=>({ok:true,enabled:true,serverNow,nextCheckAt:null,candidates:[{...base,href:'https://external.invalid/path'}]}as T),post:async<T>()=>({ok:true,href:'/material-redemptions/other'}as T)}
 await assert.rejects(createMaterialReminderApi(fake).list())
 const dup={...fake,get:async<T>()=>({ok:true,enabled:true,serverNow,nextCheckAt:null,candidates:[base,base]}as T)}
 await assert.rejects(createMaterialReminderApi(dup).list())
 const mismatch={...fake,get:async<T>()=>({ok:true,enabled:true,serverNow,items:[{exposureId:'other',card:claimed}]}as T)}
 await assert.rejects(createMaterialReminderApi(mismatch).status(['other']))
 await assert.rejects(createMaterialReminderApi(fake).click(requestNonce,claimed as never))
})
test('native reminder scheduler never interrupts critical routes or stacked blockers',()=>{
 assert.equal(isNativeReminderSafeRoute(['(tabs)','home']),true);assert.equal(isNativeReminderSafeRoute(['user','[uid]']),true);assert.equal(isNativeReminderSafeRoute(['event-center']),true);assert.equal(isNativeReminderSafeRoute(['post','[postId]']),true)
 for(const route of [['create-post'],['material-redemptions','[materialId]'],['angel-gift'],['event-center','[activityId]'],['(auth)','login'],['(tabs)','notifications']])assert.equal(isNativeReminderSafeRoute(route),false)
 const a=acquireNativePopupBlocker(),b=acquireNativePopupBlocker();assert.equal(nativePopupBlocked(),true);a();assert.equal(nativePopupBlocked(),true);b();assert.equal(nativePopupBlocked(),false)
})
