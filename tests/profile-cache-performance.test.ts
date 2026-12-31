import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import ts from 'typescript'
import * as model from '../src/lib/profile-view-model'
import {SessionReadCache} from '../src/lib/session-read-cache'
test('server public-modules card DTO maps real cover without a separate detail request or video download',()=>{
 const cover='/api/media/post-video/12345678-1234-1234-1234-123456789012/cover'
 const item={id:'post',isProfilePinned:true,mediaCount:3,media:[{type:'VIDEO',coverUrl:cover,coverCandidates:[cover,'/api/media/post-video/abcdefgh12345/cover','https://ecfc.fans/other.jpg']}]}
 const tile=model.profileTileFromModuleCover(item,'posts')!
 assert.equal(tile.postId,'post');assert.equal(tile.uri,cover);assert.equal(tile.isMultiImage,true);assert.equal(tile.isVideo,true);assert.equal(tile.isPinned,true);assert.equal(tile.coverCandidates,undefined)
 assert.equal(model.profileTileFromModuleCover({id:'bad',media:[{type:'VIDEO',coverUrl:'https://ecfc.fans/test.mp4'}]},'posts'),null)
 assert.equal(model.profileTileFromModuleCover({post:{id:'f',media:[{type:'LIVE_PHOTO',coverUrl:'/api/media/live-photo/abcdefgh12345/cover'}]}},'favorites')?.isVideo,false)
})
test('actual hydration only asks detail for missing covers and preserves server order',async()=>{
 const src=readFileSync('src/components/FullProfileV7View.tsx','utf8')
 const a=src.indexOf('async function hydrateModuleItems('),b=src.indexOf('// Private display snapshots',a)
 const js=ts.transpileModule(src.slice(a,b)+'\nhydrateModuleItems;', {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText
 const calls:string[][]=[]
 const hydrate=runInNewContext(js,{profileTileFromModuleItem:model.profileTileFromModuleItem,profileTileFromModuleCover:model.profileTileFromModuleCover,hydratePostIds:async(ids:string[])=>{calls.push(Array.from(ids));return ids.filter(id=>id!=='hidden').map(id=>({postId:id,uri:'https://ecfc.fans/fallback.webp'}))}}) as (items:unknown[],module:'posts')=>Promise<{postId:string}[]>
 const direct=(id:string)=>({id,media:[{type:'IMAGE',coverUrl:'https://ecfc.fans/cover.webp'}]})
 const results=await hydrate([direct('one'),{id:'fallback'},direct('three'),{id:'hidden'},direct('one')],'posts')
 assert.deepEqual(calls,[['fallback','hidden']]);assert.deepEqual(Array.from(results,x=>x.postId),['one','fallback','three'])
})
test('own profile display snapshot prefix invalidation leaves header intact and rejects old session writes',()=>{
 let generation=10;const cache=new SessionReadCache(()=>generation)
 cache.put('profile:uid','header',10);cache.put('posts:uid:published',['old'],10)
 cache.forgetPrefix('posts:');assert.equal(cache.peek('posts:uid:published',1000),null);assert.equal(cache.peek('profile:uid',1000),'header')
 generation++;cache.put('posts:uid:published',['old account'],10);assert.equal(cache.peek('posts:uid:published',1000),null);assert.equal(cache.peek('profile:uid',1000),null)
})
test('screen seeds own verified snapshot, leaves other profiles server-authorized, keeps cached grid during refresh',()=>{
 const src=readFileSync('src/components/FullProfileV7View.tsx','utf8')
 assert.match(src,/isSelf \? ownProfileCache\.peek<ProfileUiData>/)
 assert.match(src,/useState<ProfileUiData \| null>\(cachedProfile\)/)
 assert.match(src,/current\[id\]\.status === 'loaded' && \(isSelf \|\| loadedTargetKeyRef\.current === targetKey\)/)
 assert.match(src,/if \(canCache && revision === postSnapshotRevision\)/)
 assert.match(src,/contentRequestRef\.current\.get\(id\) === seq/)
})
