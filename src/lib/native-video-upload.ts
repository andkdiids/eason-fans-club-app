export const VIDEO_UPLOAD_ENDPOINT='/api/media/post-video/upload'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('VIDEO_UPLOAD_INVALID_RESPONSE');return v as Record<string,unknown>}
export type VideoUploadedState='QUEUED'|'PROCESSING'|'READY'
const completed=(v:unknown):v is VideoUploadedState=>v==='QUEUED'||v==='PROCESSING'||v==='READY'
export type VideoUploadPolicy={enabled:boolean;maxBytes:number|null;maxDurationSeconds:number|null;maxCount:number|null;mediaOrderEnabled:boolean}
export function readVideoUploadPolicy(raw:unknown):VideoUploadPolicy{const r=obj(raw);if(typeof r.enabled!=='boolean')throw Error('VIDEO_UPLOAD_INVALID_POLICY');if(!r.enabled)return{enabled:false,maxBytes:null,maxDurationSeconds:null,maxCount:null,mediaOrderEnabled:false};if(!int(r.maxBytes)||r.maxBytes<=0||(r.maxDurationSeconds!==null&&(!int(r.maxDurationSeconds)||r.maxDurationSeconds<=0))||!int(r.maxCount)||r.maxCount<=0)throw Error('VIDEO_UPLOAD_INVALID_POLICY');return{enabled:true,maxBytes:r.maxBytes,maxDurationSeconds:r.maxDurationSeconds,maxCount:r.maxCount,mediaOrderEnabled:r.mediaOrderEnabled===true}}
export type NativeVideoSource={size:number;readAt:(offset:number,length:number)=>Uint8Array}
export type VideoUploadDeps={action:(body:Record<string,unknown>)=>Promise<unknown>;putPart:(url:string,bytes:Uint8Array,signal:AbortSignal)=>Promise<void>;current:()=>boolean}
export function verifyPart(raw:unknown,number:number,bytes:number){const p=obj(raw);if(p.number!==number||p.bytes!==bytes||p.method!=='PUT'||typeof p.url!=='string')throw Error('VIDEO_UPLOAD_INVALID_PERMIT');const u=new URL(p.url);if(u.protocol!=='https:'||! /^[a-z0-9-]+-[0-9]+\.cos\.[a-z0-9-]+\.myqcloud\.com$/.test(u.host)||u.username||u.password||u.hash)throw Error('VIDEO_UPLOAD_INVALID_PERMIT');return p.url}
/** The same immutable source and request id are retained for retry. Only a single bounded part is read at once. */
export function createNativeVideoUpload(source:NativeVideoSource,requestId:string,deps:VideoUploadDeps,onProgress:(bytes:number,total:number)=>void,trim:{startMs:number;endMs:number}|null=null,coverTimeMs:number|null=null){
 if(!uuid.test(requestId)||!int(source.size)||source.size<1||trim&&(!int(trim.startMs)||!int(trim.endMs)||trim.startMs<0||trim.endMs<=trim.startMs)||coverTimeMs!==null&&(!int(coverTimeMs)||coverTimeMs<0))throw Error('VIDEO_UPLOAD_INVALID_SOURCE')
 const bytes=source.size, approvedTrim=trim?{...trim}:null;let id:string|undefined,started=false,attempted=false,cancelled=false,active:{abort:AbortController;task:Promise<{id:string;state:VideoUploadedState}>}|null=null,cancellation:Promise<void>|null=null
 const check=(signal?:AbortSignal)=>{if(!deps.current()||signal?.aborted||cancelled)throw Error('VIDEO_UPLOAD_CANCELLED')}
 async function execute(signal:AbortSignal){
  const action=async(body:Record<string,unknown>)=>{check(signal);const r=obj(await deps.action(body));check(signal);return r}
  check(signal);started=true;const r=await action({action:'reserve',requestId,bytes});if(typeof r.id!=='string'||!uuid.test(r.id)||id&&id!==r.id)throw Error('VIDEO_UPLOAD_INVALID_RESERVATION');id=r.id
  if(completed(r.state)){onProgress(bytes,bytes);return{id,state:r.state}}
  const complete=async()=>{const receipt=await action({action:'complete',asset:id,startMs:approvedTrim?.startMs??null,endMs:approvedTrim?.endMs??null,coverTimeMs});if(!completed(receipt.state))throw Error('VIDEO_UPLOAD_INVALID_COMPLETION');onProgress(bytes,bytes);return{id:id!,state:receipt.state}}
  if(r.state==='FINALIZING')return complete()
  if(r.state!=='UPLOADING'||!int(r.partBytes)||r.partBytes<1024*1024||r.partBytes>32*1024*1024||!int(r.partCount)||r.partCount<1||r.partCount>1000||r.partCount!==Math.ceil(bytes/r.partBytes))throw Error('VIDEO_UPLOAD_INVALID_PLAN')
  const partBytes=r.partBytes,partCount=r.partCount;const size=(n:number)=>Math.min(partBytes,bytes-(n-1)*partBytes);let completedParts:number[]=[]
  if(attempted){const resumed=(await action({action:'resume',asset:id})).uploadedParts;if(!Array.isArray(resumed)||resumed.some(n=>!int(n)||n<1||n>partCount)||new Set(resumed).size!==resumed.length)throw Error('VIDEO_UPLOAD_INVALID_RESUME');completedParts=resumed as number[]}
  attempted=true;const present=new Set(completedParts);let sent=completedParts.reduce((sum,n)=>sum+size(n),0);onProgress(sent,bytes)
  for(let n=1;n<=partCount;n++){if(present.has(n))continue;check(signal);const permit=(await action({action:'parts',asset:id,numbers:[n]})).parts;if(!Array.isArray(permit)||permit.length!==1)throw Error('VIDEO_UPLOAD_INVALID_PERMIT');const length=size(n),url=verifyPart(permit[0],n,length);const chunk=source.readAt((n-1)*partBytes,length);if(chunk.byteLength!==length)throw Error('VIDEO_UPLOAD_SOURCE_CHANGED');check(signal);await deps.putPart(url,chunk,signal);check(signal);sent+=length;onProgress(sent,bytes)}
  return complete()
 }
 return {get assetId(){return id},start(){if(cancelled)return Promise.reject(Error('VIDEO_UPLOAD_CANCELLED'));if(active)return active.task;const abort=new AbortController();const task=execute(abort.signal).finally(()=>{if(active?.abort===abort)active=null});active={abort,task};return task},pause(){active?.abort.abort()},cancel(){cancelled=true;if(cancellation)return cancellation;const prior=active;prior?.abort.abort();cancellation=(async()=>{await prior?.task.catch(()=>null);if(!deps.current())return;if(id)await deps.action({action:'cancel',asset:id});else if(started)await deps.action({action:'cancel',requestId,bytes})})().catch(e=>{cancellation=null;throw e});return cancellation}}
}
