import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import type {ApiClient} from '../src/api/client'
import {readFriendRemark,saveFriendRemark} from '../src/api/friend-remark'
const target={uid:211,userId:'friend-id',viewerId:'viewer-id'}
const row={uid:211,id:'friend-id',relationshipStatus:'FRIEND',friendRemark:'甲'}
const getClient=(result:unknown,calls:unknown[]=[])=>({get:async(path:string,options:unknown)=>{calls.push({path,options});return result}}) as unknown as Pick<ApiClient,'get'>
const patchClient=(result:unknown,calls:unknown[]=[])=>({patch:async(path:string,body:unknown,options:unknown)=>{calls.push({path,body,options});return result}}) as unknown as Pick<ApiClient,'patch'>
test('friend remark reads only exact UID, authenticated owner and canonical mutual friend',async()=>{
 const calls:unknown[]=[];assert.equal(await readFriendRemark(target,getClient({viewerId:'viewer-id',results:[row]},calls)),'甲')
 assert.deepEqual(calls,[{path:'/api/friends/list?exactUid=00211',options:{authenticated:true}}])
 assert.equal(await readFriendRemark(target,getClient({viewerId:'viewer-id',results:[{...row,friendRemark:null}]})),null)
})
test('remark read fails closed on cross-account, ambiguous old API, wrong ID or no current mutual relation',async()=>{
 for(const result of [{results:[row]},{viewerId:'other',results:[row]},{viewerId:'viewer-id',results:[{...row,id:'other'}]},{viewerId:'viewer-id',results:[{...row,uid:212}]},{viewerId:'viewer-id',results:[{...row,relationshipStatus:'NONE'}]},{viewerId:'viewer-id',results:[{...row,friendRemark:undefined}]}])await assert.rejects(readFriendRemark(target,getClient(result)))
 await assert.rejects(readFriendRemark({...target,viewerId:'friend-id'},getClient({})))
})
test('remark save uses private target internal ID, trims and allows clearing, requires committed response',async()=>{
 const calls:unknown[]=[];assert.equal(await saveFriendRemark(target,' 甲 ',patchClient({ok:true,data:{remark:'甲'}},calls)),'甲');assert.equal(await saveFriendRemark(target,' ',patchClient({ok:true,data:{remark:null}},calls)),null)
 assert.deepEqual(calls,[{path:'/api/friends/friend-id/remark',body:{remark:'甲'},options:{authenticated:true}},{path:'/api/friends/friend-id/remark',body:{remark:''},options:{authenticated:true}}])
 await assert.rejects(saveFriendRemark(target,'a'.repeat(21),patchClient({})));await assert.rejects(saveFriendRemark(target,'甲',patchClient({ok:true})))
})
test('native remark editor shows only for mutual friends, fences stale account responses and does not allow editing before verification',()=>{
 const editor=readFileSync('src/components/ProfileFriendRemarkAction.tsx','utf8'),shared=readFileSync('src/components/FullProfileView.tsx','utf8'),screen=readFileSync('src/components/FullProfileV7View.tsx','utf8')
 assert.match(shared,/state === 'MUTUAL' && remarkTarget/);assert.match(screen,/remarkTarget=\{\{uid:profile.uid,userId:profile.id\}\}/)
 assert.match(editor,/key=\{`\$\{user.id\}:\$\{sessionGeneration\}:\$\{userId\}:\$\{uid\}`\}/);assert.match(editor,/generation===apiClient.getSessionGeneration\(\)/);assert.match(editor,/if\(status!=='ready'\|\|saving.current/);assert.match(editor,/editable=\{status==='ready'\}/)
})
