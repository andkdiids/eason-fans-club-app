import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { salonFeedPath,parseSalonFeed,parseSalonMine,parseSalonDetail,parseSalonComments,validateSalonFields,validateSalonFiles,canEditSalon,canShareSalon,salonEditBody,salonUploadFingerprint,type SalonFields,type SalonUploadFile } from '../src/features/salon/contracts'
import { appendUniqueSalonPosts,type SalonPostView } from '../src/features/salon/model'
import { createSalonApi,createSalonForm } from '../src/api/salon'
import type { ApiClient } from '../src/api/client'
const owner='owner-qa',other='other-qa'
const post=(id:string,author=owner,status:SalonPostView['status']='APPROVED'):SalonPostView=>({id,category:'MOBILE_WALLPAPER',title:'synthetic',content:'demo',status,rejectReason:null,createdAt:'2026-12-01T00:00:00Z',updatedAt:'2026-12-01T00:00:00Z',approvedAt:status==='APPROVED'?'2026-12-01T00:00:00Z':null,likeCount:7,commentCount:0,viewCount:21,likedByMe:false,author:{id:author,uid:1,nickname:'QA',avatarUrl:null},concert:null,media:[{id:'media-qa',originalUrl:null,previewUrl:'https://media.ecfc.fans/demo.png',thumbnailUrl:'https://media.ecfc.fans/demo-thumb.png',originalFilename:'demo.png',originalMimeType:'image/png',originalSize:20,originalAvailable:true,width:100,height:100,sortOrder:0}]})
const fields:SalonFields={category:'CONCERT',tourId:'tour',sessionId:'session',title:'hello',content:'demo'}
const options={tours:[{id:'tour',name:'tour',sessions:[{id:'session',title:null,concertDate:'2026-12-12',city:'city',countryOrRegion:null,venue:null,stageType:'INDOOR',sessionNumber:null}]}]}
const image:SalonUploadFile={uri:'file:///fixture.png',name:'fixture.png',mime:'image/png',size:120}
test('feed preserves Web category, sort, exact tour/session and server cursor; recommendation snapshot cannot drift',()=>{
 assert.equal(salonFeedPath({mode:'popular',category:'CONCERT',tourId:'tour',sessionId:'session',cursor:'abc/='}),'/api/salon/posts?mode=popular&sort=popular&category=CONCERT&concert=tour&session=session&cursor=abc%2F%3D')
 assert.throws(()=>salonFeedPath({mode:'recommend',category:'CONCERT'}))
 assert.throws(()=>salonFeedPath({mode:'recommend',cursor:'abc'}))
 assert.equal(salonFeedPath({mode:'recommend',cursor:'abc',feedSeed:'seed'}),'/api/salon/posts?mode=recommend&sort=latest&cursor=abc&feedSeed=seed')
 assert.deepEqual(appendUniqueSalonPosts([post('a')],[post('a'),post('b')]).map(p=>p.id),['a','b'])
})
test('private owner snapshots reject cross-account and nonpublic feed or detail; edit/share derive from actual status',()=>{
 assert.throws(()=>parseSalonFeed({posts:[post('a',owner,'PENDING')],hasMore:false,nextCursor:null,feedSeed:null}))
 assert.throws(()=>parseSalonMine({ok:true,posts:[post('a',other)]},owner))
 assert.equal(parseSalonMine({ok:true,posts:[post('a',owner,'PENDING')]},owner)[0].id,'a')
 assert.throws(()=>parseSalonDetail({ok:true,post:post('a',other,'REJECTED')},'a',owner))
 assert.throws(()=>parseSalonDetail({ok:true,post:post('wrong')},'a',owner))
 assert.equal(canEditSalon(post('a',other),owner),false)
 assert.equal(canShareSalon(post('a',owner,'PENDING')),false)
 assert.equal(canShareSalon(post('a',other)),true)
 assert.equal(salonEditBody(fields,post('a')).baseUpdatedAt,post('a').updatedAt)
 assert.throws(()=>parseSalonComments({ok:true,comments:[{id:'x',content:'x'}],hasMore:false,nextCursor:null}))
})
test('submission requires real concert/session according to existing category policy and validates original photo limits',()=>{
 assert.equal(validateSalonFields(fields,options),null)
 assert.ok(validateSalonFields({...fields,sessionId:'wrong'},options))
 assert.ok(validateSalonFields({...fields,category:'TIME_TRAVEL'},options))
 assert.ok(validateSalonFields({...fields,sessionId:''},options))
 assert.equal(validateSalonFields({...fields,category:'TIME_TRAVEL',tourId:'',sessionId:''},options),null)
 assert.equal(validateSalonFiles([image]),null)
 assert.ok(validateSalonFiles([]));assert.ok(validateSalonFiles(Array(10).fill(image)));assert.ok(validateSalonFiles([{...image,size:20*1024*1024+1}]));assert.ok(validateSalonFiles([{...image,name:'fake.gif',mime:'image/gif'}]));assert.ok(validateSalonFiles([{...image,mime:'image/jpeg'}]))
 const payload={...fields,files:[image],watermarkEnabled:true,watermarkOpacity:50,watermarkPosition:'BOTTOM_RIGHT' as const}
 assert.equal(salonUploadFingerprint(payload),salonUploadFingerprint({...payload}))
 assert.notEqual(salonUploadFingerprint(payload),salonUploadFingerprint({...payload,title:'changed'}))
})
test('actual adapter calls only authenticated existing routes and sends base edit version',async()=>{
 const calls:{method:string;path:string;body?:unknown;options?:unknown}[]=[]
 const client={
  get:async<T>(path:string,options?:unknown)=>{calls.push({method:'GET',path,options});return (path.endsWith('/mine')?{ok:true,posts:[post('a')]}:path.includes('/comments')?{ok:true,comments:[],hasMore:false,nextCursor:null}:path.includes('?')?{posts:[post('a')],hasMore:false,nextCursor:null,feedSeed:null}:{ok:true,post:post('a')}) as T},
  post:async<T>(path:string,body?:unknown,options?:unknown)=>{calls.push({method:'POST',path,body,options});return {ok:true} as T},
  patch:async<T>(path:string,body?:unknown,options?:unknown)=>{calls.push({method:'PATCH',path,body,options});return {ok:true} as T},
  delete:async<T>(path:string,options?:unknown)=>{calls.push({method:'DELETE',path,options});return {ok:true} as T},
 } as Pick<ApiClient,'get'|'post'|'patch'|'delete'>
 const api=createSalonApi(client)
 await api.feed({mode:'latest'});await api.mine(owner);await api.detail('a',owner);await api.comments('a','abc');await api.like('a');await api.comment('a','hello','parent');await api.edit('a',salonEditBody(fields,post('a')));await api.remove('a');await api.removeComment('comment');await api.view('a')
 assert.deepEqual(calls.map(c=>[c.method,c.path]),[['GET','/api/salon/posts?mode=latest&sort=latest'],['GET','/api/salon/posts/mine'],['GET','/api/salon/posts/a'],['GET','/api/salon/posts/a/comments?cursor=abc'],['POST','/api/salon/posts/a/like'],['POST','/api/salon/posts/a/comments'],['PATCH','/api/salon/posts/a'],['DELETE','/api/salon/posts/a'],['DELETE','/api/salon/comments/comment'],['POST','/api/salon/posts/a/view']])
 assert.ok(calls.every(c=>(c.options as {authenticated:boolean})?.authenticated===true))
 assert.deepEqual(calls[5].body,{content:'hello',parentId:'parent'})
})
test('native SDK57 multipart uses the original local file, stable submission key, and exact server field names',()=>{
 const old=globalThis.FormData
 const parts:{key:string;value:unknown}[]=[]
 class MockForm {append(key:string,value:unknown){parts.push({key,value})}}
 globalThis.FormData=MockForm as unknown as typeof FormData
 try{createSalonForm({...fields,files:[image],submissionKey:'same-key-retry',watermarkEnabled:true,watermarkOpacity:50,watermarkPosition:'BOTTOM_RIGHT'})
 assert.ok(parts.some(p=>p.key==='submissionKey'&&p.value==='same-key-retry'));assert.ok(parts.some(p=>p.key==='sessionId'&&p.value==='session'))
 const local=parts.find(p=>p.key==='file')!.value as {uri:string;name:string;type:string;bytes:()=>Promise<Uint8Array>}
 assert.equal(local.uri,image.uri);assert.equal(local.name,image.name);assert.equal(local.type,image.mime);assert.equal(typeof local.bytes,'function')
 }finally{globalThis.FormData=old}
})
test('native routes, explicit permission original fetch, and session/publishing guards are present',()=>{
 const source=(name:string)=>readFileSync(name,'utf8')
 for(const f of ['app/salon/index.tsx','app/salon/mine.tsx','app/salon/upload.tsx','app/salon/[postId]/index.tsx','app/salon/[postId]/edit.tsx'])assert.match(source(f),/SalonAuthGate/)
 assert.match(source('src/features/salon/shared-ui.tsx'),/key=\{user\.id\+':'\+sessionGeneration\}/)
 assert.match(source('src/features/salon/original.ts'),/Authorization:'Bearer '\+token/)
 assert.match(source('src/features/salon/original.ts'),/redirect:'error'/)
 assert.match(source('src/features/salon/editor.tsx'),/allowsEditing:false,quality:1/)
 assert.match(source('src/features/salon/editor.tsx'),/submission\.current\?\.fingerprint!==fingerprint/)
 assert.match(source('src/features/salon/detail.tsx'),/canShareSalon\(post\)/)
})

test('salon detail keeps the composer above the keyboard with a flexible scroll list',()=>{
 const detail=readFileSync('src/features/salon/detail.tsx','utf8')
 assert.match(detail,/KeyboardAvoidingView style=\{\{flex:1\}\} behavior=\{Platform\.OS==="ios"\?"padding":"height"\}/)
 assert.match(detail,/<FlatList style=\{\{flex:1\}\} data=\{comments\}/)
 assert.match(detail,/onPress=\{send\}\/><\/View><\/View><\/KeyboardAvoidingView>/)
})
