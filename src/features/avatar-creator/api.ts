import { File } from 'expo-file-system'
import { fetch as nativeFetch } from 'expo/fetch'
import { ApiError, apiClient } from '@/src/api/client'
import { env } from '@/src/config/env'
import { assertCreatorSession,privateFrameAssetUrl,validFrameId } from './ownership'
import { parseFrameDocument,type FrameDocument } from './frame-document'

const invalid=()=>new ApiError(502,'API_CONTRACT_ERROR','創作資料暫時無法讀取')
const row=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();return v as Record<string,unknown>}
const id=(v:unknown)=>{if(!validFrameId(v))throw invalid();return v}
const text=(v:unknown)=>{if(typeof v!=='string')throw invalid();return v}
const int=(v:unknown,min=0)=>{if(!Number.isSafeInteger(v)||Number(v)<min)throw invalid();return v as number}
type AssetPurpose='ORIGINAL'|'DECORATION'|'FINAL'
type Asset={id:string;purpose:AssetPurpose;width:number;height:number;bytes:number}
type Draft={id:string;version:number;title:string;description:string;document:FrameDocument;status:string}
type SavedSubmission={id:string;version:number;status:string;aiDeclaration:'是'|'否'}
const limit=2*1024*1024
function parseAsset(value:unknown,purpose:AssetPurpose):Asset{
  const v=row(value),assetId=id(v.id),width=int(v.width,1),height=int(v.height,1),bytes=int(v.bytes,1)
  if(v.purpose!==purpose||v.url!=='/api/studio/frame-assets/'+assetId||bytes>limit||width*height>40_000_000)throw invalid()
  return {id:assetId,purpose,width,height,bytes}
}
function parseDraft(value:unknown,ownerId?:string):Draft{
  const v=row(value),document=parseFrameDocument(v.data)
  if(v.toolSlug!=='avatar-frame'||!document||(ownerId&&v.userId!==ownerId))throw invalid()
  return {id:id(v.id),version:int(v.version,1),title:text(v.title),description:v.description===null?'':text(v.description),document,status:text(v.reviewStatus)}
}
export function creatorWorkspaceApi(ownerId:string,generation:number,current:()=>boolean){
  const check=()=>assertCreatorSession(()=>current()&&apiClient.getSessionGeneration()===generation)
  const auth={authenticated:true} as const
  return {
    async list(page=1){check();const v=row(await apiClient.get<unknown>('/api/studio/projects?page='+int(page,1),auth));check()
      if(!Array.isArray(v.projects)||v.projects.length>100||typeof v.hasMore!=='boolean')throw invalid()
      const items=v.projects.map(row).filter(p=>p.toolSlug==='avatar-frame').map(p=>({id:id(p.id),title:text(p.title),version:int(p.version,1),status:text(p.reviewStatus)}));return {items,hasMore:v.hasMore}
    },
    async detail(projectId:string){check();const v=row(await apiClient.get<unknown>('/api/studio/projects/'+id(projectId),auth));check();const draft=parseDraft(v.project);if(draft.id!==projectId)throw invalid();return draft},
    async upload(file:File,purpose:AssetPurpose){check();if(!file.exists||!file.size||file.size>limit)throw new Error('素材必須在 2MB 以內');const body=new FormData();body.append('purpose',purpose);body.append('file',file,file.name);check();const v=row(await apiClient.post<unknown>('/api/studio/frame-assets',body,{...auth,timeoutMs:45_000}));check();return parseAsset(v.asset,purpose)},
    async save(input:{projectId?:string;expectedVersion?:number;requestKey?:string;title:string;description:string;document:FrameDocument}){check();if(!parseFrameDocument(input.document)||input.title.length>80||input.description.length>500||input.projectId&&!validFrameId(input.projectId)||!input.projectId&&(!input.requestKey||!/^[A-Za-z0-9_-]{8,100}$/.test(input.requestKey)))throw new Error('請檢查投稿資料');const v=row(await apiClient.post<unknown>('/api/studio/avatar-frame/projects',input,auth));check();const draft=parseDraft(v.project,ownerId);if(input.projectId&&draft.id!==input.projectId)throw invalid();return draft},
    async submit(input:{projectId:string;expectedVersion:number;finalAssetId:string;copyrightDeclaration:string;aiDeclaration:string}):Promise<SavedSubmission>{check();const ai=input.aiDeclaration.trim();if(ai!=='是'&&ai!=='否')throw Error('請輸入「是」或「否」');const v=row(await apiClient.post<unknown>('/api/studio/avatar-frame/submit',{...input,projectId:id(input.projectId),finalAssetId:id(input.finalAssetId),expectedVersion:int(input.expectedVersion,1),aiDeclaration:ai},auth));check();const s=row(v.submission);if(s.projectId!==input.projectId||s.creatorId!==ownerId||s.version!==input.expectedVersion||s.finalAssetId!==input.finalAssetId||s.aiDeclaration!==ai)throw invalid();return {id:id(s.id),version:input.expectedVersion,status:text(s.status),aiDeclaration:ai}},
    async readAsset(assetId:string){check();const url=privateFrameAssetUrl(env.apiBaseUrl,assetId),token=apiClient.getAccessToken();if(!url||!token)throw Error('私有素材暫時無法讀取')
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20_000)
      let reader:ReadableStreamDefaultReader<Uint8Array>|undefined
      try{
        const response=await nativeFetch(url,{method:'GET',headers:{...apiClient.getProtectedMediaHeaders(),Authorization:'Bearer '+token,'Cache-Control':'no-store'},credentials:'omit',redirect:'error',signal:controller.signal})
        check();if(!response.ok||response.redirected||response.url!==url||!/^image\/(png|jpeg|webp)(?:;|$)/i.test(response.headers.get('content-type')||''))throw Error('私有素材暫時無法讀取')
        const expected=Number(response.headers.get('content-length')||'0')
        if(expected>limit||!response.body)throw Error('素材過大')
        reader=response.body.getReader()
        const chunks:Uint8Array[]=[];let count=0
        for(;;){check();const part=await reader.read();check();if(part.done)break;count+=part.value.length;if(count>limit)throw Error('素材過大');chunks.push(part.value)}
        if(count<1||expected&&expected!==count)throw Error('素材不完整')
        const bytes=new Uint8Array(count);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
        check();return bytes
      }finally{clearTimeout(timer);controller.abort();if(reader){try{await reader.cancel()}catch{/* already closed */}reader.releaseLock()}}
    }
  }
}