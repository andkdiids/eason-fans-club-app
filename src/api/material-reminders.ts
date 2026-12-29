import { ApiError, apiClient, type ApiClient } from '@/src/api/client'
export type ReminderState='DISABLED'|'UPCOMING'|'ACTIVE'|'PENDING'|'SOLD_OUT'|'ENDED'
export type ReminderIdentity={materialId:string;activityKey:string;redemptionDate:string}
export type ReminderCard=ReminderIdentity&{title:string;description:string|null;imageUrl:string|null;linkedActivityId:string|null;exchangeStartAt:string;exchangeEndAt:string;displayStartAt:string;displayEndAt:string;state:ReminderState;href:string}
export type ClaimedReminder=ReminderCard&{exposureId:string}
const endpoint='/api/material-redemptions/reminders'
const identifier=/^[A-Za-z0-9_-]{1,191}$/
const noncePattern=/^[A-Za-z0-9_-]{24,64}$/
const states:ReminderState[]=['DISABLED','UPCOMING','ACTIVE','PENDING','SOLD_OUT','ENDED']
const invalid=()=>new ApiError(502,'REMINDER_CONTRACT_INVALID','兑换提醒资料暂时不可用')
const object=(value:unknown)=>{if(!value||typeof value!=='object'||Array.isArray(value))throw invalid();return value as Record<string,unknown>}
const string=(value:unknown,max:number)=>{if(typeof value!=='string'||!value.length||value.length>max)throw invalid();return value}
const nullable=(value:unknown,max:number)=>value===null?null:string(value,max)
const id=(value:unknown)=>{const s=string(value,191);if(!identifier.test(s))throw invalid();return s}
const date=(value:unknown)=>{const s=string(value,50);if(!Number.isFinite(Date.parse(s)))throw invalid();return s}
const identity=(value:unknown):ReminderIdentity=>{const r=object(value),redemptionDate=string(r.redemptionDate,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(redemptionDate)||!Number.isFinite(Date.parse(redemptionDate+'T00:00:00+08:00')))throw invalid();return {materialId:id(r.materialId),activityKey:id(r.activityKey),redemptionDate}}
const identityKey=(c:ReminderIdentity)=>JSON.stringify([c.materialId,c.activityKey,c.redemptionDate])
function parseCard(value:unknown):ReminderCard{
 const r=object(value),i=identity(r),href=string(r.href,220)
 if(href!=='/material-redemptions/'+encodeURIComponent(i.materialId)||!states.includes(r.state as ReminderState))throw invalid()
 const image=nullable(r.imageUrl,4096)
 if(image&&!(/^\/(?!\/)/.test(image)||/^https:\/\//i.test(image)))throw invalid()
 const exchangeStartAt=date(r.exchangeStartAt),exchangeEndAt=date(r.exchangeEndAt),displayStartAt=date(r.displayStartAt),displayEndAt=date(r.displayEndAt)
 if(Date.parse(exchangeEndAt)<Date.parse(exchangeStartAt)||Date.parse(displayEndAt)<Date.parse(displayStartAt))throw invalid()
 return {...i,title:string(r.title,200),description:nullable(r.description,4000),imageUrl:image,linkedActivityId:r.linkedActivityId===null?null:id(r.linkedActivityId),exchangeStartAt,exchangeEndAt,displayStartAt,displayEndAt,state:r.state as ReminderState,href}
}
function claimed(value:unknown):ClaimedReminder{return {...parseCard(value),exposureId:id(object(value).exposureId)}}
function list<T>(value:unknown,parse:(item:unknown)=>T,key:(item:T)=>string):T[]{if(!Array.isArray(value)||value.length>50)throw invalid();const items=value.map(parse);if(new Set(items.map(key)).size!==items.length)throw invalid();return items}
function response(value:unknown){const o=object(value);if(o.ok!==true)throw invalid();return o}
function bool(value:unknown){if(typeof value!=='boolean')throw invalid();return value}
function nonce(value:string){if(!noncePattern.test(value))throw invalid();return value}
export function canDisplayReminder(card:ReminderCard){return card.state==='ACTIVE'||card.state==='UPCOMING'}
export function createMaterialReminderApi(client:Pick<ApiClient,'get'|'post'>=apiClient){
 return {
  list:async()=>{const o=response(await client.get<unknown>(endpoint,{authenticated:true}));return {enabled:bool(o.enabled),serverNow:date(o.serverNow),nextCheckAt:o.nextCheckAt===null?null:date(o.nextCheckAt),candidates:list(o.candidates,parseCard,identityKey)}},
  claim:async(requestNonce:string,candidates:ReminderIdentity[])=>{const safe=list(candidates,identity,identityKey);if(!safe.length)throw invalid();const o=response(await client.post<unknown>(endpoint,{action:'claim',nonce:nonce(requestNonce),candidates:safe},{authenticated:true}));return {enabled:bool(o.enabled),serverNow:date(o.serverNow),cards:list(o.cards,claimed,c=>c.exposureId)}},
  status:async(exposures:string[])=>{const ids=list(exposures,id,x=>x);if(!ids.length)throw invalid();const query=ids.map(x=>'exposure='+encodeURIComponent(x)).join('&');const o=response(await client.get<unknown>(endpoint+'?'+query,{authenticated:true}));return {enabled:bool(o.enabled),serverNow:date(o.serverNow),items:list(o.items,i=>{const r=object(i),exposureId=id(r.exposureId),card=r.card===null?null:claimed(r.card);if(card&&card.exposureId!==exposureId)throw invalid();return {exposureId,card}},i=>i.exposureId)}},
  shown:async(requestNonce:string,exposureId:string)=>response(await client.post<unknown>(endpoint,{action:'shown',nonce:nonce(requestNonce),exposureId:id(exposureId)},{authenticated:true})),
  click:async(requestNonce:string,card:ClaimedReminder)=>{const o=response(await client.post<unknown>(endpoint,{action:'click',nonce:nonce(requestNonce),exposureId:id(card.exposureId)},{authenticated:true}));if(o.href!==card.href||o.href!=='/material-redemptions/'+encodeURIComponent(card.materialId))throw invalid();return {materialId:card.materialId,reminder:card.exposureId}},
  dismiss:async(requestNonce:string,exposureIds:string[])=>{const ids=list(exposureIds,id,x=>x);if(!ids.length)throw invalid();return response(await client.post<unknown>(endpoint,{action:'dismiss',nonce:nonce(requestNonce),exposureIds:ids},{authenticated:true}))},
  attribute:async(exposureId:string,orderId:string)=>response(await client.post<unknown>(endpoint,{action:'attribute',exposureId:id(exposureId),orderId:id(orderId)},{authenticated:true}))
 }
}
export const materialReminderApi=createMaterialReminderApi()


// Attribution is never part of asset mutation or its result. Exact server
// events are idempotent; retry only transient failures within the original
// authenticated session, never after switching accounts.
export async function attributeMaterialReminderWithRetry(exposureId:string,orderId:string){
 const generation=apiClient.getSessionGeneration()
 for(let attempt=0;attempt<3;attempt++){
  if(apiClient.getSessionGeneration()!==generation)return
  try{await materialReminderApi.attribute(exposureId,orderId);return}
  catch(error){if(error instanceof ApiError&&error.status>=400&&error.status<500)return;if(attempt<2)await new Promise<void>(resolve=>setTimeout(resolve,1000*(attempt+1)))}
 }
}
