import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import React from 'react'
import ts from 'typescript'
import * as pinModel from '../src/lib/plaza-pinned'
import * as refreshModel from '../src/lib/plaza-refresh'
import * as cardModel from '../src/lib/plaza-card-layout'
import type { PostSummary } from '../src/types/post'

const require=createRequire(import.meta.url)
type Node={props:Record<string,unknown>;children:unknown[];findAllByType(type:string):Node[]}
type Renderer={root:Node;unmount():void}
const {create,act}=require('react-test-renderer') as {create(element:React.ReactElement):Renderer;act(fn:()=>void|Promise<void>):Promise<void>}
;(globalThis as typeof globalThis & {IS_REACT_ACT_ENVIRONMENT:boolean}).IS_REACT_ACT_ENVIRONMENT=true
function load(path:string,modules:Record<string,unknown>){
  const code=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const exports:Record<string,unknown>={}
  runInNewContext(code,{exports,require:(id:string)=>{assert.ok(id in modules,id);return modules[id]}})
  return exports
}
function post(id:string, isPinned=false,activityPinned=false):PostSummary{
  return {id,title:id,content:'fixture',createdAt:'2026-12-30T00:00:00.000Z',likeCount:1,replyCount:0,viewCount:0,isPinned,activityPinned,topics:[],board:{name:'吹水',slug:'chat'},author:{id:'author-'+id,uid:100,nickname:'fixture'}}
}
const theme={colors:{surface:'#fff',surfaceMuted:'#eee',text:'#111',textMuted:'#777',accent:'#2584c7',accentSoft:'#eef8ff',border:'#ddd',danger:'#c22'},radius:{card:6}}
const base:Record<string,unknown>={
  react:React,'react/jsx-runtime':require('react/jsx-runtime'),
  'react-native':{ActivityIndicator:'ActivityIndicator',FlatList:'FlatList',Pressable:'Pressable',Text:'Text',View:'View',Image:'Image',StyleSheet:{create:(v:unknown)=>v,hairlineWidth:1,absoluteFill:{}}},
  'expo-router':{useRouter:()=>({push:()=>{}})},
  '@/src/theme':{useAppTheme:()=>theme},
  '@/src/lib/plaza-pinned':pinModel,
  '@/src/lib/plaza-card-layout':cardModel,
  '@/src/auth/AuthProvider':{useAuth:()=>({status:'authenticated',sessionGeneration:4})},
  '@/src/components/Avatar':{Avatar:'Avatar'},
}
function invoke(node:Node,name:string,...args:unknown[]){assert.equal(typeof node.props[name],'function');(node.props[name] as (...args:unknown[])=>void)(...args)}
function afterTick(){return new Promise<void>(resolve=>setImmediate(resolve))}
test('actual native discovery page preserves pinned prefix across server refresh, pagination and board changes',async()=>{
  const requests:Record<string,unknown>[]=[]
  const boards=[{id:'chat',slug:'chat',name:'吹水'}]
  const response=(posts:PostSummary[],nextCursor:string|null,feedSeed:string,hasMore:boolean)=>({posts,boards,trendingTopics:[],nextCursor,feedSeed,hasMore})
  const script=[
    response([post('pin1',true),post('pin2',true),post('a')],'cursor-1','seed-old',true),
    response([post('a'),post('b')],'cursor-2','seed-old',true),
    response([post('pin1',true),post('pin2',true),post('new')],'cursor-refresh','seed-new',true),
    response([post('c')],'cursor-3','seed-old',false),
    response([post('board-pin',true),post('board-normal')],null,'seed-board',false),
  ]
  let anchors=0
  const Masonry=React.forwardRef(function Masonry(props:Record<string,unknown>,ref){
    React.useImperativeHandle(ref,()=>({preserveVisiblePosition:()=>{anchors++},scrollToTop:()=>{}}))
    return React.createElement('Masonry',props,props.listHeaderComponent as React.ReactNode)
  })
  const Page=load('src/components/PlazaPrimaryFeedPage.tsx',{...base,
    '@/src/api/client':{apiClient:{getAccessToken:()=> 'test-only'},ApiError:Error,getUserFacingErrorMessage:()=>''},
    '@/src/api/forum':{forumApi:{discover:async(input:Record<string,unknown>)=>{requests.push(input);assert.ok(script.length);return script.shift()}}},
    '@/src/api/phase4':{getFriendsActivity:async()=>({activities:[],pagination:{}})},
    '@/src/components/CategoryTabs':{CategoryTabs:'CategoryTabs'}, '@/src/components/Divider':{Divider:'Divider'}, '@/src/components/EmptyView':{EmptyView:'EmptyView'}, '@/src/components/ErrorView':{ErrorView:'ErrorView'},
    '@/src/components/PlazaMasonryFeed':{PlazaMasonryFeed:Masonry},
    '@/src/lib/post-detail-navigation':{postDetailRoute:()=>''}, '@/src/lib/plaza-refresh':refreshModel,
    '@/src/lib/user-identity':{profileRouteForUid:()=>'',formatPublicUid:()=>''},
    '@/src/lib/post-like-state':{subscribePostLikeSnapshots:()=>()=>{}}, '@/src/lib/post-mutation-events':{subscribePostMutations:()=>()=>{}},
  }).PlazaPrimaryFeedPage as React.ComponentType<Record<string,unknown>>
  let tree!:Renderer
  await act(async()=>{tree=create(React.createElement(Page,{mode:'recommend',active:true,onOpenPost:()=>{},onLikePost:()=>{},likePendingIds:new Set(),likeError:null}));await afterTick()})
  const feed=()=>tree.root.findAllByType('Masonry')[0]
  const ids=()=>Array.from(feed().props.posts as PostSummary[],p=>p.id)
  assert.deepEqual(ids(),['pin1','pin2','a'])
  await act(async()=>{invoke(feed(),'onLoadMore');await afterTick()})
  assert.deepEqual(ids(),['pin1','pin2','a','b'])
  await act(async()=>{invoke(feed(),'onRefresh');await afterTick()})
  assert.deepEqual(ids(),['pin1','pin2','new','a','b'])
  assert.ok(anchors>=1)
  await act(async()=>{invoke(feed(),'onLoadMore');await afterTick()})
  assert.deepEqual(ids(),['pin1','pin2','new','a','b','c'])
  assert.equal(requests[3].cursor,'cursor-2')
  assert.equal(requests[3].feedSeed,'seed-old')
  assert.equal(requests[3].mode,'recommend')
  await act(async()=>{invoke(tree.root.findAllByType('CategoryTabs')[0],'onSelect','chat');await afterTick()})
  assert.deepEqual(ids(),['board-pin','board-normal'])
  assert.equal(requests[4].board,'chat')
  assert.equal(requests[4].cursor,null)
  assert.equal(requests[4].feedSeed,null)
  assert.deepEqual(Array.from(requests[4].seenPostIds as string[]),[])
  await act(()=>tree.unmount())
})

test('real masonry card puts one small outlined pin label to the left of title; no duplicate in author controls',async()=>{
  let clicks=0
  const Card=load('src/components/PlazaMasonryCard.tsx',{...base,
    '@/src/components/LiveMedia':{LiveMedia:'LiveMedia'}, '@/src/lib/live-media':{livePhotoId:()=>null},
    '@/src/components/PostLikeButton':{PostLikeButton:'PostLikeButton'},
    '@/src/lib/use-public-cached-image':{usePublicCachedImage:()=>({displayUri:null,local:false,failCached:()=>false})},
    '@/src/api/client':{apiClient:{getAccessToken:()=>null,getProtectedMediaHeaders:()=>({})}},
    '@/src/lib/post-cover':{postMediaCover:()=>({candidates:[]}),protectedPostCover:()=>null,scopedPostCoverSource:()=>null,staticPostCover:()=>null},
    '@/src/lib/date':{formatServerDate:()=>''},'@/src/lib/user-identity':{profileRouteForUid:()=>''}
  }).PlazaMasonryCard as React.ComponentType<Record<string,unknown>>
  for(const fixture of [post('manual',true),post('event',false,true),post('ordinary'),{...post('no-title',true),title:''}]){
    let tree!:Renderer
    await act(()=>{tree=create(React.createElement(Card,{post:fixture,columnWidth:160,onPress:()=>{clicks++}}))})
    const footer=tree.root.findAllByType('View').find(n=>n.props.testID==='plaza-author-action-row-'+fixture.id)!
    assert.ok(footer)
    assert.ok(!footer.findAllByType('Text').some(n=>n.props.testID==='plaza-pin-label-'+fixture.id||n.children.includes('置顶')))
    const title=tree.root.findAllByType('Pressable').find(n=>n.props.testID==='plaza-title-container-'+fixture.id)!
    assert.ok(title)
    if(pinModel.plazaPostPinned(fixture)){
      const label=title.findAllByType('Text').find(n=>n.props.testID==='plaza-pin-label-'+fixture.id)!
      assert.ok(label)
      assert.equal(label.children[0],pinModel.plazaPinLabel(fixture))
      const first=title.findAllByType('Text')[0]
      assert.equal(first.props.testID,'plaza-text-title-'+fixture.id)
      assert.equal(first.findAllByType('Text').find(n=>n.props.testID===label.props.testID),label)
      assert.equal(first.props.numberOfLines,2)
      const outline=first.findAllByType('View').find(n=>n.props.testID==='plaza-pin-outline-'+fixture.id)!
      assert.ok(outline)
      assert.equal(outline.findAllByType('Text')[0],label)
      const style=outline.props.style as Record<string,unknown>[]
      assert.equal(style[0].borderWidth,1)
      assert.equal(style[1].borderColor,theme.colors.accent)
      assert.equal((label.props.style as Record<string,unknown>[])[0].fontSize,9)
      const inline=first.findAllByType('View').find(n=>n.props.testID==='plaza-pin-inline-'+fixture.id)!
      assert.equal((inline.props.style as Record<string,unknown>[])[0].height,14)
      const outlineWidth=(style[1].width as number)
      assert.equal(outlineWidth, pinModel.plazaPinPillWidth(String(label.children[0])))
      assert.equal((inline.props.style as Record<string,unknown>[])[1].width, outlineWidth+(fixture.title?5:0))
      assert.equal((first.props.style as Record<string,unknown>[])[0].lineHeight,22)
    } else assert.ok(!title.findAllByType('Text').some(n=>String(n.props.testID).includes('plaza-pin-label')))
    await act(()=>invoke(title,'onPress'))
    await act(()=>tree.unmount())
  }
  assert.equal(clicks,4)
})
