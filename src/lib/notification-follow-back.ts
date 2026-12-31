import type { AppNotification, NotificationQuickRelation } from '@/src/types/notification'

export function notificationFollowActor(item:AppNotification,viewerId:string|undefined) {
  const actor=item.actorProfile
  if(!viewerId||item.source!=='personal'||item.type!=='FOLLOW'||item.actorUnavailable===true||!actor||actor.id===viewerId||
     !/^[a-zA-Z0-9_-]{1,191}$/.test(actor.id)||!Number.isSafeInteger(actor.uid)||actor.uid<1||actor.uid!==item.actorUid)return null
  if(actor.quickRelation!=='FOLLOW_BACK'&&actor.quickRelation!=='FOLLOWING'&&actor.quickRelation!=='MUTUAL'&&actor.quickRelation!=='NONE')return null
  return {id:actor.id,uid:actor.uid,relation:actor.quickRelation}
}
export function followReceiptRelation(result:{followed?:unknown;relation?:unknown}):NotificationQuickRelation|null {
  return result.followed===true&&(result.relation==='FOLLOWING'||result.relation==='MUTUAL')?result.relation:null
}
export function withNotificationActorRelation(item:AppNotification, actorId:string, uid:number, relation:NotificationQuickRelation):AppNotification {
  return item.actorProfile?.id===actorId&&item.actorProfile.uid===uid&&item.actorUid===uid
    ? {...item, actorProfile:{...item.actorProfile,quickRelation:relation}}
    :item
}
