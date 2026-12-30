import assert from 'node:assert/strict'
import test from 'node:test'
import { directPostReplyTarget,directVoiceReplyAllowed,sendDirectPostReply,settleDirectReplyRead,RetiredDirectReply } from '../src/lib/notification-direct-reply'
import type { AppNotification } from '../src/types/notification'
import type { VoicePermission } from '../src/api/voice-comments'
import type { VoiceDraft } from '../src/components/VoiceCommentRecorder'
const target={kind:'post',resourceId:'post-a',parentId:'reply-a'}
const item={source:'personal' as const,replyTarget:target,replyDisabledReason:null}
const permission={enabled:true,seconds:15,nestedReplyEnabled:true,textWithVoiceEnabled:true} as VoicePermission
const draft:VoiceDraft={uri:'file:///fixture.m4a',requestKey:'voice-request',durationMs:1200,peaks:[],ownerKey:'owner-a'}
const response={success:true,reply:{id:'reply-created',content:'',createdAt:'fixture',likeCount:0}}
const result={resourceId:'voice-1',durationMs:1200,waveform:Array(80).fill(1),hasAudibleSignal:true}
const direct={postId:'post-a',parentId:'reply-a'}
test('only actual enabled personal post-reply targets expose direct reply',()=>{assert.deepEqual(directPostReplyTarget(item),direct);for(const bad of [{...item,source:'system' as const},{...item,replyDisabledReason:'deleted'},{...item,replyTarget:{...target,kind:'profile-wall'}},{...item,replyTarget:{...target,parentId:'a/b'}},{...item,replyTarget:undefined},{...item,replyDisabledReason:undefined}])assert.equal(directPostReplyTarget(bad),null)})
test('nested voice permission, duration, identity and text combination enforced',()=>{assert.equal(directVoiceReplyAllowed(permission,draft,'owner-a','hi'),true);assert.equal(directVoiceReplyAllowed({...permission,nestedReplyEnabled:false},draft,'owner-a',''),false);assert.equal(directVoiceReplyAllowed({...permission,textWithVoiceEnabled:false},draft,'owner-a','hi'),false);assert.equal(directVoiceReplyAllowed(permission,{...draft,durationMs:15001},'owner-a',''),false);assert.equal(directVoiceReplyAllowed(permission,draft,'owner-b',''),false);assert.equal(directVoiceReplyAllowed(null,null,'owner-a','hi'),true)})
test('real reply wrapper preserves target and original voice request key; switch blocks late file/upload and commit',async()=>{
 for(const stage of ['file','upload','create','none'] as const){let current=true;const calls:string[]=[];const op=sendDirectPostReply({target:direct,content:'hi',draft,permission,ownerKey:'owner-a',current:()=>current},{readBytes:async()=>{calls.push('file');if(stage==='file')current=false;return new ArrayBuffer(1)},upload:async(post,key)=>{assert.equal(post,'post-a');assert.equal(key,'voice-request');calls.push('upload');if(stage==='upload')current=false;return result},create:async(post,text,parent,voice)=>{assert.deepEqual([post,text,parent,voice],['post-a','hi','reply-a','voice-1']);calls.push('create');if(stage==='create')current=false;return response}});if(stage==='none'){assert.equal((await op).reply.id,'reply-created');assert.deepEqual(calls,['file','upload','create'])}else {await assert.rejects(op,RetiredDirectReply);assert.deepEqual(calls,stage==='file'?['file']:stage==='upload'?['file','upload']:['file','upload','create'])}}
})
test('failed reply does not mark notification read; confirmed reply moves just its row below remaining unread',()=>{const rows=[{id:'one',source:'personal',isRead:false},{id:'two',source:'personal',isRead:false},{id:'old',source:'personal',isRead:true}] as AppNotification[];const next=settleDirectReplyRead(rows,'personal:one');assert.deepEqual(next.map(r=>[r.id,r.isRead]),[['two',false],['one',true],['old',true]]);assert.equal(rows[0].isRead,false);assert.equal(settleDirectReplyRead(next,'personal:one'),next)})

test('notification direct reply can send owned sticker with text, never mixes voice and sticker or accepts invalid ID',async()=>{
 assert.equal(directVoiceReplyAllowed(null,null,'owner-a','', 'sticker-1'),true)
 assert.equal(directVoiceReplyAllowed(permission,draft,'owner-a','hi','sticker-1'),false)
 assert.equal(directVoiceReplyAllowed(null,null,'owner-a','', 'x/y'),false)
 let calls=0;await sendDirectPostReply({target:direct,content:'😀',draft:null,permission:null,ownerKey:'owner-a',stickerId:'sticker-1',current:()=>true},{readBytes:async()=>{throw Error('unexpected audio')},upload:async()=>{throw Error('unexpected audio')},create:async(post,content,parent,voice,sticker)=>{assert.deepEqual([post,content,parent,voice,sticker],['post-a','😀','reply-a',undefined,'sticker-1']);calls++;return response}})
 assert.equal(calls,1)
})
