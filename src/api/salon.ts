import { apiClient, type ApiClient } from '@/src/api/client'
import { appendNativeMultipartFile } from '@/src/lib/native-multipart'
import { parseSalonComments, parseSalonDetail, parseSalonFeed, parseSalonMine, salonFeedPath, salonId, salonRoute, validateSalonFiles, type SalonCreate, type SalonFeedQuery, type SalonFields } from '@/src/features/salon/contracts'
import type { SalonOptions } from '@/src/features/salon/model'

const auth={authenticated:true} as const
export function createSalonForm(input:SalonCreate) {
  const problem=validateSalonFiles(input.files);if(problem)throw Error(problem)
  if(!/^[a-zA-Z0-9_-]{8,64}$/.test(input.submissionKey))throw Error('投稿标识无效')
  const form=new FormData()
  for(const name of ['category','tourId','sessionId','title','content','submissionKey'] as const) form.append(name,input[name])
  form.append('watermarkEnabled',String(input.watermarkEnabled))
  form.append('watermarkOpacity',String(input.watermarkOpacity))
  form.append('watermarkPosition',input.watermarkPosition)
  for(const file of input.files)appendNativeMultipartFile(form,'file',file.uri,file.name,file.mime)
  return form
}
export function createSalonApi(client:Pick<ApiClient,'get'|'post'|'patch'|'delete'>=apiClient) {
  return {
    options:()=>client.get<SalonOptions>('/api/salon/options',auth),
    feed:async(query:SalonFeedQuery)=>parseSalonFeed(await client.get<unknown>(salonFeedPath(query),auth)),
    mine:async(ownerId:string)=>parseSalonMine(await client.get<unknown>('/api/salon/posts/mine',auth),ownerId),
    detail:async(id:string,ownerId:string)=>parseSalonDetail(await client.get<unknown>(salonRoute(id),auth),id,ownerId),
    comments:async(id:string,cursor?:string|null)=>parseSalonComments(await client.get<unknown>(salonRoute(id)+'/comments'+(cursor?'?cursor='+encodeURIComponent(cursor):''),auth)),
    create:async(input:SalonCreate)=>client.post<{ok:boolean;postId:string;message?:string}>( '/api/salon/posts',createSalonForm(input),{...auth,timeoutMs:240_000}),
    edit:(id:string,input:SalonFields&{baseUpdatedAt:string})=>client.patch<{ok:boolean;status:string;updatedAt:string;message?:string}>(salonRoute(id),input,auth),
    remove:(id:string)=>client.delete<{ok:boolean;message?:string}>(salonRoute(id),auth),
    like:(id:string)=>client.post<{ok:boolean;liked:boolean;likeCount:number}>(salonRoute(id)+'/like',undefined,auth),
    view:(id:string)=>client.post<{viewCount:number;counted:boolean}>(salonRoute(id)+'/view',undefined,auth),
    comment:(id:string,content:string,parentId:string|null)=>client.post<{ok:boolean}>(salonRoute(id)+'/comments',{content,parentId},auth),
    removeComment:(id:string)=>{if(!salonId(id))throw Error('评论标识无效');return client.delete<{ok:boolean;commentCount:number}>('/api/salon/comments/'+encodeURIComponent(id),auth)},
  }
}
export const salonApi=createSalonApi()
