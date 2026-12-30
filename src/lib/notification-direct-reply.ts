import type { AppNotification } from '@/src/types/notification'
import type { VoiceDraft } from '@/src/components/VoiceCommentRecorder'
import type { VoicePermission,VoiceMetadata } from '@/src/api/voice-comments'
import type { ReplyCreateResponse } from '@/src/api/replies'
const id=/^[A-Za-z0-9_-]{1,100}$/
export type DirectPostReplyTarget={postId:string;parentId:string}
/** Server-projected target only; never derive a mutation target from a notification title or URL. */
export function directPostReplyTarget(item:Pick<AppNotification,'source'|'replyTarget'|'replyDisabledReason'>):DirectPostReplyTarget|null{
 const t=item.replyTarget;if(item.source!=='personal'||item.replyDisabledReason!==null||!t||t.kind!=='post'||!id.test(t.resourceId)||!id.test(t.parentId))return null
 return {postId:t.resourceId,parentId:t.parentId}
}
export function directVoiceReplyAllowed(permission:VoicePermission|null,draft:VoiceDraft|null,ownerKey:string,text:string,stickerId?:string){
 if(stickerId)return !draft&&id.test(stickerId)
 if(!draft)return text.trim().length>=2
 return !!permission?.enabled&&permission.seconds>0&&permission.nestedReplyEnabled&&(!text.trim()||permission.textWithVoiceEnabled)&&draft.ownerKey===ownerKey&&draft.durationMs>=1000&&draft.durationMs<=permission.seconds*1000
}
export class RetiredDirectReply extends Error { constructor(){super('账号状态已变化，未继续发送。')} }
export async function sendDirectPostReply(input:{target:DirectPostReplyTarget;content:string;draft:VoiceDraft|null;permission:VoicePermission|null;ownerKey:string;stickerId?:string;current:()=>boolean},deps:{readBytes:(draft:VoiceDraft)=>Promise<ArrayBuffer>;upload:(postId:string,requestKey:string,bytes:ArrayBuffer,effect?:VoiceDraft['effect'])=>Promise<VoiceMetadata>;create:(postId:string,text:string,parentId:string,voiceResourceId?:string,stickerId?:string)=>Promise<ReplyCreateResponse>}){
 const check=()=>{if(!input.current())throw new RetiredDirectReply()};check();const text=input.content.trim();if(!directVoiceReplyAllowed(input.permission,input.draft,input.ownerKey,text,input.stickerId))throw new Error('当前回复尚未满足语音或文字发送条件。')
 let resourceId:string|undefined
 if(input.draft){const bytes=await deps.readBytes(input.draft);check();if(bytes.byteLength<1)throw new Error('录音草稿已失效。');const voice=await deps.upload(input.target.postId,input.draft.requestKey,bytes,input.draft.effect);check();resourceId=voice.resourceId}
 const result=input.stickerId?await deps.create(input.target.postId,text,input.target.parentId,undefined,input.stickerId):await deps.create(input.target.postId,text,input.target.parentId,resourceId);check();if(result?.success!==true||typeof result.reply?.id!=='string'||!id.test(result.reply.id))throw Error('回复结果尚未确认。');return result
}
export function settleDirectReplyRead(items:AppNotification[],key:string){const selected=items.find(i=>`${i.source}:${i.id}`===key);if(!selected||selected.isRead)return items;const remainder=items.filter(i=>`${i.source}:${i.id}`!==key);return [...remainder.filter(i=>!i.isRead),{...selected,isRead:true},...remainder.filter(i=>i.isRead)]}
