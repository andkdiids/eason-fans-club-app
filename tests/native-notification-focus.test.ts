import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import React from 'react'
import Renderer,{act} from 'react-test-renderer'
import ts from 'typescript'
import { apiClient } from '@/src/api/client'
import { SessionReadCache } from '@/src/lib/session-read-cache'
import { repliesApi } from '@/src/api/replies'
import { resolveNotificationRoute,notificationWebUrl,navigateResolvedNotification,notificationNavigationKey,isDuplicateNotificationNavigation } from '@/src/lib/notification-route'
import { notificationPresentation,unreadNotificationOrder } from '@/src/lib/notification-presentation'
import { directPostReplyTarget,settleDirectReplyRead } from '@/src/lib/notification-direct-reply'
import { notificationFollowActor,followReceiptRelation,withNotificationActorRelation } from '@/src/lib/notification-follow-back'
import { findPostReplyRootIndex,postReplyFocusOffset,safePostReplyFocus } from '@/src/lib/post-notification-focus'
import type { AppNotification } from '@/src/types/notification'
import type { PostReply } from '@/src/types/post'

const notice=(overrides:Partial<AppNotification>={}):AppNotification=>({
  id:'reply1',source:'personal',type:'REPLY',typeLabel:'回复',category:'reply',title:'你的帖子有新回复',content:'合成回复者 回复了你的帖子',imageUrl:null,link:'/posts/post1?focus=child2',targetUrl:'/posts/post1?focus=child2',actorName:'合成回复者',actorUid:42,actorAvatarUrl:null,isRead:false,readAt:null,createdAt:'2026-12-30T00:00:00Z',...overrides
})
test('exact canonical and legacy comment targets from production link contracts, post likes and guarded web-only links',()=>{
 for(const link of ['/posts/post1?focus=child2','/posts/post1?replyId=child2','/posts/post1?commentId=child2','/posts/post1?reply=child2','/posts/post1#comment-child2','/posts/post1#reply-child2']){
   for(const type of ['REPLY','LIKE']){
     assert.deepEqual(resolveNotificationRoute(notice({type,link,targetUrl:link})).route,{pathname:'/post/[postId]',params:{postId:'post1',focus:'child2'}})
   }
 }
 assert.deepEqual(resolveNotificationRoute(notice({type:'LIKE',targetUrl:'/posts/post1'})).route,{pathname:'/post/[postId]',params:{postId:'post1'}})
 assert.deepEqual(resolveNotificationRoute(notice({targetUrl:'/posts/post1'})).route,{pathname:'/post/[postId]',params:{postId:'post1',comments:'1'}})
 assert.deepEqual(resolveNotificationRoute(notice({targetUrl:'/posts/post1?focus=../private'})).route,{pathname:'/post/[postId]',params:{postId:'post1',comments:'1'}})
 assert.equal(resolveNotificationRoute(notice({targetUrl:'//other.invalid/posts/post1?focus=x'})).route,null)
 assert.equal(resolveNotificationRoute(notice({targetUrl:'/posts/post%2Fprivate'})).route,null)
 assert.deepEqual(resolveNotificationRoute(notice({type:'SYSTEM',targetUrl:'/shun-master?record=abc123&side=in&letter=1'})).route,{pathname:'/shun-master',params:{record:'abc123',side:'in',letter:'1'}})
 assert.deepEqual(resolveNotificationRoute(notice({type:'SYSTEM',targetUrl:'/shun-master?items=1'})).route,{pathname:'/shun-master',params:{items:'1'}})
 for(const [target,exact] of [
   ['/shun-master?challenge=abc123','/shun-master?challenge=abc123'],
   ['/checkin?date=2026-12-30&message=message123','/checkin?date=2026-12-30&message=message123'],
   ['/checkin?date=2026-12-30&message=message123&focus=reply456','/checkin?date=2026-12-30&message=message123&focus=reply456'],
   ['/games/guess-song/duel?invite=abc123.token456','/games/guess-song/duel?invite=abc123.token456'],
 ]){
   assert.deepEqual(resolveNotificationRoute(notice({targetUrl:target})).route,{pathname:'/notification-web-target',params:{target:exact}})
   assert.equal(notificationWebUrl(exact),'https://ecfc.fans'+exact)
 }
 assert.equal(notificationWebUrl('/checkin?date=2026-12-30&message=abc&token=private'),'https://ecfc.fans/checkin?date=2026-12-30&message=abc')
 assert.equal(notificationWebUrl('/shun-master?challenge=../private'),null)
 assert.equal(notificationWebUrl('https://evil.invalid/checkin?message=x'),null)
 assert.equal(notificationWebUrl('//evil.invalid/shun-master?challenge=abc'),null)
 assert.equal(notificationWebUrl('/unrelated?path=/shun-master?challenge=abc'),null)
 assert.deepEqual(resolveNotificationRoute(notice({type:'SYSTEM',targetUrl:'/studio/revenue'})).route,'/creator-revenue')
 assert.deepEqual(resolveNotificationRoute(notice({type:'SYSTEM',targetUrl:null,link:'/studio/revenue'})).route,'/creator-revenue')
 for(const targetUrl of ['/studio/revenue?creatorId=user-b','/studio/revenue?userId=user-b','/studio/revenue#foreign','/studio/revenue/extra','//evil.invalid/studio/revenue','https://evil.invalid/studio/revenue']) assert.equal(resolveNotificationRoute(notice({type:'SYSTEM',targetUrl})).route,null)
})

test('compact type labels come from server projections; medical department branding does not replace real users; duplicate copy disappears',()=>{
 const broadcast=notificationPresentation(notice({source:'system',type:'SYSTEM',typeLabel:'系统',actorUid:null,actorName:null,title:'活动提醒',content:'  活动提醒  '}))
 assert.deepEqual(broadcast,{system:true,typeLabel:'医务部',title:'活动提醒',body:null,actorLabel:'医务部'})
 const reply=notificationPresentation(notice({replySourceKind:'post',replyPreview:'实际回复内容'}))
 assert.deepEqual(reply,{system:false,typeLabel:'帖子回复',title:'合成回复者：实际回复内容',body:null,actorLabel:'合成回复者'})
 const items=[notice({id:'read',isRead:true}),notice({id:'u1'}),notice({id:'u2'})]
 assert.deepEqual(unreadNotificationOrder(items).map(item=>item.id),['u1','u2','read'])
})

const postReply=(id:string,replies:PostReply[]=[]):PostReply=>({id,content:id,createdAt:'2026-12-30T00:00:00Z',likeCount:0,author:{id:'owner',uid:1,nickname:'合成患者'},replies})
test('focus request uses real authenticated API adapter and nested target offset calculation',async t=>{
 const root=postReply('root41',[postReply('child1',[postReply('child2')])])
 const get=t.mock.method(apiClient,'get',async <T>(path:string,options:{authenticated?:boolean})=>{
   assert.equal(options.authenticated,true)
   assert.equal(path,'/api/posts/post1/replies?page=1&pageSize=20&sort=floor&direction=asc&focus=child2')
   return {replies:[root],pinned:null,page:3,pageSize:20,total:45,totalPages:3,hasMore:false,focus:{status:'found',id:'child2',rootId:'root41'}} as T
 })
 const response=await repliesApi.list('post1',{focus:'child2'})
 assert.equal(response.page,3);assert.deepEqual(response.focus,{status:'found',id:'child2',rootId:'root41'})
 assert.equal(findPostReplyRootIndex([postReply('earlier'),...response.replies],'child2'),1)
 assert.equal(findPostReplyRootIndex(response.replies,'deleted'),-1)
 assert.equal(safePostReplyFocus(['child2']),undefined)
 assert.equal(safePostReplyFocus('../private'),undefined)
 assert.equal(postReplyFocusOffset({scroll:600,viewportY:90,viewportHeight:640,targetY:540,targetHeight:150,contentHeight:4000}),1038)
 assert.equal(postReplyFocusOffset({scroll:3300,viewportY:90,viewportHeight:640,targetY:710,targetHeight:150,contentHeight:4000}),3360)
 assert.equal(postReplyFocusOffset({scroll:600,viewportY:90,viewportHeight:640,targetY:0,targetHeight:0,contentHeight:4000}),null)
 assert.equal(get.mock.calls.length,1)
})

test('actual notification feed presses native deep-link, marks after confirmation, and preserves direct reply composer and row ordering',async t=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
 const code=ts.transpileModule(readFileSync('app/(tabs)/notifications.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText
 const target=notice({id:'reply1',replyPreview:'实际回复内容',replySourceKind:'post',replyDisabledReason:null,replyTarget:{kind:'post',resourceId:'post1',parentId:'child2'}})
 const system=notice({id:'system1',source:'system',type:'SYSTEM',typeLabel:'系统',actorName:null,actorUid:null,title:'医务部提醒',content:'医务部提醒',link:'/studio/revenue',targetUrl:'/studio/revenue'})
 const old=notice({id:'old',type:'LIKE',typeLabel:'点赞',title:'旧点赞',content:null,isRead:true})
 const calls:unknown[]=[],marked:string[]=[]
 let resolveMark:()=>void=()=>{}
 let user='user-a'
 const followRows=[notice({id:'follow1',type:'FOLLOW',actorUid:42,actorProfile:{id:'actor-42',uid:42,quickRelation:'FOLLOW_BACK'}}),notice({id:'follow2',type:'FOLLOW',actorUid:42,actorProfile:{id:'actor-42',uid:42,quickRelation:'FOLLOW_BACK'}})]
 const followCalls:string[]=[];let finishFollow:(result:{followed:boolean;relation:string})=>void=()=>{}
 const RNList=(props:{data:AppNotification[];renderItem:(v:{item:AppNotification})=>React.ReactNode;ListHeaderComponent:React.ReactNode;ListEmptyComponent:React.ReactNode})=>React.createElement('List',null,props.ListHeaderComponent,props.data.length?props.data.map(item=>React.createElement(React.Fragment,{key:item.id},props.renderItem({item}))):props.ListEmptyComponent)
 const modules:Record<string,unknown>={
  react:React,'react/jsx-runtime':await import('react/jsx-runtime'),
  'react-native':{ActivityIndicator:'ActivityIndicator',Alert:{alert:(...args:unknown[])=>calls.push(args)},FlatList:RNList,Image:'Image',KeyboardAvoidingView:'KeyboardAvoidingView',Platform:{OS:'android'},Pressable:'Pressable',StyleSheet:{create:(v:unknown)=>v,hairlineWidth:1},Text:'Text',View:'View'},
  'expo-router':{useRouter:()=>({push:(value:unknown)=>calls.push(value)}),useFocusEffect:(effect:React.EffectCallback)=>React.useEffect(effect,[effect])},
  '@/src/api/client':{ApiError:Error,getUserFacingErrorMessage:(e:Error)=>e.message,apiClient:{getSessionGeneration:()=>user==='user-a'?1:2}},
  '@/src/lib/display-read-cache':{displayReadCache:new SessionReadCache(()=>user==='user-a'?1:2)},
  '@/src/api/profile':{profileApi:{follow:(id:string)=>{followCalls.push(id);return new Promise(resolve=>{finishFollow=resolve})}}},
  '@/src/lib/notification-follow-back':{notificationFollowActor,followReceiptRelation,withNotificationActorRelation},
  '@/src/api/notifications':{notificationsApi:{list:async(_page:number,_size:number,scope:string)=>({notifications:user==='user-a'?(scope==='follow'?followRows:[old,target,system]):[],page:1,hasMore:false,unreadCount:2}),unreadCount:async()=>({count:user==='user-a'?2:0}),markRead:async(id:string)=>{marked.push(id);await new Promise<void>(r=>resolveMark=r)},markAllRead:async()=>{}}},
  '@/src/auth/AuthProvider':{useAuth:()=>({status:'authenticated',user:{id:user},sessionGeneration:user==='user-a'?1:2})},
  '@/src/components/Avatar':{Avatar:'Avatar'},'@/src/components/NotificationDirectReply':{NotificationDirectReply:'NotificationDirectReply'},
  '@/src/lib/notification-direct-reply':{directPostReplyTarget,settleDirectReplyRead},
  '@/src/lib/notification-presentation':{notificationPresentation,unreadNotificationOrder},
  '@/src/components/EmptyView':{EmptyView:'EmptyView'},'@/src/components/ErrorView':{ErrorView:'ErrorView'},'@/src/components/Screen':{Screen:'Screen'},
  '@/src/lib/date':{formatServerDate:()=> '12/30 08:00'},
  '@/src/lib/notification-route':{resolveNotificationRoute,navigateResolvedNotification,notificationNavigationKey,isDuplicateNotificationNavigation},
  '@/src/features/push-notifications/NotificationPermissionUI':{NotificationPermissionDialog:'NotificationPermissionDialog',shouldPresentPermissionDialogOnce:async()=>false},
  '@/src/theme':{useAppTheme:()=>({colors:{background:'#fff',surface:'#fff',text:'#111',textMuted:'#666',border:'#ddd',accent:'#168',accentSoft:'#eef',danger:'#800',success:'#080'}})},
  '../../assets/images/icon.png':1
 }
 const mod={exports:{} as {default:React.ComponentType;NotificationFeed:React.ComponentType<{scope:string}>}}
 runInNewContext(code,{module:mod,exports:mod.exports,require:(id:string)=>modules[id],__DEV__:false})
 let tree!:Renderer.ReactTestRenderer
 const element=()=>React.createElement(mod.exports.default)
 await act(async()=>{tree=Renderer.create(element());await Promise.resolve()})
 t.after(async()=>{await act(async()=>tree.unmount())})
 const find=(kind:string)=>tree.root.findAllByType(kind as React.ElementType)
 const texts=()=>find('Text').map(node=>node.children.join('')).join('|')
 const order=()=>find('View').filter(node=>typeof node.props.testID==='string'&&node.props.testID.startsWith('notification-row-')).map(node=>node.props.testID)
 assert.deepEqual(order(),['notification-row-reply1','notification-row-system1','notification-row-old'])
 assert.match(texts(),/医务部/)
 assert.equal(texts().split('医务部提醒').length-1,1)
 assert.match(texts(),/合成回复者：实际回复内容/)
 const actions=find('Pressable')
 const open=actions.find(node=>typeof node.props.accessibilityLabel==='string'&&node.props.accessibilityLabel.startsWith('查看 合成回复者'))
 assert.ok(open)
 await act(async()=>open.props.onPress({timeStamp:1234}))
 assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1))),{pathname:'/post/[postId]',params:{postId:'post1',focus:'child2'}})
 assert.deepEqual(marked,['reply1'])
 assert.deepEqual(order(),['notification-row-reply1','notification-row-system1','notification-row-old'])
 await act(async()=>resolveMark())
 assert.deepEqual(order(),['notification-row-system1','notification-row-reply1','notification-row-old'])
 const salary=find('Pressable').find(node=>typeof node.props.accessibilityLabel==='string'&&node.props.accessibilityLabel==='查看 '+system.title)
 assert.ok(salary)
 await act(async()=>salary.props.onPress({timeStamp:2500}))
 assert.equal(calls.at(-1),'/creator-revenue')
 assert.deepEqual(marked,['reply1','system1'])
 await act(async()=>resolveMark())
 const direct=find('Pressable').find(node=>node.findAllByType('Text' as React.ElementType).some(inner=>inner.children.join('')==='直接回复'))
 assert.ok(direct)
 await act(async()=>direct.props.onPress())
 assert.equal(find('NotificationDirectReply').length,1)
 assert.equal(marked.length,2)

 user='user-b'
 await act(async()=>tree.update(element()))
 assert.equal(find('NotificationDirectReply').length,0)
 assert.doesNotMatch(texts(),/实际回复内容/)
 // The actual follow list receives one server relationship per actor; duplicate
 // historical notifications must not double-follow or cross an account change.
 user='user-a'
 const followElement=()=>React.createElement(mod.exports.NotificationFeed,{scope:'follow',key:user})
 await act(async()=>tree.update(followElement()))
 const back=()=>find('Pressable').filter(node=>String(node.props.testID).startsWith('notification-follow-back-'))
 assert.equal(back().length,2)
 assert.doesNotMatch(texts(),/已全部读完|全部已读|条未读/)
 const header = find('Text').find(node=>node.props.testID==='notification-header-title'); assert.ok(header); assert.equal(header.children.join(''),'关注')
 await act(async()=>{back()[0].props.onPress();back()[1].props.onPress()})
 assert.deepEqual(followCalls,['actor-42'])
 await act(async()=>finishFollow({followed:true,relation:'MUTUAL'}))
 assert.equal(back().length,0)
 assert.match(texts(),/互相关注/)
 await act(async()=>{user='user-b';tree.update(followElement())})
 assert.equal(back().length,0)
})

test('acknowledging an already-read row still normalizes unread-first order',()=>{
 const rows=[notice({id:'first',isRead:true}),notice({id:'unread',isRead:false}),notice({id:'older',isRead:true})]
 assert.deepEqual(unreadNotificationOrder(settleDirectReplyRead(rows,'personal:first')).map(row=>row.id),['unread','first','older'])
})
