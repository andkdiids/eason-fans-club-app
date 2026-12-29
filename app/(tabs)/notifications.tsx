import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError, getUserFacingErrorMessage } from '@/src/api/client'
import { notificationsApi } from '@/src/api/notifications'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { NotificationDirectReply } from '@/src/components/NotificationDirectReply'
import { directPostReplyTarget, settleDirectReplyRead } from '@/src/lib/notification-direct-reply'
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
import type { AppNotification } from '@/src/types/notification'
import { NotificationPermissionDialog, shouldPresentPermissionDialogOnce } from '@/src/features/push-notifications/NotificationPermissionUI'
import { useAppTheme } from '@/src/theme'

export default function NotificationsScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status,user,sessionGeneration } = useAuth()
  const [items, setItems] = useState<AppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const lastNavigationRef = useRef<NotificationNavigationStamp | null>(null)
  const [permissionDialogVisible, setPermissionDialogVisible] = useState(false)
  const [replying,setReplying]=useState<AppNotification|null>(null)
  const [replyAcknowledgement,setReplyAcknowledgement]=useState('')
  const replyTarget=replying?directPostReplyTarget(replying):null
  const replyKey=replying?`${user?.id}:${sessionGeneration}:${replying.source}:${replying.id}`:null

  useEffect(() => {
    if (status !== 'authenticated') return
    void shouldPresentPermissionDialogOnce().then((shouldPresent) => {
      if (shouldPresent) setPermissionDialogVisible(true)
    })
  }, [status])

  const load = useCallback(async (nextPage: number, replace: boolean) => {
    if (replace) setRefreshing(true)
    else setLoading(true)
    setErrorMessage(null)
    try {
      const [response, unread] = await Promise.all([notificationsApi.list(nextPage), nextPage === 1 ? notificationsApi.unreadCount() : Promise.resolve(null)])
      const nextItems = response.notifications || response.items || []
      setItems((current) => replace ? nextItems : [...current, ...nextItems.filter((item) => !current.some((existing) => existing.id === item.id && existing.source === item.source))])
      setPage(response.page)
      setHasMore(response.hasMore)
      if (unread) setUnreadCount(unread.count)
      else setUnreadCount(response.unreadCount)
    } catch (error) {
      setErrorMessage(error instanceof ApiError && error.status === 401
        ? '通知暂时无法加载，请稍后重试。'
        : getUserFacingErrorMessage(error, '通知暂时无法加载'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    if (status === 'authenticated') void load(1, true)
  }, [load, status])

  const openNotification = (item: AppNotification, eventTime: number) => {
    const target = resolveNotificationRoute(item)
    const navigationKey = notificationNavigationKey(item)
    if (target.route && isDuplicateNotificationNavigation(lastNavigationRef.current, navigationKey, eventTime)) return
    if (target.route) lastNavigationRef.current = { key: navigationKey, at: eventTime }

    if (!item.isRead) {
      setItems((current) => current.map((entry) => entry.id === item.id && entry.source === item.source ? { ...entry, isRead: true } : entry))
      setUnreadCount((value) => Math.max(0, value - 1))
    }

    if (__DEV__) {
      console.log('[NOTIFICATION_NAV]', {
        notificationType: item.type,
        targetKind: target.targetKind,
        resolvedRoute: target.resolvedRoute,
        hasTarget: Boolean(target.route),
      })
    }
    const navigated = navigateResolvedNotification(target, {
      markRead: item.isRead ? undefined : () => notificationsApi.markRead(item.id, item.source),
      navigate: (route) => router.push(route),
    })
    if (!navigated) Alert.alert('无法打开通知', target.message || '内容已不存在。')
  }

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后即可查看通知。" /></Screen>

  return (
    <Screen edges={['top']}>
      <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
      <FlatList
        contentContainerStyle={items.length ? styles.list : styles.emptyList}
        data={items}
        extraData={replyKey}
        keyExtractor={(item) => `${item.source}:${item.id}`}
        ListHeaderComponent={<View style={styles.header}><View><Text style={[styles.title, { color: theme.colors.text }]}>通知</Text><Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>{unreadCount ? `${unreadCount} 条未读` : '已全部读完'}</Text></View>{unreadCount ? <Pressable disabled={!!replying} onPress={() => { void notificationsApi.markAllRead().then(() => { setItems((current) => current.map((item) => ({ ...item, isRead: true }))); setUnreadCount(0) }).catch(() => undefined) }}><Text style={[styles.markAll, { color: theme.colors.accent }]}>全部已读</Text></Pressable> : null}</View>}
        ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.spinner} /> : errorMessage ? <ErrorView message={errorMessage} onRetry={() => void load(1, true)} /> : <EmptyView message="暂无通知" />}
        ListFooterComponent={loading && items.length ? <ActivityIndicator color={theme.colors.accent} style={styles.footer} /> : null}
        onEndReached={() => { if (hasMore && !loading && !replying) void load(page + 1, false) }}
        onEndReachedThreshold={0.5}
        onRefresh={replying?undefined:()=>void load(1, true)}
        refreshing={refreshing}
        renderItem={({ item }) => {
          const body = item.replyPreview || item.content || item.title
          const target=directPostReplyTarget(item)
          const selected=replying?.id===item.id&&replying?.source===item.source
          return <View><Pressable disabled={!!replying} onPress={(event) => openNotification(item, event.timeStamp)} style={({ pressed }) => [styles.item, { backgroundColor: item.isRead ? theme.colors.background : theme.colors.surface, borderColor: theme.colors.border, opacity: pressed ? 0.75 : 1 }]}>
            <Avatar uid={item.actorUid} label={item.actorName || item.typeLabel || '通知'} size={40} uri={item.actorAvatarUrl} />
            <View style={styles.itemBody}><View style={styles.itemTop}><Text style={[styles.itemTitle, { color: theme.colors.text }]}>{item.title || item.typeLabel || '通知'}</Text>{!item.isRead ? <View style={[styles.dot, { backgroundColor: theme.colors.accent }]} /> : null}</View><Text numberOfLines={3} style={[styles.itemText, { color: theme.colors.textMuted }]}>{body}</Text><Text style={[styles.itemDate, { color: theme.colors.textMuted }]}>{formatServerDate(item.createdAt)}</Text></View>
          </Pressable>{target?<Pressable accessibilityRole="button" disabled={!!replying} onPress={()=>{setReplyAcknowledgement('');setReplying(item)}} style={{alignSelf:'flex-start',marginLeft:76,marginTop:-6,marginBottom:10,minHeight:32,justifyContent:'center'}}><Text style={{color:selected?theme.colors.textMuted:theme.colors.accent,fontSize:13}}>{selected?'正在回复':'直接回复'}</Text></Pressable>:null}</View>
        }}
      />
      {replyAcknowledgement?<Text accessibilityLiveRegion="polite" style={{fontSize:12,color:theme.colors.success,paddingHorizontal:16,paddingBottom:6}}>{replyAcknowledgement}</Text>:null}
      {replying&&replyTarget&&replyKey?<NotificationDirectReply key={replyKey} target={replyTarget} label={replying.actorName||'院友'} ownerKey={replyKey} onCancel={()=>setReplying(null)} onSuccess={()=>{const item=replying;setReplying(null);setReplyAcknowledgement('回复成功');if(!item.isRead)void notificationsApi.markRead(item.id,item.source).then(()=>{setItems(current=>settleDirectReplyRead(current,`${item.source}:${item.id}`));setUnreadCount(n=>Math.max(0,n-1))}).catch(()=>undefined)}}/>:null}
      </KeyboardAvoidingView>
      <NotificationPermissionDialog visible={permissionDialogVisible} onDone={() => setPermissionDialogVisible(false)} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  list: { paddingBottom: 24 },
  emptyList: { flexGrow: 1, paddingBottom: 24 },
  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 22, paddingBottom: 14 },
  title: { fontSize: 26, fontWeight: '800' },
  subtitle: { marginTop: 4, fontSize: 13 },
  markAll: { fontSize: 13, fontWeight: '700', paddingBottom: 2 },
  item: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 10, padding: 13, borderWidth: 1, borderRadius: 2 },
  itemBody: { flex: 1, marginLeft: 10 },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  itemTitle: { flex: 1, fontSize: 14, fontWeight: '700' },
  itemText: { marginTop: 5, fontSize: 13, lineHeight: 19 },
  itemDate: { marginTop: 7, fontSize: 11 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  spinner: { paddingVertical: 28 },
  footer: { paddingVertical: 18 },
})
