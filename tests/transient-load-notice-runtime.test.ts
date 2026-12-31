import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {runInNewContext} from 'node:vm'
import ts from 'typescript'
import React from 'react'
const require=createRequire(import.meta.url)
const {create,act}=require('react-test-renderer') as {create:(element:React.ReactNode)=>{root:{findAllByProps:(props:Record<string,unknown>)=>{props:Record<string,unknown>}[];findAllByType:(type:string)=>{children:unknown[]}[]};unmount:()=>void};act:(fn:()=>void|Promise<void>)=>Promise<void>}
;(globalThis as typeof globalThis & {IS_REACT_ACT_ENVIRONMENT:boolean}).IS_REACT_ACT_ENVIRONMENT=true
const js=ts.transpileModule(readFileSync('src/components/TransientLoadNotice.tsx','utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText

test('actual centered toast coalesces simultaneous loading failures, auto-dismisses, and retries exactly once',async()=>{
 const timers=new Map<number,()=>void>();let nextTimer=0,blocked=false,retries=0
 const module={exports:{} as {TransientLoadNoticeProvider:React.ComponentType<React.PropsWithChildren>;useTransientLoadNotice:()=>{show:(notice:{id:symbol;retry?:()=>void})=>()=>void}}}
 const imports:Record<string,unknown>={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':{View:'View',Text:'Text',Pressable:'Pressable',StyleSheet:{create:(x:unknown)=>x,hairlineWidth:1}},'@/src/theme':{useAppTheme:()=>({colors:{surface:'#fff',border:'#ddd',text:'#111',accent:'#249'}})},'@/src/lib/native-popup-priority':{useNativePopupBlocked:()=>blocked}}
 runInNewContext(js,{module,exports:module.exports,require:(id:string)=>imports[id],Symbol,setTimeout:(fn:()=>void,ms:number)=>{assert.equal(ms,3500);const id=++nextTimer;timers.set(id,fn);return id},clearTimeout:(id:number)=>timers.delete(id)})
 const {TransientLoadNoticeProvider,useTransientLoadNotice}=module.exports
 let trigger:(()=>void)|undefined
 function Fixture(){const c=useTransientLoadNotice();React.useEffect(()=>{trigger=()=>{c.show({id:Symbol(),retry:()=>{retries++}});c.show({id:Symbol(),retry:()=>{retries+=10}})}},[c]);return null}
 let tree!:ReturnType<typeof create>;await act(()=>{tree=create(React.createElement(TransientLoadNoticeProvider,null,React.createElement(Fixture)))})
 await act(()=>trigger?.())
 assert.equal(tree.root.findAllByProps({accessibilityRole:'alert'}).length,1)
 assert.equal(tree.root.findAllByProps({accessibilityLabel:'重试'}).length,1)
 assert.ok(tree.root.findAllByType('Text').some(n=>n.children.includes('请稍后再试')))
 assert.equal(timers.size,1)
 await act(()=>{(tree.root.findAllByProps({accessibilityLabel:'重试'})[0].props.onPress as ()=>void)()})
 assert.equal(retries,1);assert.equal(tree.root.findAllByProps({accessibilityRole:'alert'}).length,0);assert.equal(timers.size,0)
 await act(()=>trigger?.());await act(()=>[...timers.values()][0]())
 assert.equal(tree.root.findAllByProps({accessibilityRole:'alert'}).length,0)
 await act(()=>tree.unmount());assert.equal(timers.size,0);blocked=true
})
