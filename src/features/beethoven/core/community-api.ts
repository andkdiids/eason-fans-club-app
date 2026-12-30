import { apiClient } from '@/src/api/client'
import { formatPublicUid } from '@/src/lib/user-identity'
import type { StudioProjectSummary } from './project-api'
import { createDefaultLayerStack, normalizeBeadProjectData } from './compat'

export type StudioCreator = { id: string; uid: number; name: string; avatar: string | null; description: string | null }
export type StudioPublicProject = StudioProjectSummary & { creator: StudioCreator; likeCount: number; favoriteCount: number; downloadCount: number; viewCount: number; isLiked: boolean; isFavorited: boolean }
export type StudioSort = 'latest' | 'hot'
export type StudioGalleryPage = { projects: StudioPublicProject[]; page: number; pageSize: number; total: number; hasMore: boolean }
export type StudioInteraction = Pick<StudioPublicProject,'likeCount'|'favoriteCount'|'downloadCount'|'viewCount'|'isLiked'|'isFavorited'>
export type StudioAuthorWork = { id: string; title: string; coverUrl: string | null; likeCount: number; updatedAt: string }
export const validStudioId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,191}$/.test(value)
const auth = { authenticated: true } as const
const num = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const row = (value: unknown): Record<string,unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string,unknown> : {}
const optionalText = (value: unknown) => typeof value === 'string' ? value : null
const projectPath = (id: string) => { if (!validStudioId(id)) throw Error('作品标识无效'); return '/api/studio/projects/'+encodeURIComponent(id) }
export function parsePublicProject(raw: unknown): StudioPublicProject {
 const p=row(raw),c=row(p.creator)
 if(!validStudioId(p.id)||typeof p.title!=='string'||p.visibility!=='PUBLIC'||p.reviewStatus!=='APPROVED'||!validStudioId(c.id)||!num(c.uid)||Number(c.uid)<1||typeof c.name!=='string')throw Error('作品不可公开查看')
 return {...p,thumbnailUrl:optionalText(p.thumbnailUrl),physicalCoverImage:optionalText(p.physicalCoverImage),
 creator:{id:c.id,uid:c.uid as number,name:c.name,avatar:optionalText(c.avatar),description:optionalText(c.description)}} as StudioPublicProject
}
export function parseGallery(raw: unknown): StudioGalleryPage {
 const p=row(raw)
 if(!Array.isArray(p.projects)||!num(p.page)||Number(p.page)<1||!num(p.pageSize)||Number(p.pageSize)<1||Number(p.pageSize)>48||!num(p.total)||typeof p.hasMore!=='boolean')throw Error('作品列表响应无效')
 return {projects:p.projects.map(parsePublicProject),page:p.page as number,pageSize:p.pageSize as number,total:p.total as number,hasMore:p.hasMore}
}
export function parsePublicDetail(raw: unknown, id:string) {
 const response=row(raw),project=parsePublicProject(response.project),data=normalizeBeadProjectData(row(response.project).data)
 if(response.ok!==true||project.id!==id||!data||project.toolSlug!=='beads')throw Error('作品暂不可查看')
 return {project,data:{...data,layers:createDefaultLayerStack()}}
}
export const studioCommunityApi = {
 gallery: async(sort:StudioSort,page:number,tool:string) => parseGallery(await apiClient.get<unknown>('/api/studio/gallery?'+new URLSearchParams({sort,page:String(page),pageSize:'16',...(tool==='all'?{}:{tool})}),auth)),
 detail: async(id:string) => parsePublicDetail(await apiClient.get<unknown>(projectPath(id)+'/public',auth),id),
 interact: (id:string,kind:'like'|'favorite',active:boolean) => active ? apiClient.post<{ok:boolean}&StudioInteraction>(projectPath(id)+'/'+kind,undefined,auth) : apiClient.delete<{ok:boolean}&StudioInteraction>(projectPath(id)+'/'+kind,auth),
 publish: (id:string) => apiClient.post<{ok:boolean;visibility:string;reviewStatus:string;message?:string}>(projectPath(id)+'/publish',undefined,auth),
 remove: (id:string) => apiClient.delete<{ok:boolean}>(projectPath(id),auth),
 download: (id:string) => apiClient.post<{ok:boolean;downloadCount:number}>(projectPath(id)+'/download',undefined,auth),
 author: (uid:number,page:number) => apiClient.get<{items:StudioAuthorWork[];pagination:{page:number;pageSize:number;total:number;hasMore:boolean};visibility?:{visible:boolean}}>('/api/users/'+encodeURIComponent(formatPublicUid(uid))+'/studio-works?page='+page,auth),
}
