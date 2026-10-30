import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import * as Crypto from 'expo-crypto'
import { ApiError } from '@/src/api/client'
import { directMessagesApi } from '@/src/api/direct-messages'
import { phase4Api } from '@/src/api/phase4'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { filterContactFriends, sortContactFriends, type ContactSortMode } from '@/src/lib/contact-search'
import { profileRouteForUid } from '@/src/lib/user-identity'
import type { Friend } from '@/src/types/phase4'
import { useAppTheme } from '@/src/theme'

const UNGROUPED_FRIEND_GROUP_ID = '__ungrouped__'

export default function ContactsScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const params = useLocalSearchParams<{ shareText?: string | string[]; shareTitle?: string | string[] }>()
  const { status } = useAuth()
  const shareText = typeof params.shareText === 'string' && params.shareText.trim().length > 0 && params.shareText.length <= 1000 ? params.shareText : null
  const shareTitle = typeof params.shareTitle === 'string' && params.shareTitle.trim() ? params.shareTitle.slice(0, 80) : '分享内容'
  const [friends, setFriends] = useState<Friend[]>([])
  const [groups, setGroups] = useState<{ id: string; name: string; count?: number }[]>([])
  const [ungroupedCount, setUngroupedCount] = useState(0)
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null)
  const [sortMode, setSortMode] = useState<ContactSortMode>('server')
  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [loadMoreError, setLoadMoreError] = useState(false)
  const [groupTarget, setGroupTarget] = useState<Friend | null>(null)
  const [groupBusy, setGroupBusy] = useState(false)
  const [openingMessageFor, setOpeningMessageFor] = useState<string | null>(null)
  const requestSerial = useRef(0)
  const pageRef = useRef(1)
  const openingMessageRef = useRef(false)
  const shareMessageIds = useRef(new Map<string, string>())

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(searchInput.trim()), 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  const load = useCallback(async (refresh = false, append = false) => {
    const serial = ++requestSerial.current
    const requestedPage = append ? pageRef.current + 1 : 1
    if (append) setLoadingMore(true)
    else if (refresh) setRefreshing(true)
    else {
      setLoading(true)
      setFriends([])
    }
    if (append) setLoadMoreError(false)
    else setErrorMessage(null)
    try {
      const response = await phase4Api.friends(selectedGroup, requestedPage, 50)
      if (serial !== requestSerial.current) return
      setFriends((current) => append
        ? [...current, ...response.friends.filter((friend) => !current.some((existing) => existing.id === friend.id))]
        : response.friends)
      setGroups(response.groups)
      setUngroupedCount(response.ungroupedCount)
      pageRef.current = response.page
      setHasMore(response.hasMore)
    } catch (error) {
      if (serial === requestSerial.current) {
        if (append) setLoadMoreError(true)
        else setErrorMessage(error instanceof ApiError ? error.message : '通讯录暂时无法加载')
      }
    } finally {
      if (serial === requestSerial.current) {
        setLoading(false)
        setRefreshing(false)
        setLoadingMore(false)
      }
    }
  }, [selectedGroup])
  useEffect(() => { if (status === 'authenticated') void load() }, [load, status])

  const loadMore = useCallback(() => {
    if (hasMore && !loadingMore) void load(false, true)
  }, [hasMore, load, loadingMore])

  const openPrivateMessage = useCallback(async (friend: Friend) => {
    if (openingMessageRef.current) return
    openingMessageRef.current = true
    setOpeningMessageFor(friend.id)
    try {
      // This server operation is also the authoritative relationship check;
      // no conversation is created unless the mutual-follow rule passes.
      const conversationId = await directMessagesApi.openForUid(friend.uid)
      if (shareText) {
        // Keep the same id after an uncertain network failure so retries are idempotent server-side.
        let clientMessageId = shareMessageIds.current.get(conversationId)
        if (!clientMessageId) {
          clientMessageId = Crypto.randomUUID()
          shareMessageIds.current.set(conversationId, clientMessageId)
        }
        await directMessagesApi.sendText(conversationId, shareText, clientMessageId)
      }
      router.push({ pathname: '/messages/[conversationId]', params: {
        conversationId,
        peerName: friend.displayName || friend.nickname,
        peerAvatar: friend.avatarUrl || friend.profile?.avatarUrl || '',
        peerUid: String(friend.uid),
      } })
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        Alert.alert('暂不能私信', error.code === 'MUTUAL_FOLLOW_REQUIRED' ? '互相关注后才能发起私信。' : '当前无法发起私信。')
      } else if (error instanceof ApiError && error.status === 404) {
        Alert.alert('无法打开私信', '用户不存在或已不可用。')
      } else {
        Alert.alert('私信暂不可用', error instanceof Error ? error.message : '请稍后重试。')
      }
    } finally {
      openingMessageRef.current = false
      setOpeningMessageFor(null)
    }
  }, [router, shareText])

  const visibleFriends = useMemo(
    () => sortContactFriends(filterContactFriends(friends, searchQuery), sortMode),
    [friends, searchQuery, sortMode],
  )
  const searchPending = searchInput.trim() !== searchQuery

  const moveToGroup = async (groupId: string | null) => {
    if (!groupTarget || groupBusy) return
    setGroupBusy(true)
    try {
      await phase4Api.setFriendGroup(groupTarget.id, groupId)
      setGroupTarget(null)
      await load(true)
    } catch (error) { setErrorMessage(error instanceof ApiError ? error.message : '好友分组更新失败') } finally { setGroupBusy(false) }
  }

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后才能查看通讯录。" /></Screen>
  return <Screen edges={['top']}>
    <View style={styles.topBar}><Pressable onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.title, { color: theme.colors.text }]}>{shareText ? '选择好友' : '通讯录'}</Text><View style={styles.headerActions}>{shareText ? null : <><Pressable onPress={() => router.push('/messages')}><Text style={{ color: theme.colors.accent }}>私信</Text></Pressable><Pressable onPress={() => router.push('/friend-requests')}><Text style={{ color: theme.colors.accent }}>新的朋友</Text></Pressable></>}</View></View>
    {shareText ? <Text numberOfLines={1} style={[styles.shareContext, { color: theme.colors.textMuted }]}>{`分享「${shareTitle}」给一位好友`}</Text> : null}
    <View style={[styles.searchRow, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><TextInput autoCapitalize="none" autoCorrect={false} onChangeText={setSearchInput} placeholder="搜索好友" placeholderTextColor={theme.colors.textMuted} returnKeyType="search" style={[styles.searchInput, { color: theme.colors.text }]} value={searchInput} />{searchPending ? <ActivityIndicator color={theme.colors.accent} size="small" /> : searchInput ? <Pressable onPress={() => setSearchInput('')}><Text style={{ color: theme.colors.accent }}>清除</Text></Pressable> : null}</View>
    <View style={styles.groupRow}><Pressable onPress={() => setSelectedGroup(null)} style={[styles.groupChip, { borderColor: selectedGroup === null ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: selectedGroup === null ? theme.colors.accent : theme.colors.textMuted }}>全部</Text></Pressable><Pressable onPress={() => setSelectedGroup(UNGROUPED_FRIEND_GROUP_ID)} style={[styles.groupChip, { borderColor: selectedGroup === UNGROUPED_FRIEND_GROUP_ID ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: selectedGroup === UNGROUPED_FRIEND_GROUP_ID ? theme.colors.accent : theme.colors.textMuted }}>未分组 {ungroupedCount}</Text></Pressable>{groups.map((group) => <Pressable key={group.id} onPress={() => setSelectedGroup(group.id)} style={[styles.groupChip, { borderColor: selectedGroup === group.id ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: selectedGroup === group.id ? theme.colors.accent : theme.colors.textMuted }}>{group.name} {group.count || 0}</Text></Pressable>)}</View>
    <View style={styles.controls}><Pressable onPress={() => setSortMode('server')} style={[styles.control, { borderColor: sortMode === 'server' ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: sortMode === 'server' ? theme.colors.accent : theme.colors.textMuted }}>最近联系</Text></Pressable><Pressable onPress={() => setSortMode('az')} style={[styles.control, { borderColor: sortMode === 'az' ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: sortMode === 'az' ? theme.colors.accent : theme.colors.textMuted }}>A–Z</Text></Pressable></View>
    <FlatList
      data={visibleFriends}
      keyExtractor={(item) => item.id}
      contentContainerStyle={visibleFriends.length ? styles.list : styles.emptyList}
      ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.spinner} /> : errorMessage ? <ErrorView message={errorMessage} onRetry={() => void load(true)} /> : <EmptyView message={searchQuery ? '没有找到好友' : '还没有好友'} />}
      ListFooterComponent={hasMore || loadMoreError ? <Pressable accessibilityRole="button" disabled={loadingMore} onPress={loadMore} style={styles.loadMore}>{loadingMore ? <ActivityIndicator size="small" color={theme.colors.accent} /> : <Text style={{ color: theme.colors.accent }}>{loadMoreError ? '加载失败，点此重试' : '加载更多'}</Text>}</Pressable> : null}
      onEndReached={loadMore}
      onEndReachedThreshold={0.4}
      onRefresh={() => void load(true)}
      refreshing={refreshing}
      renderItem={({ item }) => <View style={[styles.friendRow, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Pressable style={styles.friendMain} onPress={() => { const route = profileRouteForUid(item.uid); if (route) router.push(route) }}><Avatar label={item.nickname} uri={item.avatarUrl || item.profile?.avatarUrl} /><View style={styles.friendText}><Text style={[styles.name, { color: theme.colors.text }]}>{item.displayName || item.nickname}</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>UID {item.uid}{item.equippedBadge?.name ? ` · ${item.equippedBadge.name}` : ''}</Text></View></Pressable><View style={styles.friendActions}><Pressable disabled={openingMessageFor !== null} onPress={() => void openPrivateMessage(item)}><Text style={{ color: theme.colors.accent, fontSize: 13 }}>{openingMessageFor === item.id ? (shareText ? '发送中' : '打开中') : (shareText ? '发送分享' : '私信')}</Text></Pressable>{shareText ? null : <Pressable onPress={() => setGroupTarget(item)}><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{groups.find((group) => group.id === item.groupId)?.name || '分组'}</Text></Pressable>}</View></View>}
    />
    <Modal transparent animationType="fade" visible={Boolean(groupTarget)} onRequestClose={() => setGroupTarget(null)}><View style={styles.modalBackdrop}><View style={[styles.modal, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Text style={[styles.modalTitle, { color: theme.colors.text }]}>选择好友分组</Text><Pressable disabled={groupBusy} onPress={() => void moveToGroup(null)} style={styles.modalOption}><Text style={{ color: theme.colors.textMuted }}>未分组</Text></Pressable>{groups.map((group) => <Pressable key={group.id} disabled={groupBusy} onPress={() => void moveToGroup(group.id)} style={styles.modalOption}><Text style={{ color: theme.colors.text }}>{group.name}</Text></Pressable>)}<Pressable onPress={() => setGroupTarget(null)} style={styles.modalOption}><Text style={{ color: theme.colors.accent }}>取消</Text></Pressable></View></View></Modal>
  </Screen>
}

const styles = StyleSheet.create({
  topBar: { minHeight: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  title: { fontSize: 17, fontWeight: '800' },
  shareContext: { marginHorizontal: 16, marginBottom: 10, fontSize: 13 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  searchRow: { minHeight: 44, marginHorizontal: 16, marginBottom: 12, paddingHorizontal: 12, borderWidth: 1, borderRadius: 2, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, minHeight: 42, paddingVertical: 8, fontSize: 15 },
  controls: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 9 },
  control: { paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderRadius: 2 },
  groupRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  groupChip: { paddingHorizontal: 10, paddingVertical: 7, borderWidth: 1, borderRadius: 2 },
  list: { paddingBottom: 24 },
  emptyList: { flexGrow: 1 },
  loadMore: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  spinner: { paddingVertical: 30 },
  friendRow: { marginHorizontal: 16, marginBottom: 9, padding: 13, borderWidth: 1, borderRadius: 2, flexDirection: 'row', alignItems: 'center', gap: 8 },
  friendMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  friendActions: { alignItems: 'flex-end', gap: 8 },
  friendText: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700' },
  meta: { marginTop: 4, fontSize: 12 },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 26, backgroundColor: 'rgba(0,0,0,.45)' },
  modal: { padding: 18, borderWidth: 1, borderRadius: 2 },
  modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 8 },
  modalOption: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#999' },
})
