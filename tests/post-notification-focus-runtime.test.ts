import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import React from 'react'
import Renderer,{act} from 'react-test-renderer'
import ts from 'typescript'
import { safePostReplyFocus,findPostReplyRootIndex,postReplyFocusOffset } from '@/src/lib/post-notification-focus'
import { postActionVisibility } from '@/src/lib/post-action-policy'
import { profileRouteForUid } from '@/src/lib/user-identity'

test('actual native post detail screen requests server focus page, measures inner reply, highlights it and loads earlier page without resetting to page 1',async t=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
 const code=ts.transpileModule(readFileSync('app/post/[postId].tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 const noop=()=>{},nothing=()=>null,emptySubscription=()=>noop
 const calls:{page:number;focus?:string}[]=[],offsets:number[]=[]
 const shareCalls:unknown[]=[],profilePinCalls:unknown[][]=[],replyCreateCalls:unknown[][]=[],imageUploads:unknown[][]=[]
 let scrollY=0,backCount=0,unavailable=false
 const author={id:'qa-friend',uid:42,nickname:'合成好友',avatarUrl:null}
 const row=(id:string,replies:unknown[]=[])=>({id,content:id,createdAt:'2026-12-30T00:00:00Z',likeCount:0,author,replies,canDelete:id==='exact-notified-reply'})
 const focusPage={replies:[row('root41',[row('child-parent',[row('exact-notified-reply')])])],pinned:null,page:3,pageSize:20,total:45,totalPages:3,hasMore:false,focus:{status:'found',id:'exact-notified-reply',rootId:'root41'}}
 const post={id:'post1',title:'合成帖子',content:'合成正文',createdAt:'2026-12-30T00:00:00Z',author,board:{name:'E院广场'},topics:[],media:[],replyCount:45,viewCount:10,likeCount:0,favoriteCount:0,moderationStatus:'APPROVED',visibility:'PUBLIC',publicationStatus:'PUBLISHED',publishedAt:'2026-12-30T00:00:00Z',canEdit:false,canDelete:false,canManagePosts:false,canProfilePin:false,profilePinnedAt:null as string|null}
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
  'react-native':{ActivityIndicator:'ActivityIndicator',Alert:{alert:noop},FlatList,Image:'Image',Keyboard:{dismiss:noop},KeyboardAvoidingView:'KeyboardAvoidingView',Modal:'Modal',Platform:{OS:'android'},Pressable:'Pressable',StyleSheet:{create:(v:unknown)=>v,hairlineWidth:1,absoluteFill: {}},Text:'Text',TextInput:'TextInput',View},
  'expo-router':{useLocalSearchParams:()=>({postId:'post1',focus:'exact-notified-reply'}),useRouter:()=>({push:noop,back:()=>backCount++}),useFocusEffect:(effect:React.EffectCallback)=>React.useEffect(effect,[effect])},
  'expo-file-system':{File:class{exists=true;size=42}},'expo-crypto':{randomUUID:()=>'fixture-image-id'},'expo-image-picker':{launchImageLibraryAsync:async()=>({canceled:false,assets:[{uri:'file:///fixture.webp',fileName:'fixture.webp',mimeType:'image/webp',type:'image'}]})},'@/src/api/phase4':{phase4Api:{uploadContentImage:async(form:{calls:unknown[][]})=>{imageUploads.push(...form.calls);return{url:'https://media.ecfc.fans/media/content/u/f/source.webp'}}}},'@/src/lib/image-upload':{resolveImageFilename:(name:string)=>name,resolveImageMimeType:()=>'image/webp'},'@/src/lib/comment-media':{commentMediaUrl:(url:string)=>url},'expo-symbols':{SymbolView:'SymbolView'},'react-native-svg':{__esModule:true,default:'Svg',Path:'Path'},'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:0,bottom:24,left:0,right:0})},
  '@/src/lib/native-popup-priority':{acquireNativePopupBlocker:()=>noop},
  '@/src/components/VoiceCommentRecorder':{VoiceCommentRecorder:nothing,discardVoiceDraft:noop},
  '@/src/components/VoiceCommentPlayer':{VoiceCommentPlayer:'VoiceCommentPlayer',VoicePlaybackProvider:({children}:React.PropsWithChildren)=>children},
  '@/src/api/voice-comments':{voiceCommentApi:{permission:async()=>({enabled:true,seconds:15,textWithVoiceEnabled:true,nestedReplyEnabled:true})}},
  '@/src/api/client':{ApiError:Error,getUserFacingErrorMessage:(e:Error)=>e.message,apiClient:{getSessionGeneration:()=>1,getAccessToken:()=>null}},
  '@/src/api/activities':{activitiesApi:{}},
  '@/src/api/posts':{postsApi:{get:async()=>({post}),setProfilePin:async(id:string,pinned:boolean)=>{profilePinCalls.push([id,pinned]);return{ok:true,postId:id,profilePinnedAt:pinned?'2026-12-30T01:00:00Z':null}}}},
  '@/src/api/profile':{profileApi:{recordView:async()=>{}}},
  '@/src/api/replies':{repliesApi:{create:async(...args:unknown[])=>{replyCreateCalls.push(args);return{success:true}},list:async(_post:string,opts:{page:number;focus?:string})=>{
    calls.push(opts);return unavailable?{...focusPage,replies:[],focus:{status:'unavailable'},page:1}:opts.focus?focusPage:{...focusPage,focus:undefined,replies:[row('earlier-page-root')],page:opts.page}
  }}},
  '@/src/auth/AuthProvider':{useAuth:()=>({status:'authenticated',authReady:true,user:{id:'qa-owner',uid:1},sessionGeneration:1})},
  '@/src/components/Avatar':{Avatar:'Avatar'},'@/src/components/CommentContent':{CommentContent:'CommentContent'},
  '@/src/components/DetailActionItem':{DetailActionItem:'DetailActionItem'},'@/src/lib/global-share-native':{shareGlobalTarget:async(target:unknown)=>{shareCalls.push(target)}},'@/src/components/CommentStickerPicker':{CommentStickerPicker:'CommentStickerPicker'},
  '@/src/lib/detail-action-layout':{DETAIL_ACTION_ICON_SIZE:20},'@/src/components/PostLikeButton':{PostLikeButton:'PostLikeButton'},
  '@/src/components/PostCollectionActions':{PostCollectionActions:'PostCollectionActions'},'@/src/components/ErrorView':{ErrorView:'ErrorView'},'@/src/components/LoadingView':{LoadingView:'LoadingView'},
  '@/src/components/LiveMedia':{LiveMedia:'LiveMedia',stopLiveMedia:noop},'@/src/components/PostMediaViewer':{PostMediaViewer:'PostMediaViewer'},'@/src/components/RichTextRenderer':{RichTextRenderer:'RichTextRenderer'},'@/src/components/Screen':{Screen:'Screen'},
  '@/src/lib/date':{formatServerDate:()=> '12/30 08:00'},'@/src/lib/media-url':{resolveMediaUrl:()=>null},
  '@/src/lib/reply-drafts':{getReplyDraft:()=>'',clearReplyDraft:noop,setReplyDraft:noop},'@/src/lib/post-like-state':{PostLikeMutationGuard:class{},publishPostLikeSnapshot:noop,subscribePostLikeSnapshots:emptySubscription},
  '@/src/lib/user-identity':{profileRouteForUid},'@/src/lib/post-author-navigation':{navigateToPostAuthorProfile:noop},
  '@/src/lib/post-mutation-events':{subscribePostMutations:emptySubscription,publishPostMutation:noop,publishPostDeleted:noop},
  '@/src/lib/post-action-policy':{canDeleteReplyAction:()=>false,postActionVisibility},
  '@/src/lib/global-share':{firstPostImageCandidates:()=>[],isShareablePublishedPost:(status:string)=>status==='APPROVED'},'@/src/lib/post-detail-navigation':{publicAuthorUidFromRoute:()=>undefined},
  '@/src/lib/post-notification-focus':{safePostReplyFocus,findPostReplyRootIndex,postReplyFocusOffset},
  '@/src/lib/rich-content-editor':{richTextImageSources:()=>new Set()},'@/src/lib/post-like-error':{postLikeErrorMessage:()=>''},
  '@/src/theme':{useAppTheme:()=>({colors:{background:'#fff',surface:'#fff',surfaceMuted:'#eee',text:'#111',textMuted:'#666',border:'#ddd',accent:'#168',accentSoft:'#eef',danger:'#800',success:'#080'}})}
 }
 const mod={exports:{} as {default:React.ComponentType}}
 runInNewContext(code,{module:mod,exports:mod.exports,require:(id:string)=>modules[id],FormData:class{calls:unknown[][]=[];append(...args:unknown[]){this.calls.push(args)}},setTimeout,clearTimeout,requestAnimationFrame:(fn:()=>void)=>setTimeout(fn,0)})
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
 const footer=target.findAllByType('View' as React.ElementType).find(node=>node.props.style?.justifyContent==='space-between'&&node.props.style?.flexWrap==='wrap')
 assert.ok(footer);assert.equal(footer.props.style.alignItems,'center')
 const actions=footer.findAllByType('View' as React.ElementType).find(node=>node.props.style?.justifyContent==='flex-end')
 assert.ok(actions);assert.equal(actions.props.style.marginLeft,'auto');assert.equal(actions.props.style.alignItems,'center')
 const buttons=actions.findAllByType('Pressable' as React.ElementType);assert.equal(buttons.length,3)
 for(const button of buttons){assert.equal(button.props.style.minHeight,44);assert.equal(button.props.style.minWidth,44);assert.equal(button.props.style.alignItems,'center');assert.equal(button.props.style.justifyContent,'center');assert.equal(button.findByType('Text' as React.ElementType).props.style[0].includeFontPadding,false)}
 assert.equal(footer.findAllByType('Text' as React.ElementType)[0].children.join(''),'12/30 08:00')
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
 // Reader sees a single paper-plane menu with only public-share; no owner/admin operations.
 const byLabel=(label:string)=>find('Pressable').find(node=>node.children.some(child=>typeof child!=='string'&&String(child.type)==='Text'&&child.children.join('')===label))
 const menuTrigger=find('Pressable').find(node=>node.props.testID==='post-detail-menu-trigger')
 assert.ok(menuTrigger);await act(async()=>menuTrigger.props.onPress())
 assert.ok(byLabel('分享帖子'));assert.equal(byLabel('编辑帖子'),undefined);assert.equal(byLabel('删除帖子'),undefined);assert.equal(byLabel('个人主页置顶'),undefined);assert.equal(byLabel('广场置顶'),undefined);assert.equal(byLabel('加入合集'),undefined)
 await act(async()=>{byLabel('分享帖子')!.props.onPress();await new Promise(resolve=>setTimeout(resolve,30))})
 assert.equal(shareCalls.length,1)

 // Owner capability and private-share protection, then administrator capability separation.
 await act(async()=>tree.unmount())
 post.author.id='qa-owner';post.canEdit=true;post.canDelete=true;post.canProfilePin=true;post.visibility='PRIVATE'
 await act(async()=>{tree=Renderer.create(React.createElement(mod.exports.default));await Promise.resolve()})
 const ownerTrigger=find('Pressable').find(node=>node.props.testID==='post-detail-menu-trigger')
 assert.ok(ownerTrigger);await act(async()=>ownerTrigger.props.onPress())
 assert.ok(byLabel('编辑帖子'));assert.ok(byLabel('删除帖子'));assert.ok(byLabel('个人主页置顶'));assert.ok(byLabel('加入合集'))
 assert.equal(byLabel('分享帖子'),undefined);assert.equal(byLabel('广场置顶'),undefined)
 await act(async()=>{byLabel('个人主页置顶')!.props.onPress();await Promise.resolve()})
 assert.deepEqual(profilePinCalls,[['post1',true]])
 await act(async()=>find('Pressable').find(node=>node.props.testID==='post-detail-menu-trigger')!.props.onPress())
 assert.ok(byLabel('取消个人主页置顶'))
 await act(async()=>byLabel('取消')!.props.onPress())
 const replyTrigger=find('Pressable').find(node=>node.props.testID==='post-detail-reply-trigger')
 assert.ok(replyTrigger);await act(async()=>replyTrigger.props.onPress())
 assert.ok(find('Pressable').find(node=>node.props.testID==='post-comment-microphone'))
 const input=find('TextInput').find(node=>node.props.accessibilityLabel==='评论内容')!
 await act(async()=>input.props.onChangeText('甲乙'))
 await act(async()=>input.props.onSelectionChange({nativeEvent:{selection:{start:1,end:1}}}))
 await act(async()=>find('Pressable').find(node=>node.props.testID==='post-comment-emoji')!.props.onPress())
 const picker=()=>find('CommentStickerPicker')[0]
 await act(async()=>picker().props.onEmoji('🙂'))
 assert.equal(find('TextInput').find(node=>node.props.accessibilityLabel==='评论内容')?.props.value,'甲🙂乙')
 await act(async()=>find('TextInput').find(node=>node.props.accessibilityLabel==='评论内容')!.props.onChangeText(''))
 await act(async()=>picker().props.onSticker({id:'owned-sticker',name:'合成表情',url:'/fixture.png',type:'STATIC',packId:'owned-pack'}))
 assert.equal(find('Pressable').find(node=>node.props.testID==='post-comment-microphone')?.props.disabled,true)
 await act(async()=>{find('Pressable').find(node=>node.props.testID==='post-comment-send')!.props.onPress();await Promise.resolve()})
 assert.deepEqual(replyCreateCalls,[['post1','',undefined,undefined,'owned-sticker']])
 await act(async()=>find('Pressable').find(node=>node.props.testID==='post-detail-reply-trigger')!.props.onPress())
 await act(async()=>{find('Pressable').find(node=>node.props.testID==='post-comment-image')!.props.onPress();await Promise.resolve()})
 assert.equal(imageUploads.length,1);assert.equal(imageUploads[0][0],'file');assert.equal(imageUploads[0][2],'fixture.webp')
 assert.equal(find('Pressable').find(node=>node.props.testID==='post-comment-microphone')?.props.disabled,true)
 await act(async()=>find('Pressable').find(node=>node.props.testID==='post-comment-emoji')!.props.onPress())
 assert.equal(picker().props.stickerDisabled,true)
 await act(async()=>picker().props.onSticker({id:'blocked',name:'blocked',url:'/fixture.png',type:'STATIC',packId:'owned-pack'}))
 await act(async()=>picker().props.onEmoji('😀'))
 await act(async()=>{find('Pressable').find(node=>node.props.testID==='post-comment-send')!.props.onPress();await Promise.resolve()})
 assert.equal(replyCreateCalls.length,2);assert.equal(replyCreateCalls[1][1],'😀');assert.equal(replyCreateCalls[1][4],undefined);assert.equal(JSON.stringify(replyCreateCalls[1][5]),JSON.stringify(['https://media.ecfc.fans/media/content/u/f/source.webp']))

 await act(async()=>tree.unmount())
 post.author.id='qa-friend';post.canProfilePin=false;post.canManagePosts=true;post.visibility='PUBLIC'
 await act(async()=>{tree=Renderer.create(React.createElement(mod.exports.default));await Promise.resolve()})
 await act(async()=>find('Pressable').find(node=>node.props.testID==='post-detail-menu-trigger')!.props.onPress())
 assert.ok(byLabel('广场置顶'));assert.ok(byLabel('编辑帖子'));assert.ok(byLabel('删除帖子'));assert.equal(byLabel('个人主页置顶'),undefined);assert.equal(byLabel('加入合集'),undefined)

})
