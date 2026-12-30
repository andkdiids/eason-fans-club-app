import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import React from 'react'
import Renderer,{act} from 'react-test-renderer'
import ts from 'typescript'
import { safePostReplyFocus,findPostReplyRootIndex,postReplyFocusOffset } from '@/src/lib/post-notification-focus'
import { profileRouteForUid } from '@/src/lib/user-identity'

test('actual native post detail screen requests server focus page, measures inner reply, highlights it and loads earlier page without resetting to page 1',async t=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
 const code=ts.transpileModule(readFileSync('app/post/[postId].tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 const noop=()=>{},nothing=()=>null,emptySubscription=()=>noop
 const calls:{page:number;focus?:string}[]=[],offsets:number[]=[]
 let scrollY=0,backCount=0,unavailable=false
 const author={id:'qa-friend',uid:42,nickname:'合成好友',avatarUrl:null}
 const row=(id:string,replies:unknown[]=[])=>({id,content:id,createdAt:'2026-12-30T00:00:00Z',likeCount:0,author,replies})
 const focusPage={replies:[row('root41',[row('child-parent',[row('exact-notified-reply')])])],pinned:null,page:3,pageSize:20,total:45,totalPages:3,hasMore:false,focus:{status:'found',id:'exact-notified-reply',rootId:'root41'}}
 const post={id:'post1',title:'合成帖子',content:'合成正文',createdAt:'2026-12-30T00:00:00Z',author,board:{name:'E院广场'},topics:[],media:[],replyCount:45,viewCount:10,likeCount:0,favoriteCount:0}
 const View=React.forwardRef<unknown,React.PropsWithChildren<{testID?:string;onLayout?:(event:unknown)=>void}>>((props,ref)=>{
  React.useImperativeHandle(ref,()=>({measureInWindow:(callback:(x:number,y:number,w:number,h:number)=>void)=>callback(0,props.testID==='post-notification-focus-target'?100+2000-scrollY:100,320,props.testID==='post-notification-focus-target'?70:600)}),[props.testID])
  React.useEffect(()=>{props.onLayout?.({nativeEvent:{layout:{y:800}}})},[props.onLayout])
  return React.createElement('View',props,props.children)
 });View.displayName='MockView'
 type ListProps={data:{id:string}[];renderItem:(args:{item:{id:string}})=>React.ReactNode;ListHeaderComponent:React.ReactNode;onScroll:(event:unknown)=>void;onContentSizeChange:(w:number,h:number)=>void;ListEmptyComponent:React.ReactNode;onScrollToIndexFailed:(value:unknown)=>void}
 const FlatList=React.forwardRef<unknown,ListProps>((props,ref)=>{
  const scroll=(offset:number)=>{scrollY=offset;offsets.push(offset);props.onScroll({nativeEvent:{contentOffset:{y:offset}}})}
  React.useImperativeHandle(ref,()=>({scrollToIndex:({index}:{index:number})=>scroll(800+index*100),scrollToOffset:({offset}:{offset:number})=>scroll(offset)}))
  React.useEffect(()=>props.onContentSizeChange(320,3200),[props.data])
  return React.createElement('List',null,props.ListHeaderComponent,props.data.length?props.data.map(item=>React.createElement(React.Fragment,{key:item.id},props.renderItem({item}))):props.ListEmptyComponent)
 });FlatList.displayName='MockFlatList'
 const modules:Record<string,unknown>={
  react:React,'react/jsx-runtime':await import('react/jsx-runtime'),
  'react-native':{ActivityIndicator:'ActivityIndicator',Alert:{alert:noop},FlatList,Keyboard:{dismiss:noop},KeyboardAvoidingView:'KeyboardAvoidingView',Modal:'Modal',Platform:{OS:'android'},Pressable:'Pressable',StyleSheet:{create:(v:unknown)=>v,hairlineWidth:1,absoluteFill: {}},Text:'Text',TextInput:'TextInput',View},
  'expo-router':{useLocalSearchParams:()=>({postId:'post1',focus:'exact-notified-reply'}),useRouter:()=>({push:noop,back:()=>backCount++}),useFocusEffect:(effect:React.EffectCallback)=>React.useEffect(effect,[effect])},
  'expo-file-system':{File:class{}},'expo-symbols':{SymbolView:'SymbolView'},'react-native-svg':{__esModule:true,default:'Svg',Path:'Path'},'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:0,bottom:24,left:0,right:0})},
  '@/src/lib/native-popup-priority':{acquireNativePopupBlocker:()=>noop},
  '@/src/components/VoiceCommentRecorder':{VoiceCommentRecorder:nothing,discardVoiceDraft:noop},
  '@/src/components/VoiceCommentPlayer':{VoiceCommentPlayer:'VoiceCommentPlayer',VoicePlaybackProvider:({children}:React.PropsWithChildren)=>children},
  '@/src/api/voice-comments':{voiceCommentApi:{permission:async()=>({enabled:false})}},
  '@/src/api/client':{ApiError:Error,getUserFacingErrorMessage:(e:Error)=>e.message,apiClient:{getSessionGeneration:()=>1,getAccessToken:()=>null}},
  '@/src/api/activities':{activitiesApi:{}},
  '@/src/api/posts':{postsApi:{get:async()=>({post})}},
  '@/src/api/profile':{profileApi:{recordView:async()=>{}}},
  '@/src/api/replies':{repliesApi:{list:async(_post:string,opts:{page:number;focus?:string})=>{
    calls.push(opts);return unavailable?{...focusPage,replies:[],focus:{status:'unavailable'},page:1}:opts.focus?focusPage:{...focusPage,focus:undefined,replies:[row('earlier-page-root')],page:opts.page}
  }}},
  '@/src/auth/AuthProvider':{useAuth:()=>({status:'authenticated',authReady:true,user:{id:'qa-owner',uid:1},sessionGeneration:1})},
  '@/src/components/Avatar':{Avatar:'Avatar'},'@/src/components/CommentContent':{CommentContent:'CommentContent'},
  '@/src/components/DetailActionItem':{DetailActionItem:'DetailActionItem'},'@/src/components/GlobalShareButton':{GlobalShareButton:'GlobalShareButton'},
  '@/src/lib/detail-action-layout':{DETAIL_ACTION_ICON_SIZE:20},'@/src/components/PostLikeButton':{PostLikeButton:'PostLikeButton'},
  '@/src/components/PostCollectionActions':{PostCollectionActions:'PostCollectionActions'},'@/src/components/ErrorView':{ErrorView:'ErrorView'},'@/src/components/LoadingView':{LoadingView:'LoadingView'},
  '@/src/components/LiveMedia':{LiveMedia:'LiveMedia',stopLiveMedia:noop},'@/src/components/PostMediaViewer':{PostMediaViewer:'PostMediaViewer'},'@/src/components/RichTextRenderer':{RichTextRenderer:'RichTextRenderer'},'@/src/components/Screen':{Screen:'Screen'},
  '@/src/lib/date':{formatServerDate:()=> '12/30 08:00'},'@/src/lib/media-url':{resolveMediaUrl:()=>null},
  '@/src/lib/reply-drafts':{getReplyDraft:()=>'',clearReplyDraft:noop,setReplyDraft:noop},'@/src/lib/post-like-state':{PostLikeMutationGuard:class{},publishPostLikeSnapshot:noop,subscribePostLikeSnapshots:emptySubscription},
  '@/src/lib/user-identity':{profileRouteForUid},'@/src/lib/post-author-navigation':{navigateToPostAuthorProfile:noop},
  '@/src/lib/post-mutation-events':{subscribePostMutations:emptySubscription,publishPostMutation:noop,publishPostDeleted:noop},
  '@/src/lib/post-action-policy':{canDeleteReplyAction:()=>false,postActionVisibility:()=>({edit:false,delete:false,pin:false,feature:false})},
  '@/src/lib/global-share':{firstPostImageCandidates:()=>[],isShareablePublishedPost:()=>false},'@/src/lib/post-detail-navigation':{publicAuthorUidFromRoute:()=>undefined},
  '@/src/lib/post-notification-focus':{safePostReplyFocus,findPostReplyRootIndex,postReplyFocusOffset},
  '@/src/lib/rich-content-editor':{richTextImageSources:()=>new Set()},'@/src/lib/post-like-error':{postLikeErrorMessage:()=>''},
  '@/src/theme':{useAppTheme:()=>({colors:{background:'#fff',surface:'#fff',surfaceMuted:'#eee',text:'#111',textMuted:'#666',border:'#ddd',accent:'#168',accentSoft:'#eef',danger:'#800',success:'#080'}})}
 }
 const mod={exports:{} as {default:React.ComponentType}}
 runInNewContext(code,{module:mod,exports:mod.exports,require:(id:string)=>modules[id],setTimeout,clearTimeout,requestAnimationFrame:(fn:()=>void)=>setTimeout(fn,0)})
 let tree!:Renderer.ReactTestRenderer
 await act(async()=>{tree=Renderer.create(React.createElement(mod.exports.default));await Promise.resolve()})
 t.after(async()=>{await act(async()=>tree.unmount())})
 await act(async()=>{await new Promise(resolve=>setTimeout(resolve,400))})
 const find=(kind:string)=>tree.root.findAllByType(kind as React.ElementType)
 assert.equal(calls[0].focus,'exact-notified-reply')
 assert.equal(calls[0].page,1)
 const target=find('View').find(node=>node.props.testID==='post-notification-focus-target')
 assert.ok(target)
 assert.equal(target.props.style.at(-1).backgroundColor,'#eef')
 assert.ok(offsets.includes(1988),'exact child is placed 12px below viewport top using measured native geometry')
 const older=find('Pressable').find(node=>node.findAllByType('Text' as React.ElementType).some(child=>child.children.join('')==='加载更早评论'))
 assert.ok(older)
 await act(async()=>{older.props.onPress();await Promise.resolve()})
 assert.equal(calls.at(-1)?.page,2)
 assert.ok(find('View').some(node=>node.props.testID==='post-notification-focus-target'))
 const beforeBack=calls.length
 const back=find('View').find(node=>node.props.testID==='post-detail-top-bar')?.findAllByType('Pressable' as React.ElementType)[0]
 assert.ok(back);await act(async()=>back.props.onPress());assert.equal(backCount,1);assert.equal(calls.length,beforeBack)
 await act(async()=>tree.unmount())
 unavailable=true
 await act(async()=>{tree=Renderer.create(React.createElement(mod.exports.default));await Promise.resolve()})
 assert.match(find('Text').map(node=>node.children.join('')).join('|'),/该评论已被删除或暂不可查看/)
 assert.ok(!find('View').some(node=>node.props.testID==='post-notification-focus-target'))
})
