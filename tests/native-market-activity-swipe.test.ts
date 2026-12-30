import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import React from 'react'
import ts from 'typescript'
import { horizontalTabDestination } from '../src/lib/horizontal-tab-swipe'

const require = createRequire(import.meta.url)
type Node = { props: Record<string, any>; findAllByType(type: string): Node[] }
const { create, act } = require('react-test-renderer') as {
  create(element: React.ReactElement): { root: Node; unmount(): void }
  act(fn: () => void | Promise<void>): Promise<void>
}
;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
function load(path: string, modules: Record<string, unknown>) {
  const code = ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText
  const exports: Record<string, React.ComponentType<any>> = {}
  runInNewContext(code, { exports, require: (id: string) => { assert.ok(id in modules, id); return modules[id] } })
  return exports
}
type GestureEvent = { translationX: number; translationY: number }
type MockPan = {
  enabled(value: boolean): MockPan; activeOffsetX(value: number[]): MockPan; failOffsetY(value: number[]): MockPan
  maxPointers(value: number): MockPan; runOnJS(value: boolean): MockPan
  onEnd(fn: (event: GestureEvent, success: boolean) => void): MockPan
  active?: boolean; x?: number[]; y?: number[]; pointers?: number; js?: boolean
  callback?: (event: GestureEvent, success: boolean) => void
}
function pan(): MockPan {
  return {
    enabled(v) { this.active = v; return this },
    activeOffsetX(v) { this.x = v; return this },
    failOffsetY(v) { this.y = v; return this },
    maxPointers(v) { this.pointers = v; return this },
    runOnJS(v) { this.js = v; return this },
    onEnd(fn) { this.callback = fn; return this },
  }
}
function fixture() {
  const requests: {kind:string; page?:number; id?:string}[] = []
  const routes: unknown[] = []
  const colors = { text: '#111', textMuted: '#666', border: '#DDD', surface: '#FFF', surfaceMuted: '#EEE', accent: '#3181C4', accentSoft: '#EDF5FA', danger: '#D33', success: '#198' }
  const router = { push: (path: unknown) => routes.push(path), replace: (path: unknown) => routes.push(path), back() {} }
  const pack = { id: 'pack-a', coverUrl: 'https://example.test/cover.png', name: '测试表情包', description: '描述信息', stickerCount: 12, isOfficial: false, added: false }
  const event = { id: 'activity-a', title: '测试活动', type: 'NORMAL', coverUrl: 'https://example.test/activity.png', displayStatus: 'ONGOING', signupCount: 2, registrationFee: 0 }
  const modules: Record<string, unknown> = {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { ActivityIndicator:'ActivityIndicator', FlatList:'FlatList', Pressable:'Pressable', RefreshControl:'RefreshControl', ScrollView:'ScrollView',
      StyleSheet:{create:(value:unknown)=>value,hairlineWidth:1}, Text:'Text', View:'View', Alert:{alert(){}} },
    'react-native-gesture-handler': { Gesture: { Pan: pan }, GestureDetector: 'GestureDetector' },
    '@/src/lib/horizontal-tab-swipe': { horizontalTabDestination },
    'expo-router': { useRouter: () => router, useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]) },
    '@/src/theme': { useAppTheme: () => ({ colors }) },
    '@/src/auth/AuthProvider': { useAuth: () => ({ status: 'authenticated', sessionGeneration: 1 }) },
    '@/src/api/client': { apiClient: { getSessionGeneration: () => 1 }, getUserFacingErrorMessage: () => 'network error' },
    '@/src/components/Screen': { Screen:'Screen' }, '@/src/components/RemoteImage': { RemoteImage:'RemoteImage' },
    '@/src/components/ErrorView': { ErrorView:'ErrorView' }, '@/src/lib/date': { formatServerDate: () => '' },
    '@/src/lib/event-center-rules': { isTopicActivityType:()=>false, mergeRegistrationPages:(old:unknown[],fresh:unknown[])=>[...old,...fresh], topicActivityPostPath:()=>null },
    '@/src/api/stickers': { stickersApi: {
      list:async (opts:{page:number})=>{requests.push({kind:'stickers',page:opts.page});return {categories:['搞笑','日常'],packs:[pack],total:25,page:opts.page}},
      add:async (id:string)=>{requests.push({kind:'add',id})},
    } },
    '@/src/api/event-center': { eventCenterApi: {
      list:async(opts:{page:number})=>{requests.push({kind:'events',page:opts.page});return {activities:[event],page:opts.page,pageSize:20,total:21}},
      mine:async(opts:{page:number})=>{requests.push({kind:'mine',page:opts.page});return {registrations:[{kind:'registration',activity:event,registration:{id:'registration-a',status:'ACTIVE'}}],nextSources:{ordinary:null,topic:null},page:1,hasMore:false}},
    } },
  }
  modules['@/src/components/HorizontalTabSwipe'] = load('src/components/HorizontalTabSwipe.tsx', modules)
  modules['@/src/components/MarketCategoryTabs'] = load('src/components/MarketCategoryTabs.tsx', modules)
  return { modules, routes, requests, pack }
}
function swipe(node: Node, x: number, y = 0, success = true) {
  const gesture = node.props.gesture as MockPan
  assert.deepEqual(Array.from(gesture.x!), [-22,22]); assert.deepEqual(Array.from(gesture.y!), [-14,14])
  assert.equal(gesture.pointers,1); assert.equal(gesture.js,true)
  if (gesture.active) gesture.callback?.({translationX:x,translationY:y},success)
}

test('deliberate horizontal navigation does not wrap or handle short and diagonal movement', () => {
  assert.equal(horizontalTabDestination(0,2,-90,3),1)
  assert.equal(horizontalTabDestination(1,2,90,3),0)
  assert.equal(horizontalTabDestination(0,2,90,0),0)
  assert.equal(horizontalTabDestination(1,2,-90,0),1)
  for (const [x,y] of [[-47,0],[-90,65],[-20,130],[NaN,0],[-Infinity,0]]) assert.equal(horizontalTabDestination(0,2,x,y),0)
})
test('sticker entry keeps original compact row art, actual add and pagination, and native route replacement', async () => {
  const f=fixture(), Screen=load('app/stickers/index.tsx',f.modules).default
  let tree:ReturnType<typeof create>
  await act(async()=>{tree=create(React.createElement(Screen))})
  const root=tree!.root
  await act(async()=>{const body=root.findAllByType('GestureDetector')[1];swipe(body,-160,100);swipe(body,-100,0,false);swipe(body,100)})
  assert.equal(f.routes.length,0)
  const list=root.findAllByType('FlatList')[0]
  assert.equal(list.props.numColumns,undefined);assert.equal(list.props.data[0].id,'pack-a')
  let row:ReturnType<typeof create>
  await act(async()=>{row=create(list.props.renderItem({item:list.props.data[0]}))})
  const art=row!.root.findAllByType('RemoteImage')[0]
  assert.equal(art.props.uri,f.pack.coverUrl);assert.equal(art.props.resizeMode,'contain')
  assert.equal(art.props.style[0].width,62);assert.equal(art.props.style[0].height,62)
  const add=row!.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='添加 测试表情包 到表情库')!
  assert.equal(add.props.style[0].minHeight,44)
  await act(async()=>add.props.onPress())
  assert.equal(f.requests.find(x=>x.kind==='add')?.id,'pack-a')
  assert.equal(root.findAllByType('FlatList')[0].props.data[0].added,true)
  await act(async()=>root.findAllByType('FlatList')[0].props.onEndReached())
  assert.equal(f.requests.at(-1)?.page,2)
  await act(async()=>swipe(root.findAllByType('GestureDetector')[1],-100))
  assert.equal((f.routes[0] as {pathname:string}).pathname,'/avatar-frames')
  await act(async()=>{row!.unmount();tree!.unmount()})
})
test('activity entry swipe switches loaded list in both directions; vertical drag and pagination remain separate',async()=>{
  const f=fixture(), Screen=load('app/event-center/index.tsx',f.modules).default
  let tree:ReturnType<typeof create>
  await act(async()=>{tree=create(React.createElement(Screen))})
  const root=tree!.root
  assert.equal(root.findAllByType('FlatList')[0].props.data[0].kind,'activity')
  await act(async()=>swipe(root.findAllByType('GestureDetector')[1],-30,120))
  assert.equal(f.requests.filter(x=>x.kind==='mine').length,0)
  await act(async()=>root.findAllByType('FlatList')[0].props.onEndReached())
  assert.equal(f.requests.at(-1)?.page,2)
  await act(async()=>swipe(root.findAllByType('GestureDetector')[1],-100))
  assert.equal(root.findAllByType('FlatList')[0].props.data[0].kind,'registration');assert.equal(f.requests.at(-1)?.kind,'mine')
  await act(async()=>swipe(root.findAllByType('GestureDetector')[1],100))
  assert.equal(root.findAllByType('FlatList')[0].props.data[0].kind,'activity');assert.equal(f.requests.at(-1)?.kind,'events');assert.equal(f.requests.at(-1)?.page,1)
  await act(async()=>tree!.unmount())
})

test('avatar market reverse swipe and click share the real route; disabled gesture is inert',async()=>{
  const f=fixture()
  const {MarketCategoryTabs,useMarketCategoryChange}=f.modules['@/src/components/MarketCategoryTabs'] as {
    MarketCategoryTabs:React.ComponentType<{selected:'avatar-frames';enabled:boolean;onChange:(next:number)=>void}>
    useMarketCategoryChange:(selected:'avatar-frames',enabled:boolean)=>(next:number)=>void
  }
  function Screen({enabled}:{enabled:boolean}){
    const onChange=useMarketCategoryChange('avatar-frames',enabled)
    return React.createElement(MarketCategoryTabs,{selected:'avatar-frames',enabled,onChange})
  }
  let tree:ReturnType<typeof create>
  await act(async()=>{tree=create(React.createElement(Screen,{enabled:false}))})
  await act(async()=>swipe(tree!.root.findAllByType('GestureDetector')[0],100))
  assert.equal(f.routes.length,0)
  await act(async()=>{tree!.unmount();tree=create(React.createElement(Screen,{enabled:true}))})
  await act(async()=>swipe(tree!.root.findAllByType('GestureDetector')[0],100))
  assert.deepEqual(f.routes,['/stickers'])
  await act(async()=>tree!.unmount())
  await act(async()=>{tree=create(React.createElement(Screen,{enabled:true}))})
  await act(async()=>tree!.root.findAllByType('Pressable').find(n=>n.props.testID==='market-category-stickers')!.props.onPress())
  assert.deepEqual(f.routes,['/stickers','/stickers'])
  await act(async()=>tree!.unmount())
})
