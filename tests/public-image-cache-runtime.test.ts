import assert from 'node:assert/strict'
import test from 'node:test'
import ts from 'typescript'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import * as policy from '../src/lib/public-image-cache-policy'
import * as heroPolicy from '../src/lib/home-hero-cache-policy'
const uid='cuser123456789', key='00000000-1111-2222-3333-444444444444'
const avatar=`https://media.ecfc.fans/media/avatars/${uid}/${key}/avatar-sm.webp`
const post=`https://media.ecfc.fans/media/content/${uid}/${key}/card.webp`
test('real scoped cache writes original bytes once; browsing cleanup preserves other partitions and mounted data',async()=>{
 const files=new Map<string,Uint8Array>();const now=Date.now()
 class Directory{exists=true;constructor(_base:unknown,public name:string){}create(){}list(){return [...files.keys()].filter(x=>x.startsWith(this.name+'/')).map(x=>new File(this,x.slice(this.name.length+1)))}}
 class File{constructor(public dir:Directory,public name:string){}get key(){return `${this.dir.name}/${this.name}`}get uri(){return `file:///cache/${this.key}`}get exists(){return files.has(this.key)}info(){return{size:files.get(this.key)?.length||0,modificationTime:now}}create(){files.set(this.key,new Uint8Array())}delete(){files.delete(this.key)}move(dest:File){files.set(dest.key,files.get(this.key)!);files.delete(this.key);this.name=dest.name}open(){return{writeBytes:(v:Uint8Array)=>{const prior=files.get(this.key)||new Uint8Array();const next=new Uint8Array(prior.length+v.length);next.set(prior);next.set(v,prior.length);files.set(this.key,next)},close:()=>{}}}}
 const bytes=new Uint8Array([82,73,70,70,4,0,0,0,87,69,66,80,1,2,3,4]);let reads=0,control='public,max-age=86400'
 const fetchMock=async(url:string,options:{credentials:string;redirect:string})=>{reads++;assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');return{ok:true,url,headers:new Headers({'Content-Type':'image/webp','Content-Length':String(bytes.length),'Cache-Control':control}),body:new ReadableStream({start(c){c.enqueue(bytes.slice(0,7));c.enqueue(bytes.slice(7));c.close()}})}}
 const imports:Record<string,unknown>={'expo-file-system':{File,Directory,Paths:{cache:'cache'}},'expo/fetch':{fetch:fetchMock},'./public-image-cache-policy':policy,'./home-hero-cache-policy':heroPolicy}
 const code=ts.transpileModule(readFileSync('src/lib/public-image-cache.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const exports={} as {loadPublicImage:(kind:policy.PublicImageCacheClass,uri:string)=>Promise<string|null>;peekPublicImage:(kind:policy.PublicImageCacheClass,uri:string)=>string|null;retainPublicImage:(kind:policy.PublicImageCacheClass,uri:string)=>()=>void;browsingCacheSize:()=>number;clearBrowsingImageCache:()=>Promise<{freed:number;skipped:number}>}
 runInNewContext(code,{exports,require:(id:string)=>imports[id],Promise,Map,Date,Uint8Array,AbortController,setTimeout,clearTimeout})
 const first=await Promise.all([exports.loadPublicImage('browse',post),exports.loadPublicImage('browse',post)]);assert.ok(first[0]);assert.equal(first[0],first[1]);assert.equal(reads,1)
 assert.equal(await exports.loadPublicImage('browse',post),first[0]);assert.equal(reads,1)
 const av=await exports.loadPublicImage('avatar',avatar);assert.ok(av);assert.equal(reads,2)
 files.set('ecfc-browse-public-v1/settings.json',bytes);files.set('ecfc-hero-public-v1/hero.webp',bytes);files.set('ecfc-browse-public-v1/unknown.dat',bytes)
 const release=exports.retainPublicImage('browse',post);assert.equal(exports.browsingCacheSize(),bytes.length)
 let cleared=await exports.clearBrowsingImageCache();assert.equal(cleared.freed,0);assert.equal(cleared.skipped,bytes.length);release()
 cleared=await exports.clearBrowsingImageCache();assert.equal(cleared.freed,bytes.length);assert.equal(cleared.skipped,0);assert.equal(exports.peekPublicImage('browse',post),null);assert.equal(exports.peekPublicImage('avatar',avatar),av)
 assert.ok(files.has('ecfc-browse-public-v1/settings.json'));assert.ok(files.has('ecfc-browse-public-v1/unknown.dat'));assert.ok(files.has('ecfc-hero-public-v1/hero.webp'))
 control='private,no-store';assert.equal(await exports.loadPublicImage('browse',post),null);assert.equal(exports.browsingCacheSize(),0)
 control='public,max-age=86400';const pending=exports.loadPublicImage('browse',post);const clearing=exports.clearBrowsingImageCache();await pending;await clearing;assert.equal(exports.browsingCacheSize(),0)
})
