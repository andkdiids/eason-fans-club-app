import { SALON_CATEGORY_CONFIG, SALON_POST_STATUSES, SALON_CATEGORIES, type SalonCategoryValue, type SalonFeedMode, type SalonPostView, type SalonOptions, type SalonFeedResult, type SalonCommentView } from './model'

export const SALON_MAX_FILES = 9
export const SALON_MAX_FILE_SIZE = 20 * 1024 * 1024
export const SALON_WATERMARK_POSITIONS = ['TOP','BOTTOM','LEFT','RIGHT','TOP_LEFT','TOP_RIGHT','BOTTOM_LEFT','BOTTOM_RIGHT'] as const
export type SalonWatermarkPosition = typeof SALON_WATERMARK_POSITIONS[number]
export type SalonUploadFile = { uri: string; name: string; mime: string; size: number }
export type SalonFields = { category: SalonCategoryValue; tourId: string; sessionId: string; title: string; content: string }
export type SalonCreate = SalonFields & { files: SalonUploadFile[]; submissionKey: string; watermarkEnabled: boolean; watermarkOpacity: number; watermarkPosition: SalonWatermarkPosition }
export type SalonFeedQuery = { category?: SalonCategoryValue; tourId?: string; sessionId?: string; mode: SalonFeedMode; cursor?: string | null; feedSeed?: string | null }
export type SalonComments = { comments: SalonCommentView[]; hasMore: boolean; nextCursor: string | null }

export function salonId(value: unknown): value is string { return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,191}$/.test(value) }
export function salonRoute(postId:string) { if(!salonId(postId)) throw Error('作品标识无效'); return '/api/salon/posts/'+encodeURIComponent(postId) }
export function salonFeedPath(query:SalonFeedQuery) {
  if(query.mode==='recommend' && (query.category||query.tourId||query.sessionId)) throw Error('推荐仅支持全部作品')
  if(query.sessionId&&!query.tourId) throw Error('请选择演唱会')
  const p=new URLSearchParams({ mode:query.mode, sort:query.mode==='popular'?'popular':'latest' })
  if(query.category) p.set('category',query.category)
  if(query.tourId) p.set('concert',query.tourId)
  if(query.sessionId) p.set('session',query.sessionId)
  if(query.cursor) p.set('cursor',query.cursor)
  if(query.mode==='recommend'&&query.feedSeed) p.set('feedSeed',query.feedSeed)
  if(query.mode==='recommend'&&query.cursor&&!query.feedSeed) throw Error('推荐游标缺少会话')
  return '/api/salon/posts?'+p.toString()
}
export function validateSalonFields(fields:SalonFields, options:SalonOptions|null) {
  if(!SALON_CATEGORIES.includes(fields.category)) return '请选择投稿分类'
  if(fields.title.length>200||fields.content.length>5000) return '标题或正文长度超限'
  const config=SALON_CATEGORY_CONFIG[fields.category]
  if(!config.allowsConcert && (fields.tourId||fields.sessionId)) return '该分类不支持关联演唱会'
  if(config.requiresConcert && (!fields.tourId||!fields.sessionId)) return '请选择对应演唱会及场次'
  if(fields.sessionId&&!fields.tourId) return '请选择对应演唱会'
  if(fields.tourId&&options) {
    const tour=options.tours.find(t=>t.id===fields.tourId)
    if(!tour||fields.sessionId&&!tour.sessions.some(s=>s.id===fields.sessionId))return '演唱会或场次不可用，请重新选择'
  }
  return null
}
export function validateSalonFiles(files:SalonUploadFile[]) {
  if(!files.length||files.length>SALON_MAX_FILES) return '请选择 1 至 9 张图片'
  for(const file of files) {
    if(!file.uri.startsWith('file://')&&!file.uri.startsWith('content://'))return '图片文件无法读取'
    if(!Number.isSafeInteger(file.size)||file.size<=0||file.size>SALON_MAX_FILE_SIZE)return '单张图片必须小于或等于 20MB'
    const extension=file.name.split('.').at(-1)?.toLowerCase()
    const types:Record<string,string>= { jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp' }
    if(!extension||types[extension]!==file.mime||/[\r\n]/.test(file.name))return '仅支持未压缩选择的 JPG / PNG / WEBP 静态图片'
  }
  return null
}
export function salonUploadFingerprint(fields:Omit<SalonCreate,'submissionKey'>) {
  return JSON.stringify([fields.category,fields.tourId,fields.sessionId,fields.title,fields.content,fields.files.map(f=>[f.uri,f.name,f.mime,f.size]),fields.watermarkEnabled,fields.watermarkOpacity,fields.watermarkPosition])
}
export function salonEditBody(fields:SalonFields, post:SalonPostView) {
  if(!post.updatedAt) throw Error('编辑版本无效')
  return { ...fields, baseUpdatedAt:post.updatedAt }
}
function obj(value:unknown):Record<string,unknown>|null {return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null}
function validAuthor(value:unknown) {const r=obj(value);return Boolean(r&&salonId(r.id)&&Number.isSafeInteger(r.uid)&&Number(r.uid)>0&&typeof r.nickname==='string')}
function safePost(value:unknown):value is SalonPostView {
  const r=obj(value);if(!r||!salonId(r.id)||!SALON_CATEGORIES.includes(r.category as SalonCategoryValue)||!SALON_POST_STATUSES.includes(r.status as SalonPostView['status'])||!validAuthor(r.author)||!Array.isArray(r.media)||typeof r.updatedAt!=='string'||typeof r.createdAt!=='string'||typeof r.likedByMe!=='boolean')return false
  return ['likeCount','commentCount','viewCount'].every(k=>Number.isSafeInteger(r[k])&&Number(r[k])>=0)
    && r.media.every(value=>{const m=obj(value);return Boolean(m&&salonId(m.id)&&typeof m.thumbnailUrl==='string'&&typeof m.previewUrl==='string'&&typeof m.originalAvailable==='boolean'&&Number(m.width)>0&&Number(m.height)>0)})
}
function invalid():never {throw Error('沙龙服务返回了无效数据，请稍后重试')}
export function parseSalonFeed(value:unknown):SalonFeedResult {
  const r=obj(value);if(!r||!Array.isArray(r.posts)||!r.posts.every(safePost)||r.posts.some(p=>p.status!=='APPROVED')||typeof r.hasMore!=='boolean'||(r.hasMore&&(typeof r.nextCursor!=='string'||!r.nextCursor))||!(r.feedSeed===null||typeof r.feedSeed==='string'))return invalid()
  return r as unknown as SalonFeedResult
}
export function parseSalonMine(value:unknown, ownerId:string):SalonPostView[] {
  const r=obj(value);if(!r||r.ok!==true||!Array.isArray(r.posts)||!r.posts.every(safePost)||r.posts.some(p=>p.author.id!==ownerId))return invalid()
  return r.posts
}
export function parseSalonDetail(value:unknown, id:string, ownerId:string):SalonPostView {
  const r=obj(value);if(!r||r.ok!==true||!safePost(r.post)||r.post.id!==id||(r.post.status!=='APPROVED'&&r.post.author.id!==ownerId))return invalid()
  return r.post
}
export function parseSalonComments(value:unknown):SalonComments {
  const r=obj(value);if(!r||r.ok!==true||!Array.isArray(r.comments)||!r.comments.every(c=>{const x=obj(c);return Boolean(x&&salonId(x.id)&&typeof x.content==='string'&&validAuthor(x.author)&&(x.parentId===null||salonId(x.parentId)))})||typeof r.hasMore!=='boolean'||(r.hasMore&&(typeof r.nextCursor!=='string'||!r.nextCursor)))return invalid()
  return r as unknown as SalonComments
}
export function canEditSalon(post:SalonPostView,userId:string){return Boolean(userId&&post.author.id===userId)}
export function canShareSalon(post:SalonPostView){return post.status==='APPROVED'&&Boolean(post.approvedAt)}
