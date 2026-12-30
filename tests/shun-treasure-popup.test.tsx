import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import React from 'react'
import { act, create } from 'react-test-renderer'
import ts from 'typescript'

test('actual treasure box and attack mode share bounded themed modals; selection and outside dismissal work', async () => {
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
 const source=readFileSync('src/components/shun-master/ShunTreasureBox.tsx','utf8')
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText
 const colors={surface:'#fff',surfaceMuted:'#eee',text:'#111',textMuted:'#777',accent:'#123456',accentSoft:'#ddeeff',border:'#ccc',overlay:'rgba(0,0,0,.5)',success:'#0a0',danger:'#a00'}
 const motion={duration:()=>motion,reduceMotion:()=>motion}
 const modules:Record<string,unknown>={react:React,'react/jsx-runtime':await import('react/jsx-runtime'),
  'react-native':{...Object.fromEntries(['ActivityIndicator','FlatList','Modal','Pressable','RefreshControl','ScrollView','Text','TextInput','View'].map(x=>[x,x])),StyleSheet:{create:(x:unknown)=>x,absoluteFill:{position:'absolute'},hairlineWidth:1},useWindowDimensions:()=>({height:800,width:390})},
  'react-native-reanimated':{default:{Text:'Text'},ReduceMotion:{System:0},ZoomIn:motion,__esModule:true},
  'react-native-svg':{default:'Svg',Path:'Path',__esModule:true},'@/src/components/Avatar':{Avatar:'Avatar'},
  '@/src/api/shun-master':{shunMasterApi:{}},'@/src/api/client':{apiClient:{getSessionGeneration:()=>1}},
  '@/src/lib/user-identity':{formatPublicUid:String},'@/src/theme':{useAppTheme:()=>({colors})}}
 const exports:Record<string,unknown>={};runInNewContext(code,{exports,require:(n:string)=>{if(!(n in modules))throw Error(n);return modules[n]},setTimeout, clearTimeout})
 const Box=exports.ShunTreasureBox as React.ComponentType<Record<string,unknown>>
 const box={enabled:true,total:1,items:[{code:'DOUBLE_AMOUNT',name:'碌卡',description:'双倍',rarity:'珍藏',enabled:true,available:1,pending:0}],attackCombos:[{codes:['DOUBLE_AMOUNT'],effects:['双倍']}],guide:{dailyMain:false,weekly:{},community:false,giftEnabled:false}}
 let closed=0, attacks:unknown[]=[]
 for(const mode of ['box','attack']){
  let tree!:ReturnType<typeof create>
  await act(()=>{tree=create(React.createElement(Box,{box,mode,busy:false,error:'',feedback:'',canTake:true,retryTake:false,onClose:()=>closed++,onRefresh:async()=>{},onAttack:(v:unknown)=>attacks.push(v),onUse:()=>{},onRecords:()=>{}}))})
  assert.equal(tree.root.findByType('Modal' as React.ElementType).props.transparent,true)
  assert.ok(tree.root.findAllByType('View' as React.ElementType).some(x=>Array.isArray(x.props.style)&&x.props.style.some((v:Record<string,unknown>)=>v?.maxHeight===616)))
  if(mode==='attack'){
   const none=tree.root.findByProps({testID:'shun-no-item'});assert.equal(none.props.accessibilityState.checked,true)
   const press=tree.root.findAllByType('Pressable' as React.ElementType).find(x=>x.props.accessibilityRole==='checkbox'&&!x.props.testID)!
   await act(()=>press.props.onPress());assert.equal(none.props.accessibilityState.checked,false)
   await act(()=>none.props.onPress());assert.equal(none.props.accessibilityState.checked,true);assert.equal(attacks.length,0)
  }
  const dismiss=tree.root.findByProps({accessibilityLabel:'关闭道具选择'});await act(()=>dismiss.props.onPress())
  await act(()=>tree.unmount())
 }
 assert.equal(closed,2)
})
