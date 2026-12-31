import assert from 'node:assert/strict'
import test from 'node:test'
import ts from 'typescript'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import * as policy from '../src/lib/home-hero-cache-policy'

const key='00000000-1111-2222-3333-444444444444'
const source='https://media.ecfc.fans/media/page-visuals/home-1-mobile/optimized/'+key+'/hero.webp'
const gif='https://media.ecfc.fans/media/page-visuals/home-2-mobile/optimized/'+key+'.gif'
test('cache only official immutable public Hero URLs, reject protected or signed media',()=>{
 assert.ok(policy.publicHeroCacheName(source)?.endsWith('hero.webp'))
 assert.ok(policy.publicHeroCacheName(gif)?.endsWith('.gif'))
 for(const bad of [source+'?sig=secret',source+'#x',source.replace('media.ecfc.fans','fake-media.ecfc.fans'),source.replace('home-1-mobile','other-private'),source.replace('/optimized/','/original/'),'https://ecfc.fans/api/media/live-photo/x/cover','https://media.ecfc.fans/media/page-visuals/home-1-mobile/optimized/not-versioned.webp'])assert.equal(policy.publicHeroCacheName(bad),null)
})
test('real byte cache loader coalesces, uses original image bytes, rejects invalid response and enforces maximum',async()=>{
 const fileData=new Map<string,Uint8Array>()
 const now=Date.now()
 class Directory{
   exists=true
   constructor(_base:unknown,public name:string){}
   create(){}
   list(){return [...fileData.keys()].map(name=>new File(this,name))}
 }
 class File{
   constructor(_directory:unknown,public name:string){}
   get uri(){return 'file:///cache/'+this.name}
   get exists(){return fileData.has(this.name)}
   info(){return {size:fileData.get(this.name)?.length||0,modificationTime:now}}
   create(){fileData.set(this.name,new Uint8Array())}
   delete(){fileData.delete(this.name)}
   move(dest:File){fileData.set(dest.name,fileData.get(this.name)!);fileData.delete(this.name);this.name=dest.name}
   open(){return {writeBytes:(chunk:Uint8Array)=>{const prior=fileData.get(this.name)||new Uint8Array();const next=new Uint8Array(prior.length+chunk.length);next.set(prior);next.set(chunk,prior.length);fileData.set(this.name,next)},close:()=>{}}}
 }
 const bytes=new Uint8Array([82,73,70,70,4,0,0,0,87,69,66,80,1,2,3,4])
 let reads=0,mode:'good'|'bad'|'huge'='good'
 const fetchMock=async(url:string,opts:{credentials:string;redirect:string})=>{
   reads++;assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error')
   const body=mode==='bad'?new Uint8Array(12):bytes
   const stream=new ReadableStream<Uint8Array>({start(c){c.enqueue(body.slice(0,5));c.enqueue(body.slice(5));c.close()}})
   return {ok:true,url,headers:new Headers({'Content-Type':'image/webp','Content-Length':String(mode==='huge'?policy.HERO_MAX_FILE_BYTES+1:body.length)}),body:stream}
 }
 const imports:Record<string,unknown>={'expo-file-system':{File,Directory,Paths:{cache:'cache'}},'expo/fetch':{fetch:fetchMock},'./home-hero-cache-policy':policy}
 const code=ts.transpileModule(readFileSync('src/lib/home-hero-media-cache.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const module={exports:{} as {cacheHeroMedia:(url:string)=>Promise<string|null>;getCachedHeroMedia:(url:string)=>string|null;discardHeroMedia:(url:string)=>void}}
 runInNewContext(code,{module,exports:module.exports,require:(name:string)=>imports[name],Promise,Map,Uint8Array,AbortController,setTimeout,clearTimeout,Date})
 const a=module.exports
 assert.equal(a.getCachedHeroMedia(source),null)
 const both=await Promise.all([a.cacheHeroMedia(source),a.cacheHeroMedia(source)])
 assert.ok(both[0]?.startsWith('file:///cache/'));assert.equal(both[0],both[1]);assert.equal(reads,1)
 assert.deepEqual(fileData.get(policy.publicHeroCacheName(source)!),bytes)
 assert.equal(await a.cacheHeroMedia(source),both[0]);assert.equal(reads,1)
 assert.equal(await a.cacheHeroMedia(source+'?private=true'),null);assert.equal(reads,1)
 a.discardHeroMedia(source);assert.equal(a.getCachedHeroMedia(source),null)
 mode='bad';assert.equal(await a.cacheHeroMedia(source),null);assert.equal(fileData.size,0)
 mode='huge';assert.equal(await a.cacheHeroMedia(source),null);assert.equal(fileData.size,0)
})
