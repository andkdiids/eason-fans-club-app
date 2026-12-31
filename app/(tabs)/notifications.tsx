import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { ApiError, apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { profileApi } from '@/src/api/profile'
import { followReceiptRelation, notificationFollowActor, withNotificationActorRelation } from '@/src/lib/notification-follow-back'
import { notificationsApi,type NativeNotificationScope } from '@/src/api/notifications'
import { useAuth } from '@/src/auth/AuthProvider'
import { displayReadCache } from '@/src/lib/display-read-cache'
import { Avatar } from '@/src/components/Avatar'
import { NotificationDirectReply } from '@/src/components/NotificationDirectReply'
import { directPostReplyTarget, settleDirectReplyRead } from '@/src/lib/notification-direct-reply'
import { notificationPresentation, unreadNotificationOrder } from '@/src/lib/notification-presentation'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { formatServerDate } from '@/src/lib/date'
import {
  isDuplicateNotificationNavigation,
  navigateResolvedNotification,
  notificationNavigationKey,
  resolveNotificationRoute,
  type NotificationNavigationStamp,
} from '@/src/lib/notification-route'
import type { AppNotification, NotificationQuickRelation, NotificationsResponse } from '@/src/types/notification'
import { NotificationPermissionDialog, shouldPresentPermissionDialogOnce } from '@/src/features/push-notifications/NotificationPermissionUI'
import { useAppTheme } from '@/src/theme'

export default function NotificationsScreen() {
  const { status,user,sessionGeneration } = useAuth()
  if (status !== 'authenticated' || !user?.id) return <Screen><ErrorView title="需要登录" message="登录后即可查看通知。" /></Screen>
  // A session/key change retires every list mutation and composer together.
  return <NotificationFeed key={user.id+':'+sessionGeneration+':inbox'} scope="inbox" />
}

export function NotificationFeed({scope='inbox'}:{scope?:NativeNotificationScope}) {
  const theme = useAppTheme()
  const router = useRouter()
  const { user,sessionGeneration } = useAuth()
  const cacheKey = 'notification-first:' + scope
  const [initial] = useState(() => user?.id ? displayReadCache.peek<NotificationsResponse>(cacheKey, 60_000) : null)
  const [items, setItems] = useState<AppNotification[]>(() => unreadNotificationOrder(initial?.notifications || initial?.items || []))
  const [unreadCount, setUnreadCount] = useState(initial?.unreadCount ?? 0)
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(initial?.hasMore ?? false)
  const [loaded, setLoaded] = useState(Boolean(initial))
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const lastNavigationRef = useRef<NotificationNavigationStamp | null>(null)
  const [permissionDialogVisible, setPermissionDialogVisible] = useState(false)
  const [replying,setReplying]=useState<AppNotification|null>(null)
  const [replyAcknowledgement,setReplyAcknowledgement]=useState('')
  const [markingAll,setMarkingAll]=useState(false)
  const ownerGeneration=useRef(apiClient.getSessionGeneration())
  const pendingFollows=useRef(new Set<string>())
  const [followingIds,setFollowingIds]=useState<string[]>([])
  const followEpoch=useRef(0)
  const followOverrides=useRef(new Map<string,{uid:number;relation:NotificationQuickRelation;epoch:number}>())
  const active=useRef(true),requestSequence=useRef(0),pageInFlight=useRef(false)
  const readPending=useRef(new Set<string>()),readDone=useRef(new Set<string>()),readEpoch=useRef(0),markAllPending=useRef(false)
  const replyTarget=replying?directPostReplyTarget(replying):null
  const replyKey=replying?`${user?.id}:${sessionGeneration}:${replying.source}:${replying.id}`:null

  useLayoutEffect(()=>{active.current=true;return()=>{active.current=false;requestSequence.current++;pageInFlight.current=false}},[])
  useEffect(() => {
    if(scope!=='inbox')return
    void shouldPresentPermissionDialogOnce().then((shouldPresent) => {
      if (active.current && shouldPresent) setPermissionDialogVisible(true)
    })
  }, [scope])

  const load = useCallback(async (nextPage: number, replace: boolean, manual = false, force = false) => {
    if (!active.current || ownerGeneration.current !== apiClient.getSessionGeneration() || !replace && pageInFlight.current) return
    pageInFlight.current=true
    const sequence=++requestSequence.current,version=readEpoch.current,relationVersion=followEpoch.current
    const current=()=>active.current&&requestSequence.current===sequence&&ownerGeneration.current===apiClient.getSessionGeneration()
    if (manual) setRefreshing(true)
    else if (!replace) setLoading(true)
    setErrorMessage(null)
    try {
      const request=()=>notificationsApi.list(nextPage,20,scope)
      const response=await (nextPage===1&&replace ? displayReadCache.read(cacheKey,request,15_000,manual||force) : request())
      if(!current())return
      const nextItems=(response.notifications || response.items || []).map(item=>{
        const override=item.actorProfile&&followOverrides.current.get(item.actorProfile.id)
        const next=override&&override.epoch>relationVersion?withNotificationActorRelation(item,item.actorProfile!.id,override.uid,override.relation):item
        return readDone.current.has(notificationNavigationKey(next))?{...next,isRead:true}:next
      })
      setItems(existing=>unreadNotificationOrder(replace ? nextItems : [...existing,...nextItems.filter(item=>!existing.some(prior=>notificationNavigationKey(prior)===notificationNavigationKey(item)))]))
      setPage(response.page)
      setHasMore(response.hasMore)
      setLoaded(true)
      if(version===readEpoch.current)setUnreadCount(response.unreadCount)
    } catch (error) {
      if(!current())return
      if(error instanceof ApiError && [401,403,404,410].includes(error.status)){displayReadCache.forget(cacheKey);setItems([]);setUnreadCount(0);setHasMore(false);setLoaded(false)}
      setErrorMessage(error instanceof ApiError && error.status === 401 ? '通知暂时无法加载，请稍后重试。' : getUserFacingErrorMessage(error, '通知暂时无法加载'))
    } finally {
      if(current()){pageInFlight.current=false;setLoading(false);setRefreshing(false)}
    }
  }, [scope,cacheKey])

  useEffect(() => { if(scope!=='follow')void load(1,true) }, [load,scope])
  useFocusEffect(useCallback(()=>{if(scope==='follow')void load(1,true)},[scope,load]))

  const followBack=async(item:AppNotification)=>{
    const actor=notificationFollowActor(item,user?.id)
    const isCurrent=()=>active.current&&ownerGeneration.current===apiClient.getSessionGeneration()
    if(scope!=='follow'||!actor||actor.relation!=='FOLLOW_BACK'||!isCurrent()||pendingFollows.current.has(actor.id))return
    displayReadCache.forget(cacheKey);pendingFollows.current.add(actor.id);setFollowingIds(current=>[...current,actor.id]);setErrorMessage(null)
    try{
      const receipt=await profileApi.follow(actor.id)
      if(!isCurrent())return
      const relation=followReceiptRelation(receipt)
      if(!relation)throw new Error('关注结果暂未确认，请刷新后查看')
      displayReadCache.forget(cacheKey);const epoch=++followEpoch.current
      followOverrides.current.set(actor.id,{uid:actor.uid,relation,epoch})
      setItems(current=>current.map(row=>withNotificationActorRelation(row,actor.id,actor.uid,relation)))
    }catch(error){if(isCurrent())setErrorMessage(getUserFacingErrorMessage(error,'回关暂时失败，请刷新后重试'))}
    finally{pendingFollows.current.delete(actor.id);if(isCurrent())setFollowingIds(current=>current.filter(id=>id!==actor.id))}
  }

  const markRead=useCallback(async(item:AppNotification)=>{
    const key=notificationNavigationKey(item)
    if(!active.current||item.isRead||readPending.current.has(key)||readDone.current.has(key))return
    displayReadCache.forget(cacheKey);readPending.current.add(key)
    try{
      await notificationsApi.markRead(item.id,item.source)
      if(!active.current||ownerGeneration.current!==apiClient.getSessionGeneration())return
      if(readDone.current.has(key))return
      displayReadCache.forget(cacheKey);readDone.current.add(key);readEpoch.current++
      setItems(current=>unreadNotificationOrder(settleDirectReplyRead(current,key)))
      setUnreadCount(value=>Math.max(0,value-1))
    }finally{readPending.current.delete(key)}
  },[])

  const markAll=async()=>{
    if(markAllPending.current||!active.current||replying)return
    displayReadCache.forget(cacheKey);markAllPending.current=true;setMarkingAll(true)
    try{
      const receipt=await notificationsApi.markAllRead(scope)
      if(!active.current||ownerGeneration.current!==apiClient.getSessionGeneration())return
      displayReadCache.forget(cacheKey);readEpoch.current++;requestSequence.current++;pageInFlight.current=false;setLoading(false);setRefreshing(false)
      readDone.current.clear() // older loads are invalidated; trust the fresh scoped server page
      setItems(current=>current.map(item=>({...item,isRead:true})));setUnreadCount((scope==='inbox'||scope==='follow')&&typeof receipt?.unreadCount==='number'?Math.max(0,receipt.unreadCount):0);void load(1,true,false,true)
    }catch(error){if(active.current)setErrorMessage(getUserFacingErrorMessage(error,'标记已读失败'))}
    finally{markAllPending.current=false;if(active.current)setMarkingAll(false)}
  }

  const openNotification = (item: AppNotification, eventTime: number) => {
    if(!active.current||replying)return
    const target = resolveNotificationRoute(item)
    const navigationKey = notificationNavigationKey(item)
    if (target.route && isDuplicateNotificationNavigation(lastNavigationRef.current, navigationKey, eventTime)) return
    if (target.route) lastNavigationRef.current = { key: navigationKey, at: eventTime }
    if (__DEV__) console.log('[NOTIFICATION_NAV]', { notificationType:item.type, targetKind:target.targetKind, hasTarget:Boolean(target.route) })
    const navigated = navigateResolvedNotification(target, {
      markRead: item.isRead ? undefined : () => markRead(item),
      navigate: (route) => router.push(route),
    })
    const raw=item.targetUrl||item.link
    // Broadcasts and self-referential notices are read in this feed, with no
    // fabricated destination and no bogus "missing content" alert.
    if (!navigated && raw && !/^\/notifications(?:#notification-[A-Za-z0-9_-]+)?$/.test(raw)) Alert.alert('无法打开通知', target.message || '内容已不存在。')
  }

  return <Screen edges={['top']}>
      <View style={styles.flex}>
      <FlatList
        contentContainerStyle={items.length ? styles.list : styles.emptyList}
        data={items}
        extraData={replyKey}
        keyExtractor={notificationNavigationKey}
        ListHeaderComponent={<View style={[styles.header,{borderColor:theme.colors.border}]} testID="notification-list-header">
          <View pointerEvents="none" style={styles.headerCenter}><Text testID="notification-header-title" style={[styles.title,{color:theme.colors.text}]}>{scope==='inbox'?'通知':scope==='like'?'点赞':scope==='follow'?'关注':'评论'}</Text></View>
          {scope!=='inbox'?<Pressable accessibilityLabel="返回" accessibilityRole="button" onPress={()=>router.back()} style={styles.headerAction}><Text style={{color:theme.colors.accent}}>‹ 返回</Text></Pressable>:<View/>}
          {scope!=='follow'&&loaded&&unreadCount>0?<View style={styles.headerRight}><Text style={[styles.subtitle,{color:theme.colors.accent}]}>{unreadCount} 条未读</Text><Pressable accessibilityRole="button" disabled={!!replying||markingAll} onPress={()=>void markAll()} style={styles.markAllAction}><Text style={[styles.markAll,{color:theme.colors.accent}]}>{markingAll?'处理中…':'全部已读'}</Text></Pressable></View>:<View/>}
        </View>}
        ListEmptyComponent={!loaded&&!errorMessage ? <NotificationListSkeleton /> : errorMessage ? <ErrorView message={errorMessage} onRetry={() => void load(1,true,false,true)} /> : <EmptyView message="暂无通知" />}
        ListFooterComponent={loading&&items.length&&pageInFlight.current&&!refreshing ? <ActivityIndicator color={theme.colors.accent} style={styles.footer} /> : errorMessage&&items.length ? <ErrorView message={errorMessage} onRetry={()=>void load(1,true,false,true)}/> : null}
        onEndReached={() => { if (hasMore && !loading && !replying) void load(page+1,false) }}
        onEndReachedThreshold={0.5}
        onRefresh={replying?undefined:()=>void load(1,true,true)}
        refreshing={refreshing}
        renderItem={({ item }) => {
          const copy=notificationPresentation(item)
          const destination=resolveNotificationRoute(item)
          const target=directPostReplyTarget(item)
          const selected=replying?.id===item.id&&replying?.source===item.source
          const followActor=scope==='follow'?notificationFollowActor(item,user?.id):null
          const followBusy=Boolean(followActor&&followingIds.includes(followActor.id))
          const accent=item.isRead?theme.colors.border:theme.colors.accent
          return <View testID={`notification-row-${item.id}`} style={[styles.item, { backgroundColor:item.isRead?theme.colors.background:theme.colors.accentSoft,borderBottomColor:theme.colors.border,borderLeftColor:item.isRead?'transparent':theme.colors.accent }]}>
            <Pressable disabled={!!replying} accessibilityLabel={copy.actorLabel} onPress={event=>openNotification(item,event.timeStamp)} style={styles.avatarArea}>
              {copy.system?<MedicalDepartmentAvatar/>:<Avatar uid={item.actorUid} label={copy.actorLabel} size={36} uri={item.actorAvatarUrl}/>}
            </Pressable>
            <View style={styles.itemBody}>
              <Pressable accessibilityRole="button" disabled={!!replying} onPress={event=>openNotification(item,event.timeStamp)} style={({pressed})=>[styles.message,{opacity:pressed?0.78:1}]}>
                <View style={styles.itemTop}>
                  <Text style={[styles.typeLabel,{color:item.isRead?theme.colors.textMuted:theme.colors.accent,borderColor:accent}]}>{copy.typeLabel}</Text>
                  <Text numberOfLines={2} style={[styles.itemTitle,{color:theme.colors.text,fontWeight:item.isRead?'600':'700'}]}>{copy.title}</Text>
                  {!item.isRead?<View accessibilityLabel="未读" style={[styles.dot,{backgroundColor:theme.colors.accent}]}/>:null}
                </View>
                {copy.body?<Text numberOfLines={3} style={[styles.itemText,{color:theme.colors.textMuted}]}>{copy.body}</Text>:null}
              </Pressable>
              <View style={styles.metaRow}>
                <Text numberOfLines={1} style={[styles.itemDate,{color:theme.colors.textMuted}]}>{formatServerDate(item.createdAt)}{copy.system&&copy.typeLabel!=='医务部'?' · 医务部':''}</Text>
                <View style={styles.actions}>
                  {followActor?.relation==='FOLLOW_BACK'?<Pressable testID={`notification-follow-back-${item.id}`} accessibilityRole="button" accessibilityLabel={`回关 ${copy.actorLabel}`} disabled={followBusy||!!replying} onPress={()=>void followBack(item)} style={[styles.followButton,{borderColor:theme.colors.accent,opacity:followBusy ? .6 : 1}]}><Text style={[styles.actionText,{color:theme.colors.accent}]}>{followBusy?'关注中':'回关'}</Text></Pressable>:followActor?.relation==='MUTUAL'||followActor?.relation==='FOLLOWING'?<Text style={[styles.actionText,{color:theme.colors.textMuted}]}>{followActor.relation==='MUTUAL'?'互相关注':'已关注'}</Text>:null}
                  {target?<Pressable accessibilityRole="button" disabled={!!replying} onPress={()=>{setReplyAcknowledgement('');setReplying(item)}} style={styles.action}><Text style={[styles.actionText,{color:selected?theme.colors.textMuted:theme.colors.accent}]}>{selected?'正在回复':'直接回复'}</Text></Pressable>:null}
                  {destination.route?<Pressable accessibilityRole="button" accessibilityLabel={`查看 ${copy.title}`} disabled={!!replying} onPress={event=>openNotification(item,event.timeStamp)} style={styles.action}><Text style={[styles.actionText,{color:theme.colors.accent}]}>查看 ›</Text></Pressable>:!item.isRead?<Pressable accessibilityRole="button" disabled={!!replying} onPress={()=>void markRead(item).catch(()=>undefined)} style={styles.action}><Text style={[styles.actionText,{color:theme.colors.accent}]}>已读 ✓</Text></Pressable>:null}
                </View>
              </View>
            </View>
          </View>
        }}
      />
      {replyAcknowledgement?<Text accessibilityLiveRegion="polite" style={{fontSize:12,color:theme.colors.success,paddingHorizontal:16,paddingBottom:6}}>{replyAcknowledgement}</Text>:null}
      {replying&&replyTarget&&replyKey?<NotificationDirectReply key={replyKey} target={replyTarget} label={replying.actorName||'院友'} ownerKey={replyKey} onCancel={()=>setReplying(null)} onSuccess={()=>{const item=replying;setReplying(null);setReplyAcknowledgement('回复成功');if(!item.isRead)void markRead(item).catch(()=>undefined)}}/>:null}
      </View>
      <NotificationPermissionDialog visible={permissionDialogVisible} onDone={()=>setPermissionDialogVisible(false)} />
    </Screen>
}
function NotificationListSkeleton(){
  const theme=useAppTheme()
  return <View accessible accessibilityLabel="正在读取通知" testID="notification-initial-skeleton">{[0,1,2,3,4,5].map(key=><View key={key} style={[styles.skeletonRow,{borderColor:theme.colors.border}]}><View style={[styles.skeletonAvatar,{backgroundColor:theme.colors.surfaceMuted}]}/><View style={styles.itemBody}><View style={[styles.skeletonLine,{backgroundColor:theme.colors.surfaceMuted,width:'68%'}]}/><View style={[styles.skeletonLine,{backgroundColor:theme.colors.surfaceMuted,width:'40%',marginTop:10}]}/></View></View>)}</View>
}
function MedicalDepartmentAvatar(){
  const theme=useAppTheme()
  const [loaded,setLoaded]=useState(false)
  return <View accessibilityLabel="医务部" style={[styles.systemLogo,{backgroundColor:theme.colors.accentSoft,alignItems:'center',justifyContent:'center',overflow:'hidden'}]}>
    {!loaded?<Text numberOfLines={1} style={{fontSize:9,fontWeight:'700',color:theme.colors.accent}}>医务部</Text>:null}
    <Image source={require('../../assets/images/icon.png')} accessibilityIgnoresInvertColors resizeMode="cover" onLoad={()=>setLoaded(true)} onError={()=>setLoaded(false)} style={[StyleSheet.absoluteFill,{opacity:loaded?1:0}]}/>
  </View>
}
const styles = StyleSheet.create({
  flex:{flex:1},list:{paddingBottom:20},emptyList:{flexGrow:1,paddingBottom:20},
  header:{minHeight:66,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingTop:9,paddingBottom:9,borderBottomWidth:StyleSheet.hairlineWidth},
  headerCenter:{position:'absolute',left:0,right:0,top:0,bottom:0,justifyContent:'center',alignItems:'center'},title:{fontSize:23,fontWeight:'800',textAlign:'center'},subtitle:{fontSize:11,fontWeight:'600'},headerAction:{minHeight:44,justifyContent:'center',paddingHorizontal:3},headerRight:{minWidth:64,alignItems:'flex-end',justifyContent:'center'},markAllAction:{minHeight:26,justifyContent:'center'},markAll:{fontSize:12,fontWeight:'700'},
  skeletonRow:{minHeight:72,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:16,borderBottomWidth:StyleSheet.hairlineWidth},skeletonAvatar:{width:36,height:36,borderRadius:18},skeletonLine:{height:9,borderRadius:4},
  item:{flexDirection:'row',alignItems:'center',paddingLeft:11,paddingRight:13,paddingVertical:8,gap:10,borderBottomWidth:StyleSheet.hairlineWidth,borderLeftWidth:3},
  avatarArea:{width:36,minHeight:44,justifyContent:'center',alignItems:'center'},systemLogo:{width:36,height:36,borderRadius:18},itemBody:{flex:1,minWidth:0},message:{paddingTop:2,paddingBottom:2},
  itemTop:{flexDirection:'row',alignItems:'center',gap:6},typeLabel:{fontSize:10,lineHeight:14,fontWeight:'600',paddingHorizontal:4,paddingVertical:1,borderWidth:StyleSheet.hairlineWidth,borderRadius:3},
  itemTitle:{flex:1,minWidth:0,fontSize:14,lineHeight:19},itemText:{marginTop:3,fontSize:13,lineHeight:18},dot:{width:7,height:7,borderRadius:4},
  metaRow:{minHeight:34,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},itemDate:{flex:1,minWidth:0,fontSize:11,lineHeight:16,fontVariant:['tabular-nums']},
  followButton:{minHeight:32,minWidth:48,alignItems:'center',justifyContent:'center',borderWidth:StyleSheet.hairlineWidth,borderRadius:5,paddingHorizontal:7},
  actions:{flexDirection:'row',alignItems:'center',gap:7},action:{minHeight:34,minWidth:44,justifyContent:'center',alignItems:'center',paddingHorizontal:2},actionText:{fontSize:12,lineHeight:17,fontWeight:'600'},
  spinner:{paddingVertical:28},footer:{paddingVertical:18},
})
