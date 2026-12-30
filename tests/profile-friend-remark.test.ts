import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import type {ApiClient} from '../src/api/client'
import {readFriendRemark,saveFriendRemark} from '../src/api/friend-remark'
const target={uid:211,userId:'friend-id',viewerId:'viewer-id'}
const row={uid:211,id:'friend-id',relationshipStatus:'FRIEND',friendRemark:'甲'}
const getClient=(result:unknown,calls:unknown[]=[])=>({get:async(path:string,options:unknown)=>{calls.push({path,options});return result}}) as unknown as Pick<ApiClient,'get'>
const patchClient=(result:unknown,calls:unknown[]=[])=>({patch:async(path:string,body:unknown,options:unknown)=>{calls.push({path,body,options});return result}}) as unknown as Pick<ApiClient,'patch'>
test('friend remark reads only exact UID, authenticated owner and canonical mutual friend',async()=>{
 const calls:unknown[]=[];assert.equal(await readFriendRemark(target,getClient({viewerId:'viewer-id',results:[row]},calls)),'甲')
 assert.deepEqual(calls,[{path:'/api/friends/list?exactUid=00211',options:{authenticated:true}}])
 assert.equal(await readFriendRemark(target,getClient({viewerId:'viewer-id',results:[{...row,friendRemark:null}]})),null)
})
test('remark read fails closed on cross-account, ambiguous old API, wrong ID or no current mutual relation',async()=>{
 for(const result of [{results:[row]},{viewerId:'other',results:[row]},{viewerId:'viewer-id',results:[{...row,id:'other'}]},{viewerId:'viewer-id',results:[{...row,uid:212}]},{viewerId:'viewer-id',results:[{...row,relationshipStatus:'NONE'}]},{viewerId:'viewer-id',results:[{...row,friendRemark:undefined}]}])await assert.rejects(readFriendRemark(target,getClient(result)))
 await assert.rejects(readFriendRemark({...target,viewerId:'friend-id'},getClient({})))
})
test('remark save uses private target internal ID, trims and allows clearing, requires committed response',async()=>{
 const calls:unknown[]=[];assert.equal(await saveFriendRemark(target,' 甲 ',patchClient({ok:true,data:{remark:'甲'}},calls)),'甲');assert.equal(await saveFriendRemark(target,' ',patchClient({ok:true,data:{remark:null}},calls)),null)
 assert.deepEqual(calls,[{path:'/api/friends/friend-id/remark',body:{remark:'甲'},options:{authenticated:true}},{path:'/api/friends/friend-id/remark',body:{remark:''},options:{authenticated:true}}])
 await assert.rejects(saveFriendRemark(target,'a'.repeat(21),patchClient({})));await assert.rejects(saveFriendRemark(target,'甲',patchClient({ok:true})))
})
test('native remark editor shows only for mutual friends, fences stale account responses and does not allow editing before verification',()=>{
 const editor=readFileSync('src/components/ProfileFriendRemarkAction.tsx','utf8'),shared=readFileSync('src/components/FullProfileView.tsx','utf8'),screen=readFileSync('src/components/FullProfileV7View.tsx','utf8')
 assert.match(shared,/state === 'MUTUAL' && remarkTarget/);assert.match(screen,/remarkTarget=\{\{uid:profile.uid,userId:profile.id\}\}/)
 assert.match(editor,/key=\{`\$\{user.id\}:\$\{sessionGeneration\}:\$\{userId\}:\$\{uid\}`\}/);assert.match(editor,/generation===apiClient.getSessionGeneration\(\)/);assert.match(editor,/if\(status!=='ready'\|\|saving.current/);assert.match(editor,/editable=\{status==='ready'\}/)
})

test('successful current-session remark save reloads the contact directory without exchanging private aliases',async()=>{
 const {subscribeFriendRemarkChange,publishFriendRemarkChange}=await import('../src/lib/friend-remark-events')
 const events:number[]=[];const unsub=subscribeFriendRemarkChange(generation=>events.push(generation));publishFriendRemarkChange(31);unsub();publishFriendRemarkChange(32);assert.deepEqual(events,[31])
 const editor=readFileSync('src/components/ProfileFriendRemarkAction.tsx','utf8'),directory=readFileSync('src/components/active/ActiveContactsPanel.tsx','utf8')
 assert.match(editor,/if\(current\(ticket\)\)\{publishFriendRemarkChange\(generation\)/)
 assert.match(directory,/generation!==accountGeneration.current \|\| !isCurrent\(\)/)
 assert.match(directory,/directoryCache.clear\(cacheScope\)[\s\S]{0,130}requestSerial.current \+= 1/)
 assert.match(directory,/if \(active\) void load\(false,true\)/)
})

test('actual remark modal waits for private read, preserves draft on failed save and fences late previous-account data',async()=>{
 const React=(await import('react')).default,Renderer=(await import('react-test-renderer')).default,{act}=await import('react-test-renderer'),ts=(await import('typescript')).default,{runInNewContext}=await import('node:vm')
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});let userId='viewer-id',generation=1;const deferred:{current:((value:string|null)=>void)|null}={current:null};let fail=true;const sent:unknown[]=[],changes:number[]=[]
 const symbols={ActivityIndicator:'ActivityIndicator',KeyboardAvoidingView:'KeyboardAvoidingView',Modal:'Modal',Platform:{OS:'android'},Pressable:'Pressable',StyleSheet:{create:(x:unknown)=>x,absoluteFill:{},hairlineWidth:1},Text:'Text',TextInput:'TextInput',View:'View'}
 const modules:Record<string,unknown>={react:React,'react/jsx-runtime':await import('react/jsx-runtime'),'react-native':symbols,'@/src/api/client':{apiClient:{getSessionGeneration:()=>generation},getUserFacingErrorMessage:()=>"失败"},'@/src/api/friend-remark':{readFriendRemark:()=>new Promise<string|null>(resolve=>{deferred.current=resolve}),saveFriendRemark:async(t:unknown,v:string)=>{sent.push([t,v]);if(fail)throw Error('failed');return v}},'@/src/auth/AuthProvider':{useAuth:()=>({status:'authenticated',user:{id:userId},sessionGeneration:generation})},'@/src/lib/native-popup-priority':{useNativePopupBlocker:()=>undefined},'@/src/lib/friend-remark-events':{publishFriendRemarkChange:(g:number)=>changes.push(g)},'@/src/theme':{useAppTheme:()=>({colors:{text:'#111',surface:'#fff',background:'#fff',border:'#ccc',accent:'#268',modalScrim:'#0008',danger:'#f00',textMuted:'#666'}})}}
 const code=ts.transpileModule(readFileSync('src/components/ProfileFriendRemarkAction.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;const exports:Record<string,any>={};runInNewContext(code,{exports,require:(id:string)=>{assert.ok(id in modules,id);return modules[id]}})
 const element=()=>React.createElement(exports.ProfileFriendRemarkAction,{uid:211,userId:'friend-id',disabled:false});let tree!:import('react-test-renderer').ReactTestRenderer
 await act(async()=>{tree=Renderer.create(element())});const buttons=()=>tree.root.findAllByType('Pressable' as React.ElementType);const open=()=>buttons().find(x=>x.props.testID==='profile-friend-remark')!;const save=()=>buttons().at(-1)!;const modal=()=>tree.root.findByType('Modal' as React.ElementType);const inputs=()=>tree.root.findAllByType('TextInput' as React.ElementType)
 await act(async()=>open().props.onPress());assert.equal(modal().props.visible,true);assert.equal(save().props.disabled,true);assert.equal(inputs().length,0)
 await act(async()=>{deferred.current?.('原备注');await Promise.resolve()});assert.equal(inputs()[0].props.value,'原备注');await act(async()=>inputs()[0].props.onChangeText('新备注'));await act(async()=>save().props.onPress());assert.equal(inputs()[0].props.value,'新备注');assert.equal(modal().props.visible,true);assert.equal(changes.length,0)
 fail=false;await act(async()=>save().props.onPress());assert.equal(modal().props.visible,false);assert.deepEqual(changes,[1]);assert.equal(sent.length,2)
 await act(async()=>open().props.onPress());const stale=deferred.current;userId='viewer-other';generation=2;await act(async()=>tree.update(element()));await act(async()=>{stale?.('隐私旧备注');await Promise.resolve()});assert.equal(modal().props.visible,false);assert.equal(inputs().length,0);assert.deepEqual(changes,[1]);await act(async()=>tree.unmount())
})
