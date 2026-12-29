import {ApiError,apiClient,type ApiClient} from '@/src/api/client'
import {env} from '@/src/config/env'
import {CHAMELEON_ICONS,DEFAULT_CHAMELEON_POLICY,parseChameleonParams,type ChameleonEffect} from '@/src/lib/voice-chameleon-policy'
export type ChameleonChoice={effectId:string;effectVersion:number;sourceMs:number}
export type AvailableEffect=ChameleonEffect&{unlocked:boolean}
export type VoiceSeconds=0|15|30|45|60
export type VoiceMetadata={resourceId:string;durationMs:number;waveform:number[];hasAudibleSignal:boolean;effect?:{id:string;version:number;name:string}}
export type VoicePermission={chameleon?:{enabled:boolean;effects:AvailableEffect[]};enabled:boolean;seconds:VoiceSeconds;historicalMaxSeconds:VoiceSeconds;longQualificationSeconds:VoiceSeconds;registeredDays:number;historicalLongestCheckin:number;dailyTaskStreak:number;taskStreakExact:boolean;historyEvidence:string;advancedEverEarned:boolean;advancedActive:boolean;unrepairedDays:number;recoveryRequired:number;recoveryProgress:number;recoveryRemaining:number;syncing:boolean;globallyBlocked:boolean;adminExempt:boolean;audioMaxBytes:number;firstAdvancedDays:number;nestedReplyEnabled:boolean;textWithVoiceEnabled:boolean;penalty:{permanent:boolean;startsAt:string|null;endsAt:string|null;effectiveViolationCount:number;reason:string|null;active:boolean}|null;stages:{seconds:VoiceSeconds;registrationDays:number;checkinDays:number}[]}
export type VoiceReportReason='ABUSE'|'SEXUAL'|'SPAM'|'HARASSMENT'|'PRIVACY'|'OTHER'
const invalid=()=>new ApiError(502,'API_CONTRACT_ERROR','語音評論資料暫時不可用')
const obj=(v:unknown)=>{if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();return v as Record<string,unknown>}
const count=(v:unknown,max=Number.MAX_SAFE_INTEGER)=>{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0||v>max)throw invalid();return v}
const flag=(v:unknown)=>{if(typeof v!=='boolean')throw invalid();return v}
const seconds=(v:unknown)=>{if(typeof v!=='number'||![0,15,30,45,60].includes(v))throw invalid();return v as VoiceSeconds}
const id=/^[A-Za-z0-9_-]{1,100}$/
const stringOrNull=(v:unknown)=>v===null?null:typeof v==='string'?v: (()=>{throw invalid()})()
const data=(v:unknown)=>{const x=obj(v);if(x.ok!==true)throw invalid();return obj(x.data)}
function parseEffects(value:unknown):VoicePermission['chameleon']{
 try{const p=obj(value);if(p.enabled!==true||!Array.isArray(p.effects)||p.effects.length<1||p.effects.length>8)return undefined
 const known=new Set(DEFAULT_CHAMELEON_POLICY.effects.map(e=>e.id)),seen=new Set<string>()
 const effects=p.effects.map(raw=>{const e=obj(raw);if(typeof e.id!=='string'||!known.has(e.id)||seen.has(e.id)||typeof e.name!=='string'||!e.name.trim()||e.name.length>12||typeof e.icon!=='string'||!(CHAMELEON_ICONS as readonly string[]).includes(e.icon)||e.enabled!==true||typeof e.unlocked!=='boolean')throw invalid()
 const level=seconds(e.unlockSeconds),version=count(e.version,2_000_000_000),order=count(e.order,7);if(!level||!version)throw invalid();seen.add(e.id)
 return {id:e.id,name:e.name,icon:e.icon as ChameleonEffect['icon'],enabled:true,unlockSeconds:level,version,order,params:parseChameleonParams(e.params),unlocked:e.unlocked}
 });if(!effects.some(e=>e.id==='original'&&e.unlocked))return undefined;return {enabled:true,effects:effects.sort((a,b)=>a.order-b.order)}
 }catch{return undefined}
}
function parseEffect(v:unknown):VoiceMetadata['effect']{try{const p=obj(v);if(typeof p.id!=='string'||!/^[a-z0-9-]{1,40}$/.test(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>12)return undefined;const version=count(p.version,2_000_000_000);return version?{id:p.id,version,name:p.name}:undefined}catch{return undefined}}
export function parseVoiceMetadata(v:unknown):VoiceMetadata{
 const p=obj(v);if(typeof p.resourceId!=='string'||!id.test(p.resourceId)||!Array.isArray(p.waveform)||p.waveform.length!==80)throw invalid()
 const durationMs=count(p.durationMs,60000);if(durationMs<1000)throw invalid()
 const effect=parseEffect(p.effect);return {resourceId:p.resourceId,durationMs,waveform:p.waveform.map(x=>count(x,255)),hasAudibleSignal:flag(p.hasAudibleSignal),...(effect?{effect}:{})}
}
export function parseVoicePermission(v:unknown):VoicePermission{
 const p=data(v),penalty=p.penalty===null?null:obj(p.penalty)
 if(!Array.isArray(p.stages)||p.stages.length!==4)throw invalid()
 const chameleon=parseEffects(p.chameleon);return {...(chameleon?{chameleon}:{}),enabled:flag(p.enabled),seconds:seconds(p.seconds),historicalMaxSeconds:seconds(p.historicalMaxSeconds),longQualificationSeconds:seconds(p.longQualificationSeconds),registeredDays:count(p.registeredDays),historicalLongestCheckin:count(p.historicalLongestCheckin),dailyTaskStreak:count(p.dailyTaskStreak),taskStreakExact:flag(p.taskStreakExact),historyEvidence:typeof p.historyEvidence==="string"?p.historyEvidence:(()=>{throw invalid()})(),advancedEverEarned:flag(p.advancedEverEarned),advancedActive:flag(p.advancedActive),unrepairedDays:count(p.unrepairedDays),recoveryRequired:count(p.recoveryRequired,15),recoveryProgress:count(p.recoveryProgress,15),recoveryRemaining:count(p.recoveryRemaining,15),syncing:flag(p.syncing),globallyBlocked:flag(p.globallyBlocked),adminExempt:flag(p.adminExempt),audioMaxBytes:count(p.audioMaxBytes,5*1024*1024),firstAdvancedDays:count(p.firstAdvancedDays,60),nestedReplyEnabled:flag(p.nestedReplyEnabled),textWithVoiceEnabled:flag(p.textWithVoiceEnabled),penalty:penalty?{permanent:flag(penalty.permanent),startsAt:stringOrNull(penalty.startsAt),endsAt:stringOrNull(penalty.endsAt),effectiveViolationCount:count(penalty.effectiveViolationCount),reason:stringOrNull(penalty.reason),active:flag(penalty.active)}:null,stages:p.stages.map(x=>{const s=obj(x);return {seconds:seconds(s.seconds),registrationDays:count(s.registrationDays,36500),checkinDays:count(s.checkinDays,36500)}})}
}
export function resolveVoiceSource(resourceId:string,baseUrl:string|null,token:string|null,extra:Record<string,string>={}){
 if(!id.test(resourceId)||!baseUrl||!token)return null
 try{const base=new URL(baseUrl);if(base.protocol!=='https:'||base.username||base.password||base.hash||base.search)return null;const url=new URL('/api/voice-comment/audio/'+encodeURIComponent(resourceId),base.origin);return {uri:url.toString(),headers:{...extra,Authorization:'Bearer '+token}}}catch{return null}
}
export function createVoiceCommentApi(client:Pick<ApiClient,'get'|'request'|'post'>=apiClient){return {
 permission:async()=>{try{return parseVoicePermission(await client.get<unknown>('/api/voice-comment/permission',{authenticated:true}))}catch(error){if(error instanceof ApiError&&error.status===404&&error.code==='VOICE_COMMENT_DISABLED')return null;throw error}},
 upload:async(postId:string,requestKey:string,bytes:ArrayBuffer,choice?:ChameleonChoice)=>{if(!id.test(postId)||!id.test(requestKey)||bytes.byteLength<1||bytes.byteLength>5*1024*1024)throw invalid();const query=new URLSearchParams({postId,requestKey});if(choice){if(!/^[a-z0-9-]{1,40}$/.test(choice.effectId)||choice.effectId==='original'||!Number.isSafeInteger(choice.effectVersion)||choice.effectVersion<1||!Number.isSafeInteger(choice.sourceMs)||choice.sourceMs<1000||choice.sourceMs>60000)throw invalid();query.set('effectId',choice.effectId);query.set('effectVersion',String(choice.effectVersion));query.set('sourceMs',String(choice.sourceMs))}
 return parseVoiceMetadata(data(await client.request<unknown>('/api/voice-comment/upload?'+query,{method:'POST',authenticated:true,rawVoiceBody:bytes,rawVoiceMime:choice?'audio/wav':undefined,timeoutMs:35000})))},
 processing:async(requestKey:string,effect:AvailableEffect,succeeded:boolean,processingMs:number)=>{if(!id.test(requestKey)||!Number.isSafeInteger(processingMs)||processingMs<0||processingMs>120000)return;return client.post<unknown>('/api/voice-comment/chameleon/event',{requestKey,effectId:effect.id,effectVersion:effect.version,succeeded,processingMs},{authenticated:true})},
 report:async(resourceId:string,reason:VoiceReportReason,description:string)=>{if(!id.test(resourceId)||description.length>500)throw invalid();return client.post<unknown>('/api/voice-comment/report/'+encodeURIComponent(resourceId),{reason,description},{authenticated:true})},
 played:async(resourceId:string,requestKey:string)=>{if(!id.test(resourceId)||!id.test(requestKey))throw invalid();return client.post<unknown>('/api/voice-comment/audio/'+encodeURIComponent(resourceId)+'/event',{requestKey},{authenticated:true})}
}}
export const voiceCommentApi=createVoiceCommentApi()
export function currentVoiceSource(resourceId:string){return resolveVoiceSource(resourceId,env.apiBaseUrl,apiClient.getAccessToken(),apiClient.getProtectedMediaHeaders())}
