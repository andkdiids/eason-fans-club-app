import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import React from 'react'
import Renderer, { act } from 'react-test-renderer'
import ts from 'typescript'
import * as media from '../src/lib/private-review-media'

const source=readFileSync(new URL('../src/components/useProtectedReviewImage.ts',import.meta.url),'utf8')
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText
const png=Uint8Array.from([137,80,78,71,13,10,26,10,1,2,3])
type Result={uri?:string;failed:boolean;pending:boolean;retry:()=>void}
function harness(){
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
 let generation=1, token='fixture-a', id=0
 let handler:(url:string,init:RequestInit)=>Promise<unknown>=async(url)=>response(url,png)
 const calls:{url:string;headers:Headers;redirect?:RequestRedirect;credentials?:RequestCredentials}[]=[]
 const files=new Map<string,Uint8Array>()
 class LocalFile{
   uri:string
   constructor(_base:unknown,name:string){this.uri='file:///private-qa/'+name}
   get exists(){return files.has(this.uri)}
   create(){files.set(this.uri,new Uint8Array())}
   write(bytes:Uint8Array){files.set(this.uri,new Uint8Array(bytes))}
   delete(){files.delete(this.uri)}
 }
 function response(url:string,bytes:Uint8Array,extra:Record<string,unknown>={}){
   return {ok:true,redirected:false,url,headers:new Headers({'content-type':'image/png','content-length':String(bytes.length)}),
     body:new ReadableStream<Uint8Array>({start(c){c.enqueue(bytes);c.close()}}),...extra}
 }
 const context={module:{exports:{} as {useProtectedReviewImage:(candidate:boolean,uri:string|undefined,id:string|undefined)=>Result}},setTimeout,clearTimeout,AbortController,Uint8Array,Headers}
 const modules:Record<string,unknown>={
   react:React,'expo-file-system':{File:LocalFile,Paths:{cache:'/private-qa'}},'expo-crypto':{randomUUID:()=>String(++id)},
   'expo/fetch':{fetch:async(url:string,init:RequestInit)=>{calls.push({url,headers:new Headers(init.headers),redirect:init.redirect,credentials:init.credentials});return handler(url,init)}},
   '@/src/api/client':{apiClient:{getAccessToken:()=>token,getSessionGeneration:()=>generation,getProtectedMediaHeaders:()=>({'X-Fixture-Beta':'fixture'})}},
   '@/src/config/env':{env:{apiBaseUrl:'https://ecfc.fans'}},'@/src/auth/AuthProvider':{useAuth:()=>({sessionGeneration:generation})},
   '@/src/lib/private-review-media':media,
 }
 runInNewContext(compiled,{...context,exports:context.module.exports,require:(name:string)=>modules[name]})
 let latest:Result
 const Hook=({uri='https://ecfc.fans/api/studio/frame-assets/asset1',assetId='asset1'}:{uri?:string;assetId?:string})=>{
   latest=context.module.exports.useProtectedReviewImage(true,uri,assetId)
   return null
 }
 return {Hook,files,calls,response,get result(){return latest!},setHandler(fn:typeof handler){handler=fn},changeSession(){generation++;token='fixture-b'}}
}

test('protected review loader sends credentials only to an exact route and removes unique files on disposal',async t=>{
 const h=harness();let tree!:Renderer.ReactTestRenderer
 await act(async()=>{tree=Renderer.create(React.createElement(h.Hook,{}))})
 t.after(async()=>{await act(async()=>tree.unmount())})
 assert.equal(h.calls.length,1);assert.equal(h.calls[0].headers.get('authorization'),'Bearer fixture-a')
 assert.equal(h.calls[0].redirect,'error');assert.equal(h.calls[0].credentials,'omit')
 assert.ok(h.result.uri);assert.deepEqual(Buffer.from(h.files.get(h.result.uri!)!),Buffer.from(png))
 await act(async()=>tree.update(React.createElement(h.Hook,{uri:'https://other.example/api/studio/frame-assets/asset1'})))
 assert.equal(h.calls.length,1);assert.equal(h.result.failed,true);assert.equal(h.result.uri,undefined);assert.equal(h.files.size,0)
})

test('old protected bytes arriving after account switch never become current even if transport ignores abort',async t=>{
 const h=harness();let resolveOld!:(x:unknown)=>void;let first=true
 h.setHandler(async(url)=>{if(first){first=false;return new Promise(r=>{resolveOld=r})}return h.response(url,png)})
 let tree!:Renderer.ReactTestRenderer
 await act(async()=>{tree=Renderer.create(React.createElement(h.Hook,{}))})
 t.after(async()=>{await act(async()=>tree.unmount())})
 assert.equal(h.result.pending,true)
 h.changeSession()
 await act(async()=>{tree.update(React.createElement(h.Hook,{}))})
 const current=h.result.uri;assert.ok(current);assert.equal(h.calls[1].headers.get('authorization'),'Bearer fixture-b')
 await act(async()=>{resolveOld(h.response(h.calls[0].url,Uint8Array.from([...png,99])))})
 assert.equal(h.result.uri,current);assert.deepEqual(Buffer.from(h.files.get(current!)!),Buffer.from(png));assert.equal(h.files.size,1)
})

test('denied, redirected and invalid bytes fail closed; explicit retry can display valid bytes',async t=>{
 const h=harness();let count=0
 h.setHandler(async(url)=>{count++;if(count===1)return h.response(url,png,{ok:false});if(count===2)return h.response(url,png,{redirected:true,url:'https://other.example/'});if(count===3)return h.response(url,new TextEncoder().encode('<html>not an image</html>'));return h.response(url,png)})
 let tree!:Renderer.ReactTestRenderer
 await act(async()=>{tree=Renderer.create(React.createElement(h.Hook,{}))})
 t.after(async()=>{await act(async()=>tree.unmount())})
 for(let i=0;i<3;i++){assert.equal(h.result.failed,true);assert.equal(h.files.size,0);await act(async()=>h.result.retry())}
 assert.ok(h.result.uri);assert.equal(h.calls.length,4);assert.equal(h.files.size,1)
})
