import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import React from 'react'
import ts from 'typescript'
import { AnywhereDoorStore, type DoorApi } from '../src/lib/anywhere-door-store'
import * as rules from '../src/lib/anywhere-door'
import * as playbackRules from '../src/lib/door-playback-policy'

const require = createRequire(import.meta.url)
type Instance = { props: Record<string, unknown>; findAllByType(type: string): Instance[] }
const renderer = require('react-test-renderer') as { create(element: React.ReactElement): { root: Instance; unmount(): void; update(element: React.ReactElement): void }; act(callback: () => void | Promise<void>): Promise<void> }
;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const item: rules.DoorDetail = { id:'p',authorUsername:'同步作者',authorAvatarUrl:'/avatar.png',caption:'原生多媒体动态',publishedAt:'2026-12-01T00:00:00Z',media:[{id:'m',type:'IMAGE',url:'/image.png',thumbnailUrl:null,width:800,height:600}],mediaType:'IMAGE',likeCount:0,commentCount:1,viewerLiked:false,comments:[{id:'c',content:'真实组件评论',createdAt:'2026-12-01T00:00:00Z',author:{id:'u',nickname:'院友甲'},canDelete:true,replies:[],replyCount:0,repliesNextCursor:null}],commentsNextCursor:null }
function harness(params: {postId:string;comment?:string} = {postId:'p'}, fixture = item) {
  const calls={likes:0,comments:0,shares:0,backs:0,focuses:[] as (string|undefined)[],parents:[] as (string|undefined)[],commentCursors:[] as (string|null|undefined)[]}
  const api: DoorApi={feed:async()=>({items:[{...fixture,commentsPreview:fixture.comments.slice(0,3),commentsPreviewNextCursor:fixture.comments.length>3?'preview-cursor':null}],nextCursor:null}),detail:async(_id,focus)=>{calls.focuses.push(focus);return structuredClone(fixture)},comments:async(_id,cursor)=>{calls.commentCursors.push(cursor);return{comments:fixture.comments.slice(3),nextCursor:null,replyCount:0}},like:async(_id,liked)=>{calls.likes++;return{liked,likeCount:liked?1:0}},comment:async(_user,_id,_content,parent)=>{calls.comments++;calls.parents.push(parent)},remove:async()=>({})}
  let store=new AnywhereDoorStore(api,'u')
  const colors={text:'#202020',textMuted:'#646464',accent:'#925614',surface:'#ffffff',background:'#fafafa',border:'#dddddd',danger:'#a90000'}
  const FlatList=React.forwardRef<unknown,Record<string,unknown>>((props,ref)=>{
    React.useImperativeHandle(ref,()=>({scrollToIndex(){},scrollToOffset(){}}))
    const data=props.data as unknown[]
    const renderItem=props.renderItem as (args:{item:unknown;index:number})=>React.ReactNode
    return React.createElement('FlatList',props,props.ListHeaderComponent as React.ReactNode,...data.map((value,index)=>React.createElement(React.Fragment,{key:index},renderItem({item:value,index}))),data.length?null:props.ListEmptyComponent as React.ReactNode,props.ListFooterComponent as React.ReactNode)
  })
  FlatList.displayName='NativeListFixture'
  const native={Image:'Image',View:'View',Text:'Text',Pressable:'Pressable',TextInput:'TextInput',ActivityIndicator:'Spinner',RefreshControl:'RefreshControl',KeyboardAvoidingView:'KeyboardAvoidingView',FlatList,Platform:{OS:'android'},Alert:{alert(){}},Share:{share:async()=>{calls.shares++}}}
  const router={push(){},replace(){},canGoBack:()=>true,back(){calls.backs++}}
  const modules:Record<string,unknown>={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':native,'expo-router':{useRouter:()=>router,useLocalSearchParams:()=>params,useFocusEffect:(callback:()=>void|(()=>void))=>React.useEffect(callback,[callback]),Stack:{Screen:(props:{options:{headerLeft?:()=>React.ReactNode}})=>React.createElement('StackScreen',props,props.options.headerLeft?.())}},'@/src/auth/AuthProvider':{useAuth:()=>({status:'authenticated',user:{id:'u'},sessionGeneration:1})},'@/src/components/Screen':{Screen:({children}:{children:React.ReactNode})=>React.createElement('Screen',null,children)},'@/src/components/Avatar':{Avatar:'Avatar'},'@/src/theme':{useAppTheme:()=>({colors,isDark:false})},'@/src/config/env':{env:{apiBaseUrl:'https://ecfc.fans'}},'@/src/lib/anywhere-door':rules,'./DoorProvider':{useAnywhereDoorStore:()=>store},'./DoorMedia':{DoorMedia:'DoorMedia'}}
  modules['@/src/lib/door-playback-policy']=playbackRules
  modules['./DoorIcons']={DoorIcon:(props:Record<string,unknown>)=>React.createElement('DoorIcon',props)}
  modules['./DoorPlayback']={DoorPlaybackProvider:({children}:{children:React.ReactNode})=>React.createElement(React.Fragment,null,children),useDoorPlayback:()=>({budget:2,scrolled(){}})}
  function loadComponent(path:string) {
    const module={exports:{}}
    const code=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
    runInNewContext(code,{module,exports:module.exports,require:(id:string)=>{if(!(id in modules))throw Error('Unexpected component import '+id);return modules[id]},console})
    return module.exports
  }
  modules['./DoorInlineComments']=loadComponent('src/components/anywhere-door/DoorInlineComments.tsx')
  modules['./DoorFeedCard']=loadComponent('src/components/anywhere-door/DoorFeedCard.tsx')
  const module={exports:{}} as {exports:{DoorFeedScreen:React.ComponentType;DoorDetailScreen:React.ComponentType}}
  const code=ts.transpileModule(readFileSync('src/components/anywhere-door/DoorScreens.tsx','utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  runInNewContext(code,{module,exports:module.exports,require:(id:string)=>{if(!(id in modules))throw Error('Unexpected component import '+id);return modules[id]},console})
  return {...module.exports,store,calls,switchAccount:async()=>{store.dispose();store=new AnywhereDoorStore(api,'another-user');await store.feed(true)}}
}
function button(root:Instance,label:string) { const found=root.findAllByType('Pressable').find(node=>node.props.accessibilityLabel===label);assert.ok(found,'button '+label);return found.props.onPress as ()=>void }

test('actual feed component renders native localized media and like action',async()=>{
  const h=harness();let view!:ReturnType<typeof renderer.create>
  await renderer.act(async()=>{view=renderer.create(React.createElement(h.DoorFeedScreen))})
  assert.equal(view.root.findAllByType('DoorMedia').length,1)
  assert.equal((view.root.findAllByType('Image')[0].props.source as {uri:string}).uri,'https://ecfc.fans/avatar.png')
  await renderer.act(async()=>button(view.root,'点赞')())
  assert.equal(h.calls.likes,1);assert.ok(button(view.root,'取消点赞'))
  await renderer.act(()=>view.unmount())
})
test('external author uses the server-resolved localized avatar; absent or foreign avatar falls back safely',async()=>{
  for(const [url,expected] of [['/avatar.png','https://ecfc.fans/avatar.png'],[null,null],['https://untrusted.invalid/avatar.png',null]] as const){
    const h=harness(undefined,{...item,authorUsername:'mreasonchan',authorAvatarUrl:url});let view!:ReturnType<typeof renderer.create>
    await renderer.act(async()=>{view=renderer.create(React.createElement(h.DoorFeedScreen))})
    const images=view.root.findAllByType('Image')
    if(expected)assert.equal((images[0].props.source as {uri:string}).uri,expected)
    else {assert.equal(images.length,0);assert.equal(view.root.findAllByType('Avatar')[0].props.label,'mreasonchan')}
    await renderer.act(()=>view.unmount())
  }
})
test('actual detail switches to independent comments and prevents double submit',async()=>{
  const h=harness();let view!:ReturnType<typeof renderer.create>
  await renderer.act(async()=>{view=renderer.create(React.createElement(h.DoorDetailScreen))})
  await renderer.act(()=>button(view.root,'院友评论 1')())
  assert.equal(view.root.findAllByType('DoorMedia').length,0)
  const input=view.root.findAllByType('TextInput')[0]
  await renderer.act(()=>{(input.props.onChangeText as (v:string)=>void)('新评论')})
  await renderer.act(async()=>{const send=button(view.root,'发表评论');send();send()})
  assert.equal(h.calls.comments,1);assert.equal(view.root.findAllByType('TextInput')[0].props.value,'')
  await renderer.act(async()=>button(view.root,'分享')())
  assert.equal(h.calls.shares,1)
  await renderer.act(()=>button(view.root,'返回')())
  assert.equal(h.calls.backs,1)
  await renderer.act(()=>view.unmount())
})

test('notification target is visible in a context header without relying on virtualized scroll measurement',async()=>{
  const h=harness({postId:'p',comment:'c'});let view!:ReturnType<typeof renderer.create>
  await renderer.act(async()=>{view=renderer.create(React.createElement(h.DoorDetailScreen))})
  assert.equal(view.root.findAllByType('DoorMedia').length,0)
  assert.ok(view.root.findAllByType('Text').some(node=>node.props.children==='通知定位 · 以下为对应评论'))
  assert.equal((view.root.findAllByType('FlatList')[0].props.data as rules.DoorComment[])[0].id,'c')
  const refresh = (view.root.findAllByType('FlatList')[0].props.refreshControl as React.ReactElement<{onRefresh:()=>void}>).props.onRefresh
  await renderer.act(async()=>refresh())
  assert.deepEqual(h.calls.focuses,['c','c'])
  await renderer.act(()=>view.unmount())
})

test('feed previews three roots, expands and paginates in place without a detail request',async()=>{
  const fixture={...item,commentCount:5,comments:Array.from({length:5},(_,i)=>({...item.comments[0],id:'c'+i,content:'预览根评论'+i,createdAt:new Date(Date.UTC(2026,11,1,0,0,i)).toISOString()}))}
  const h=harness({postId:'p'},fixture);let view!:ReturnType<typeof renderer.create>
  await renderer.act(async()=>{view=renderer.create(React.createElement(h.DoorFeedScreen))})
  const contains=(text:string)=>view.root.findAllByType('Text').some(n=>React.Children.toArray(n.props.children as React.ReactNode).some(child=>typeof child==='string'&&child.includes(text)))
  assert.ok(contains('预览根评论0'));assert.ok(contains('预览根评论2'));assert.equal(contains('预览根评论3'),false)
  await renderer.act(()=>button(view.root,'查看全部 5 条评论')())
  await renderer.act(async()=>button(view.root,'加载更多评论')())
  assert.deepEqual(h.calls.commentCursors,['preview-cursor']);assert.deepEqual(h.calls.focuses,[])
  assert.ok(contains('预览根评论4'))
  await renderer.act(()=>button(view.root,'收起评论')());assert.equal(contains('预览根评论4'),false)
  assert.equal(view.root.findAllByType('DoorMedia').length,1)
  await renderer.act(()=>view.unmount())
})

test('inline reply keeps the root identity and rejects double submission while busy',async()=>{
  const h=harness();let view!:ReturnType<typeof renderer.create>
  await renderer.act(async()=>{view=renderer.create(React.createElement(h.DoorFeedScreen))})
  await renderer.act(()=>button(view.root,'评论')())
  await renderer.act(()=>button(view.root,'回复')())
  await renderer.act(()=>{(view.root.findAllByType('TextInput')[0].props.onChangeText as (text:string)=>void)('原地回复正文')})
  await renderer.act(async()=>{const send=button(view.root,'发布');send();send()})
  assert.equal(h.calls.comments,1);assert.deepEqual(h.calls.parents,['c'])
  assert.equal(view.root.findAllByType('TextInput')[0].props.value,'')
  assert.ok(view.root.findAllByType('DoorMedia').length)
  await renderer.act(()=>view.unmount())
})

test('account replacement clears an inline draft and a stale send cannot write it',async()=>{
  const h=harness();let view!:ReturnType<typeof renderer.create>
  await renderer.act(async()=>{view=renderer.create(React.createElement(h.DoorFeedScreen))})
  await renderer.act(()=>{(view.root.findAllByType('TextInput')[0].props.onChangeText as (text:string)=>void)('旧账号未发送草稿')})
  const staleSend=button(view.root,'发布')
  await renderer.act(async()=>{await h.switchAccount();view.update(React.createElement(h.DoorFeedScreen))})
  assert.equal(view.root.findAllByType('TextInput')[0].props.value,'')
  await renderer.act(async()=>staleSend());assert.equal(h.calls.comments,0)
  await renderer.act(()=>view.unmount())
})
