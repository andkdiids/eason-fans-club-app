import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import * as rules from '../src/lib/anywhere-door'

test('actual API adapter preserves retry identity across restart and clears it only after commit acknowledgement',async()=>{
  const secure=new Map<string,string>(),keys:string[]=[];let fail=true
  const apiClient={getSessionGeneration:()=>0,post:async(_path:string,_body:unknown,options:{headers:Record<string,string>;authenticated:boolean})=>{
    assert.equal(options.authenticated,true);keys.push(options.headers['Idempotency-Key']);if(fail)throw Error('lost response');return{comment:{id:'committed'}}
  }}
  function load(){
    const module={exports:{}} as {exports:{anywhereDoorApi:{comment:(user:string,post:string,text:string)=>Promise<unknown>}}}
    const imports:Record<string,unknown>={'@/src/api/client':{apiClient},'@/src/lib/anywhere-door':rules,'expo-crypto':{randomUUID,CryptoDigestAlgorithm:{SHA256:'SHA-256'},digestStringAsync:async(_algorithm:string,value:string)=>createHash('sha256').update(value).digest('hex')},'expo-secure-store':{getItemAsync:async(key:string)=>secure.get(key)||null,setItemAsync:async(key:string,value:string)=>{secure.set(key,value)},deleteItemAsync:async(key:string)=>{secure.delete(key)}}}
    const code=ts.transpileModule(readFileSync('src/api/anywhere-door.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
    runInNewContext(code,{module,exports:module.exports,require:(name:string)=>{if(!(name in imports))throw Error('unexpected adapter dependency');return imports[name]},URLSearchParams})
    return module.exports.anywhereDoorApi
  }
  await assert.rejects(load().comment('user-a','post-a','draft'))
  assert.equal(secure.size,1);assert.ok(![...secure.values()].some(value=>value.includes('draft')))
  fail=false;await load().comment('user-a','post-a','draft')
  assert.equal(keys[0],keys[1]);assert.equal(secure.size,0)
  await load().comment('user-a','post-a','draft');assert.notEqual(keys[1],keys[2])
})

test('account switch during retry-key preparation never sends the old draft with the new session',async()=>{
  let generation=0,posts=0,release!:()=>void,entered!:()=>void
  const ready=new Promise<void>(resolve=>{entered=resolve})
  const storage=new Promise<null>(resolve=>{release=()=>resolve(null)})
  const apiClient={getSessionGeneration:()=>generation,post:async()=>{posts++;return{comment:{id:'wrong-account-write'}}}}
  const module={exports:{}} as {exports:{anywhereDoorApi:{comment:(user:string,post:string,text:string)=>Promise<unknown>}}}
  const imports:Record<string,unknown>={'@/src/api/client':{apiClient},'@/src/lib/anywhere-door':rules,'expo-crypto':{randomUUID,CryptoDigestAlgorithm:{SHA256:'SHA-256'},digestStringAsync:async(_algorithm:string,value:string)=>createHash('sha256').update(value).digest('hex')},'expo-secure-store':{getItemAsync:()=>{entered();return storage},setItemAsync:async()=>{},deleteItemAsync:async()=>{}}}
  const code=ts.transpileModule(readFileSync('src/api/anywhere-door.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  runInNewContext(code,{module,exports:module.exports,require:(name:string)=>imports[name],URLSearchParams})
  const submit=module.exports.anywhereDoorApi.comment('old-user','post','old draft')
  await ready;generation++;release()
  await assert.rejects(submit,/账号状态已变化/)
  assert.equal(posts,0)
})
