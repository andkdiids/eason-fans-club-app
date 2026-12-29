import type { BeadProjectData } from './types'
const safeId=/^[A-Za-z0-9_-]{1,191}$/
export type StudioDraft={id:string;title:string;data:BeadProjectData;updatedAt:string}
export function ownedStudioDraftName(ownerId:string|null|undefined){return typeof ownerId==='string'&&safeId.test(ownerId)?`beethoven-draft-v2-${ownerId}.json`:null}
export function decodeOwnedStudioDraft(raw:unknown,ownerId:string):StudioDraft|null{if(!ownedStudioDraftName(ownerId)||!raw||typeof raw!=='object'||Array.isArray(raw))return null;const v=raw as Record<string,unknown>;if(v.ownerId!==ownerId||v.version!==2||typeof v.id!=='string'||!safeId.test(v.id)||typeof v.title!=='string'||typeof v.updatedAt!=='string'||!v.data||typeof v.data!=='object'||Array.isArray(v.data))return null;return {id:v.id,title:v.title,updatedAt:v.updatedAt,data:v.data as BeadProjectData}}
export function studioThumbnailSource(raw:string|null|undefined,projectId:string,baseUrl:string|null,scope:string,token:string|null,protectedHeaders:Record<string,string>={}){
 if(!raw||!baseUrl||!safeId.test(projectId))return null
 try{const base=new URL(baseUrl),url=new URL(raw,base.origin);if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.hash)return null;const guarded=/^\/api\/studio\/projects\/[^/]+\/thumbnail\/?$/.test(url.pathname);if(!guarded)return {uri:url.toString()};if(base.protocol!=='https:'||url.origin!==base.origin||url.pathname!==`/api/studio/projects/${projectId}/thumbnail`||!token||!safeId.test(scope)||!(/^[a-f0-9]{64}$/.test(url.searchParams.get('v')??''))||[...url.searchParams.keys()].some(k=>k!=='v'))return null;url.searchParams.set('scope',scope);return {uri:url.toString(),headers:{...protectedHeaders,Authorization:`Bearer ${token}`,'Cache-Control':'no-store'},cache:'reload' as const}}catch{return null}
}
export function requireStudioSession(current:()=>boolean){if(!current())throw Error('账号状态已变化，未继续保存。')}

export function ownedStudioReferenceName(ownerId:string|null,nonce:string){if(!ownerId||!safeId.test(ownerId)||!/^[a-f0-9-]{36}$/i.test(nonce))throw Error('参考图所属账号无效。');return `beethoven-reference-${ownerId}-${nonce}.jpg`}
export function ownedStudioReferenceUri(uri:string,documentUri:string,ownerId:string|null){if(!ownerId||!safeId.test(ownerId))return false;const root=documentUri.endsWith('/')?documentUri:documentUri+'/';if(!root.startsWith('file://')||!uri.startsWith(root))return false;const tail=uri.slice(root.length),prefix=`beethoven-reference-${ownerId}-`;return tail.startsWith(prefix)&&/^[a-f0-9-]{36}\.jpg$/i.test(tail.slice(prefix.length))}
