import type { AppNotification } from '@/src/types/notification'

const systemTypes = new Set(['SYSTEM','ADMIN','BADGE','BIRTHDAY_GREETING'])
const normalize = (s: string | null | undefined) => s?.trim() || ''
const sourceLabels: Record<string,string> = { post:'帖子回复', 'daily-message':'留言回复', 'profile-wall':'留言墙', feedback:'反馈回复' }
export function notificationPresentation(item: AppNotification) {
  const system = item.source === 'system' || item.actorUid == null || systemTypes.has(item.type)
  const rawLabel=normalize(item.typeLabel)
  const phaseLabel=normalize(item.replySourceKind ? sourceLabels[item.replySourceKind] : '')
  const typeLabel=phaseLabel || (rawLabel === '系统' || !rawLabel && system ? '医务部' : rawLabel || '通知')
  const title=normalize(item.title)
  const content=normalize(item.content)
  const preview=normalize(item.replyPreview)
  const actor=normalize(item.actorName)
  const replyTitle=item.type==='REPLY' && preview ? (actor && !preview.startsWith(actor+'：') && !preview.startsWith(actor+':') ? actor+'：'+preview : preview) : ''
  const displayTitle=replyTitle || title || content || typeLabel
  const body=replyTitle ? '' : (preview || content)
  const uniqueBody=body && body.replace(/\s+/g,'')!==displayTitle.replace(/\s+/g,'') ? body : null
  return {system, typeLabel, title:displayTitle, body:uniqueBody, actorLabel:system?'医务部':actor||'用户'}
}
export function unreadNotificationOrder(items:readonly AppNotification[]){
  return [...items.filter(item=>!item.isRead),...items.filter(item=>item.isRead)]
}
