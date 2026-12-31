import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import React from 'react'
import Renderer,{act} from 'react-test-renderer'
import ts from 'typescript'
import {SessionReadCache} from '../src/lib/session-read-cache'
test('EasMusic catalogue reuses the authorized route and fences changed route, account and denied refresh',async()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
 const source=readFileSync('src/features/easmusic/screens.tsx','utf8')
 const start=source.indexOf('type Resource<T>'),end=source.indexOf('function useIdParam',start)
 const code=ts.transpileModule(source.slice(start,end)+'\nexports.useResource=useResource',{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 let generation=1,authGeneration=1,calls=0,fail=false
 const exports:{useResource?: (loader:()=>Promise<string>,key:string)=>{data:string|null;reload:()=>void;error:string|null}}={}
 runInNewContext(code,{exports,SessionReadCache,apiClient:{getSessionGeneration:()=>generation},useAuth:()=>({sessionGeneration:authGeneration}),useState:React.useState,useCallback:React.useCallback,useFocusEffect:(effect:React.EffectCallback)=>React.useEffect(effect,[effect]),getUserFacingErrorMessage:()=> 'test error'})
 let latest:ReturnType<NonNullable<typeof exports.useResource>>|undefined
 const loader=async()=>{calls++;if(fail)throw Object.assign(new Error('denied'),{status:403});return 'account-'+generation+'-result-'+calls}
 function Probe({id}:{id:string}){ latest=exports.useResource!(loader,id);return React.createElement('View',null,latest.data)}
 let tree!:Renderer.ReactTestRenderer
 await act(async()=>{tree=Renderer.create(React.createElement(Probe,{id:'album:x'}));await Promise.resolve()})
 assert.equal(latest?.data,'account-1-result-1')
 await act(async()=>tree.unmount())
 await act(async()=>{tree=Renderer.create(React.createElement(Probe,{id:'album:x'}));await Promise.resolve()})
 assert.equal(latest?.data,'account-1-result-1');assert.equal(calls,1)
 await act(async()=>{tree.update(React.createElement(Probe,{id:'song:x'}));await Promise.resolve()})
 assert.equal(latest?.data,'account-1-result-2')
 generation++;authGeneration++
 await act(async()=>{tree.update(React.createElement(Probe,{id:'album:x'}));await Promise.resolve()})
 assert.equal(latest?.data,'account-2-result-3')
 fail=true
 await act(async()=>{latest?.reload();await Promise.resolve()})
 assert.equal(latest?.data,null);assert.equal(latest?.error,'test error')
 await act(async()=>tree.unmount())
})
