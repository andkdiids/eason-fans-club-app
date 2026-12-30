import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import * as compat from '../src/features/beethoven/core/compat'
import { paletteColor } from '../src/features/beethoven/core/color'
import { formatPublicUid } from '../src/lib/user-identity'
import { validateStickerAsset } from '../src/features/beethoven/core/sticker-creator'
import type * as community from '../src/features/beethoven/core/community-api'
const source=readFileSync('src/features/beethoven/core/community-api.ts','utf8')
const program=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
let response:unknown
const calls:{method:string;path:string;auth:unknown}[]=[]
const apiClient={
 get(path:string,auth:unknown){calls.push({method:'GET',path,auth});return Promise.resolve(response)},
 post(path:string,body:unknown,auth:unknown){calls.push({method:'POST',path,auth});return Promise.resolve(response)},
 delete(path:string,auth:unknown){calls.push({method:'DELETE',path,auth});return Promise.resolve(response)}
}
const exports={} as typeof community
runInNewContext(program,{exports,URLSearchParams,require:(path:string)=>path==='@/src/api/client'?{apiClient}:path==='@/src/lib/user-identity'?{formatPublicUid}:path==='./compat'?compat:(()=>{throw Error(path)})()})
const {studioCommunityApi:api,parsePublicProject,parsePublicDetail,parseGallery}=exports
const project={id:'abc',title:'fixture',toolSlug:'beads',creator:{id:'owner-a',uid:5,name:'A',avatar:null,description:null},visibility:'PUBLIC',reviewStatus:'APPROVED',likeCount:3,favoriteCount:2}
const data={version:2,tool:'beads',settings:compat.defaultBeadSettings,pattern:{width:1,height:1,palette:[paletteColor('MARD','221','R','red','#ff0000')],cells:[0]},completed:[],layers:compat.createDefaultLayerStack()}
test('gallery page 7 of 101 follows actual count and preserves server page/hasMore',async()=>{
 response={projects:[project],page:7,pageSize:16,total:101,hasMore:false}
 const result=await api.gallery('hot',7,'beads')
 assert.equal(result.page,7);assert.equal(result.total,101);assert.equal(result.hasMore,false)
 const url=new URL(calls.at(-1)!.path,'https://fixture.invalid')
 assert.equal(url.pathname,'/api/studio/gallery');assert.equal(url.searchParams.get('pageSize'),'16');assert.equal(url.searchParams.get('page'),'7');assert.equal(url.searchParams.get('sort'),'hot');assert.equal(url.searchParams.get('tool'),'beads')
 assert.equal((calls.at(-1)!.auth as {authenticated:boolean}).authenticated,true)
 assert.throws(()=>parseGallery({projects:[{...project,visibility:'PRIVATE'}],page:1,pageSize:16,total:1,hasMore:false}))
 assert.throws(()=>parseGallery({projects:[project],page:-1,pageSize:16,total:1,hasMore:false}))
})
test('public project detail rejects wrong IDs, owner drafts and malformed figures, discards reference layer',async()=>{
 const privateLayers=compat.createDefaultLayerStack()
 privateLayers.layers=privateLayers.layers.map(layer=>layer.kind==='reference-image'?{...layer,imageUrl:'https://fixture.invalid/private.jpg'}:layer)
 response={ok:true,project:{...project,data:{...data,layers:privateLayers}}}
 const result=await api.detail('abc')
 assert.equal(calls.at(-1)!.path,'/api/studio/projects/abc/public')
 assert.equal(result.data.pattern.cells[0],0)
 assert.equal(result.data.layers.layers.find(l=>l.kind==='reference-image')?.imageUrl,null)
 assert.throws(()=>parsePublicDetail(response,'other'))
 assert.throws(()=>parsePublicProject({...project,reviewStatus:'PENDING'}))
 assert.throws(()=>parsePublicDetail({ok:true,project:{...project,data:{}}},'abc'))
 assert.throws(()=>parsePublicProject({...project,creator:{...project.creator,uid:0}}))
})
test('author records use formatted public UID and interactions use id-bound transport',async()=>{
 response={items:[],pagination:{page:2,pageSize:5,total:0,hasMore:false}}
 await api.author(5,2)
 assert.equal(calls.at(-1)!.path,'/api/users/00005/studio-works?page=2')
 response={ok:true}
 await api.interact('abc','favorite',true);assert.equal(calls.at(-1)!.method,'POST');assert.equal(calls.at(-1)!.path,'/api/studio/projects/abc/favorite')
 await api.interact('abc','like',false);assert.equal(calls.at(-1)!.method,'DELETE');assert.equal(calls.at(-1)!.path,'/api/studio/projects/abc/like')
 await api.publish('abc');assert.equal(calls.at(-1)!.path,'/api/studio/projects/abc/publish')
 assert.throws(()=>api.remove('../wrong'))
 await api.remove('abc');assert.equal(calls.at(-1)!.method,'DELETE')
})
test('sticker originals retain GIF and APNG while cover refuses animation and oversized input',()=>{
 const gif={uri:'file:///tmp/a.gif',name:'a.gif',mime:'image/gif',size:123}
 assert.equal(validateStickerAsset(gif).mime,'image/gif')
 assert.equal(validateStickerAsset({...gif,name:'a.apng',mime:'image/apng'}).mime,'image/apng')
 assert.throws(()=>validateStickerAsset(gif,true))
 assert.throws(()=>validateStickerAsset({...gif,size:21*1024*1024}))
 assert.throws(()=>validateStickerAsset({...gif,uri:'https://fixture.invalid/a.gif'}))
 assert.equal(validateStickerAsset({...gif,name:'a.jpg',mime:'image/jpg'},true).mime,'image/jpeg')
})
test('native navigation exposes plaza, own work, revenue, creation, profile public works, and exact history route',()=>{
 const read=(path:string)=>readFileSync(path,'utf8')
 const home=read('app/beethoven/index.tsx')
 for(const route of ['/beethoven/gallery','/beethoven/my','/creator-revenue','/beethoven/stickers','/avatar-frame-editor'])assert.ok(home.includes(route))
 assert.match(read('app/beethoven/gallery.tsx'),/studioCommunityApi\.gallery\(sort,requested,tool\)/)
 assert.match(read('src/components/FullProfileV7View.tsx'),/<StudioAuthorWorks uid=\{uid\}/)
 assert.match(read('app/profile-history.tsx'),/pendingStudioId/)
 const privateSubmit=read('app/beethoven/preview.tsx')
 assert.match(privateSubmit,/studioCommunityApi\.publish\(result\.project\.id\)/)
 const sticker=read('app/beethoven/stickers.tsx')
 assert.match(sticker,/form\.append\('stickerFiles',new File\(file\.uri\)/)
 assert.match(sticker,/setUncertain\(true\)/)
 assert.match(read('app/beethoven/sticker-edit/[packId].tsx'),/pack\?\.status!==\'REJECTED\'/)
})
