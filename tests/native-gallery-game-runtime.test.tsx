import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import React from 'react'
import ts from 'typescript'
import * as badges from '../src/lib/badges'
import * as progress from '../src/lib/badge-series-progress'
import { isBadgeMotionPoster, publicDirectBadgeGif } from '../src/lib/badge-motion-poster'
import type { Badge } from '../src/types/badges'

const require = createRequire(import.meta.url)
type Node = { props: Record<string, unknown>; findAllByType(type: string): Node[] }
type Renderer = { root: Node; update(element: React.ReactElement): void; unmount(): void }
const { create, act } = require('react-test-renderer') as { create(element: React.ReactElement): Renderer; act(fn: () => void | Promise<void>): Promise<void> }
;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
function loadModule(path: string, modules: Record<string, unknown>) {
  const code = ts.transpileModule(readFileSync(path,'utf8'),{ compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022} }).outputText
  const exports: Record<string, unknown> = {}
  runInNewContext(code,{ exports, require:(id: string)=>{assert.ok(id in modules,id);return modules[id]} })
  return exports
}
const baseTheme={colors:{text:'#171717',textMuted:'#737373',border:'#ddd',surface:'#fff',surfaceMuted:'#f7f7f7',accent:'#2f80c8',accentSoft:'#eef5fa',success:'#3c795b',danger:'#b33a3a'},isDark:false}
const poster='https://media.ecfc.fans/media/badges/motion-posters/00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000002.webp'
const gif='https://media.ecfc.fans/media/badges/motion/00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000002/display.gif'
const series={id:'series',code:'series',name:'合成系列',sortOrder:0}
function badge(overrides: Partial<Badge>={}): Badge{
  return {id:'public',name:'合成勋章',imageUrl:poster,effectType:'NONE',nicknameEffect:'NONE',nicknameColor:null,nicknameGradientStart:null,nicknameGradientEnd:null,rarity:'RARE',description:'合成介绍',acquisitionDescription:'条件',visibility:'PUBLIC',grantType:'AUTO',isWearable:true,isEnabled:true,sortOrder:0,status:'OBTAINED',obtainedAt:null,isEquipped:false,series,...overrides}
}
const modules:Record<string,unknown> = {
  react:React,'react/jsx-runtime':require('react/jsx-runtime'),
  'react-native':{Pressable:'Pressable',ScrollView:'ScrollView',Text:'Text',View:'View',Image:'Image',StyleSheet:{create:(s:unknown)=>s,hairlineWidth:1,absoluteFill:{}},useWindowDimensions:()=>({width:390,fontScale:1}),ActivityIndicator:'ActivityIndicator'},
  '@/src/theme':{useAppTheme:()=>baseTheme}, '@/src/components/Screen':{Screen:'Screen'}
}
function press(node:Node){assert.equal(typeof node.props.onPress,'function');(node.props.onPress as ()=>void)()}

test('actual entertainment hub screen clicks all four native routes and preserves background inheritance',async()=>{
  const paths:unknown[]=[]
  const Game=loadModule('app/entertainment/index.tsx',{...modules,'expo-router':{useRouter:()=>({push:(path:unknown)=>paths.push(path)})},'react-native-svg':{__esModule:true,default:'Svg',Path:'Path',Circle:'Circle',Rect:'Rect'}}).default as React.ComponentType
  let tree!:Renderer
  await act(()=>{tree=create(React.createElement(Game))})
  const controls=tree.root.findAllByType('Pressable')
  assert.equal(controls.length,4)
  await act(()=>{controls.forEach(press)})
  assert.deepEqual(paths,['/shun-master','/entertainment/listen','/entertainment/listen/mistakes','/entertainment/rankings'])
  assert.equal(tree.root.findAllByType('Screen')[0].props.style,undefined)
  await act(()=>tree.unmount())
})

test('gallery user entry renders compact columns, safe series data, opens same viewer and precise series route',async()=>{
  const routed:unknown[]=[]
  const records=[badge(),badge({id:'hidden',name:'必须保密',visibility:'HIDDEN',status:'HIDDEN'})]
  const collection={items:records,obtainedCount:1,visibleTotal:2,completionPercentage:50,equippedBadges:[],seriesCompletions:[{series,collected:1,total:1,percentage:100,completed:false,completionState:'INCOMPLETE_UNDISCLOSED',displayPercentage:null}]}
  function FlatList(props:{data:Badge[];ListHeaderComponent:React.ReactElement;renderItem:(item:{item:Badge})=>React.ReactElement}) {
    return React.createElement('FlatList',props,props.ListHeaderComponent,...props.data.map(item=>React.cloneElement(props.renderItem({item}),{key:item.id})))
  }
  const native=modules['react-native'] as Record<string,unknown>
  const Screen=loadModule('app/badges.tsx',{...modules,'react-native':{...native,FlatList},
    'react-native-reanimated':{useReducedMotion:()=>false},
    'expo-router':{useFocusEffect:(fn:()=>void)=>React.useEffect(fn,[fn]),useRouter:()=>({push:(r:unknown)=>routed.push(r),back:()=>{}})},
    '@/src/api/badges':{badgesApi:{collection:async()=>collection}},'@/src/lib/badge-series-progress':progress,
    '@/src/api/client':{getUserFacingErrorMessage:()=>''},
    '@/src/components/angel-gift/BadgeMaterial':{BadgeGalleryCard:'BadgeGalleryCard',OwnedBadgeViewer:'OwnedBadgeViewer'},
    '@/src/components/angel-gift/useAngelGiftMotion':{useAngelGiftMotion:()=>({clock:{value:0},sensorActive:false})},
    '@/src/components/BadgeImage':{BadgeImage:'BadgeImage'}, '@/src/components/ErrorView':{ErrorView:'ErrorView'}, '@/src/components/LoadingView':{LoadingView:'LoadingView'},
    '@/src/lib/badges':badges,'@/src/lib/angel-gift-material':{getBadgeRarityLabel:()=>''}
  }).default as React.ComponentType
  let tree!:Renderer
  await act(async()=>{tree=create(React.createElement(Screen));await Promise.resolve()})
  assert.equal(tree.root.findAllByType('FlatList')[0].props.numColumns,3)
  assert.equal(tree.root.findAllByType('BadgeImage').length,0)
  const initialExpand=tree.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='展开勋章系列')
  assert.ok(initialExpand)
  await act(()=>press(initialExpand!))
  const seriesRow=tree.root.findAllByType('Pressable').find(n=>String(n.props.accessibilityLabel||'').startsWith('合成系列'))
  assert.ok(seriesRow)
  assert.match(String(seriesRow.props.accessibilityLabel),/尚未集齊/)
  assert.doesNotMatch(String(seriesRow.props.accessibilityLabel),/100%|1\s*\/\s*1/)
  assert.equal((tree.root.findAllByType('BadgeImage')[0].props.badge as Badge).id,'public')
  await act(()=>press(seriesRow!))
  assert.equal((routed[0] as {pathname:string}).pathname,'/badge-series/[seriesId]')
  const collapse=tree.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='收起勋章系列')
  assert.ok(collapse)
  await act(()=>press(collapse!))
  assert.equal(tree.root.findAllByType('BadgeImage').length,0)
  const reopen=tree.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='展开勋章系列')
  assert.ok(reopen)
  await act(()=>press(reopen!))
  assert.equal(tree.root.findAllByType('BadgeImage').length,1)
  const tiles=tree.root.findAllByType('BadgeGalleryCard')
  assert.equal(tiles.length,2)
  assert.equal((tiles[1].props.badge as {name:string;imageUrl:string|null}).name,'未揭晓收藏款')
  assert.equal((tiles[1].props.badge as {imageUrl:string|null}).imageUrl,null)
  await act(()=>press(tiles[0]))
  const viewer=tree.root.findAllByType('OwnedBadgeViewer')[0]
  assert.equal((viewer.props.badge as {motion?:boolean}).motion,true)
  await act(()=>tree.unmount())
})

test('actual detail component keeps still poster until motion load, falls back on failure and refuses concealed assets',async()=>{
  let focused=true
  const requests:unknown[][]=[]
  const Detail=loadModule('src/components/BadgeDetailImage.tsx',{...modules,
    'expo-router':{useIsFocused:()=>focused}, './BadgeImage':{BadgeImage:'BadgeImage'},
    './angel-gift/usePublicBadgeMotion':{usePublicBadgeMotion:(id:string,enabled:boolean)=>{requests.push([id,enabled]);return enabled?gif:undefined}},
    '@/src/lib/badge-motion-poster':{isBadgeMotionPoster,publicDirectBadgeGif}
  }).BadgeDetailImage as React.ComponentType<{badge:Badge}>
  let tree!:Renderer
  await act(()=>{tree=create(React.createElement(Detail,{badge:badge()}))})
  assert.equal(tree.root.findAllByType('BadgeImage').length,1)
  assert.equal((tree.root.findAllByType('Image')[0].props.source as {uri:string}).uri,gif)
  await act(()=>{(tree.root.findAllByType('Image')[0].props.onLoad as ()=>void)()})
  assert.equal(tree.root.findAllByType('BadgeImage').length,0)
  await act(()=>{(tree.root.findAllByType('Image')[0].props.onError as ()=>void)()})
  assert.equal(tree.root.findAllByType('Image').length,0)
  assert.equal(tree.root.findAllByType('BadgeImage').length,1)
  await act(()=>tree.update(React.createElement(Detail,{badge:badge({id:'hidden',visibility:'HIDDEN',status:'HIDDEN'})})))
  assert.equal(requests.at(-1)?.[1],false)
  assert.equal((tree.root.findAllByType('BadgeImage')[0].props.badge as {imageUrl:null}).imageUrl,null)
  const legacy = badge({id:'legacy',imageUrl:'https://media.ecfc.fans/media/badges/2026/example.gif'})
  await act(()=>tree.update(React.createElement(Detail,{badge:legacy})))
  assert.equal(requests.at(-1)?.[1],false)
  assert.equal((tree.root.findAllByType('Image')[0].props.source as {uri:string}).uri,legacy.imageUrl)
  focused=false
  await act(()=>tree.update(React.createElement(Detail,{badge:badge()})))
  assert.equal(requests.at(-1)?.[1],false)
  await act(()=>tree.unmount())
})
