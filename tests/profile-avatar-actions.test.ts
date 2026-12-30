import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import React from 'react'
import Renderer,{act} from 'react-test-renderer'
import ts from 'typescript'
const source=readFileSync(new URL('../src/components/useProfileAvatarActions.ts',import.meta.url),'utf8')
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText

test('avatar action menu is owner-only and refuses old-account or duplicate picker actions',async t=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
 let generation=1,edits=0,refreshes=0,picks=0
 const alerts:{title:string;buttons:{text:string;onPress?:()=>void}[]}[]=[]
 const pending:{resolve:(url:string)=>void;current:()=>boolean}[]=[]
 const modules={
  react:React,'react-native':{Alert:{alert:(title:string,_message:unknown,buttons:{text:string;onPress?:()=>void}[]=[])=>alerts.push({title,buttons})}},
  '@/src/api/client':{apiClient:{getSessionGeneration:()=>generation},getUserFacingErrorMessage:()=> 'fixture'},
  '@/src/lib/profile-image-picker':{pickAndUploadProfileImage:(_kind:string,current:()=>boolean)=>{picks++;return new Promise<string>(resolve=>pending.push({resolve,current}))}},
 } as Record<string,unknown>
 const module={exports:{} as {useProfileAvatarActions:(enabled:boolean,onEdit:()=>void,onRefresh:()=>void,present:(actions:{text:string;onPress?:()=>void}[])=>void)=>()=>void}}
 runInNewContext(compiled,{module,exports:module.exports,require:(name:string)=>modules[name]})
 let open!:()=>void
 const Hook=({enabled}:{enabled:boolean})=>{open=module.exports.useProfileAvatarActions(enabled,()=>{edits++},()=>{refreshes++},buttons=>alerts.push({title:'头像',buttons}));return null}
 let tree!:Renderer.ReactTestRenderer
 await act(async()=>{tree=Renderer.create(React.createElement(Hook,{enabled:false}))})
 t.after(async()=>{await act(async()=>tree.unmount())})
 open();assert.equal(alerts.length,0)
 await act(async()=>tree.update(React.createElement(Hook,{enabled:true})))
 open();assert.deepEqual(JSON.stringify(alerts[0].buttons.map(b=>b.text)),JSON.stringify(['编辑资料','更换头像','取消']))
 alerts[0].buttons[0].onPress?.();assert.equal(edits,1);assert.equal(picks,0)
 alerts[0].buttons[1].onPress?.();alerts[0].buttons[1].onPress?.();assert.equal(picks,1)
 assert.equal(pending[0].current(),true)
 generation++
 const oldOpen=open
 oldOpen();alerts[0].buttons[0].onPress?.();alerts[0].buttons[1].onPress?.()
 assert.equal(alerts.length,1);assert.equal(edits,1);assert.equal(picks,1);assert.equal(pending[0].current(),false)
 await act(async()=>tree.update(React.createElement(Hook,{enabled:true})))
 open();alerts[1].buttons[1].onPress?.();assert.equal(picks,2)
 await act(async()=>{pending[0].resolve('old-photo')})
 assert.equal(refreshes,0)
 await act(async()=>{pending[1].resolve('new-photo')})
 assert.equal(refreshes,1)
})
