import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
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
  const { status } = useAuth()
  const [friends, setFriends] = useState<Friend[]>([])
  const [groups, setGroups] = useState<{ id: string; name: string; count?: number }[]>([])
  const [ungroupedCount, setUngroupedCount] = useState(0)
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null)
  const [sortMode, setSortMode] = useState<ContactSortMode>('server')
  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [groupTarget, setGroupTarget] = useState<Friend | null>(null)
  const [groupBusy, setGroupBusy] = useState(false)
  const requestSerial = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(searchInput.trim()), 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  const load = useCallback(async (refresh = false) => {
    const serial = ++requestSerial.current
    if (refresh) setRefreshing(true)
    else {
      setLoading(true)
      setFriends([])
    }
    setErrorMessage(null)
    try {
      const response = await phase4Api.friends(selectedGroup)
      if (serial !== requestSerial.current) return
      setFriends(response.friends)
      setGroups(response.groups)
      setUngroupedCount(response.ungroupedCount)
    } catch (error) {
      if (serial === requestSerial.current) setErrorMessage(error instanceof ApiError ? error.message : '通讯录暂时无法加载')
    } finally {
      if (serial === requestSerial.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [selectedGroup])
  useEffect(() => { if (status === 'authenticated') void load() }, [load, status])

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
    <View style={styles.topBar}><Pressable onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.title, { color: theme.colors.text }]}>通讯录</Text><Pressable onPress={() => router.push('/friend-requests')}><Text style={{ color: theme.colors.accent }}>新的朋友</Text></Pressable></View>
    <View style={[styles.searchRow, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><TextInput autoCapitalize="none" autoCorrect={false} onChangeText={setSearchInput} placeholder="搜索好友" placeholderTextColor={theme.colors.textMuted} returnKeyType="search" style={[styles.searchInput, { color: theme.colors.text }]} value={searchInput} />{searchPending ? <ActivityIndicator color={theme.colors.accent} size="small" /> : searchInput ? <Pressable onPress={() => setSearchInput('')}><Text style={{ color: theme.colors.accent }}>清除</Text></Pressable> : null}</View>
    <View style={styles.groupRow}><Pressable onPress={() => setSelectedGroup(null)} style={[styles.groupChip, { borderColor: selectedGroup === null ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: selectedGroup === null ? theme.colors.accent : theme.colors.textMuted }}>全部</Text></Pressable><Pressable onPress={() => setSelectedGroup(UNGROUPED_FRIEND_GROUP_ID)} style={[styles.groupChip, { borderColor: selectedGroup === UNGROUPED_FRIEND_GROUP_ID ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: selectedGroup === UNGROUPED_FRIEND_GROUP_ID ? theme.colors.accent : theme.colors.textMuted }}>未分组 {ungroupedCount}</Text></Pressable>{groups.map((group) => <Pressable key={group.id} onPress={() => setSelectedGroup(group.id)} style={[styles.groupChip, { borderColor: selectedGroup === group.id ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: selectedGroup === group.id ? theme.colors.accent : theme.colors.textMuted }}>{group.name} {group.count || 0}</Text></Pressable>)}</View>
    <View style={styles.controls}><Pressable onPress={() => setSortMode('server')} style={[styles.control, { borderColor: sortMode === 'server' ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: sortMode === 'server' ? theme.colors.accent : theme.colors.textMuted }}>最近联系</Text></Pressable><Pressable onPress={() => setSortMode('az')} style={[styles.control, { borderColor: sortMode === 'az' ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: sortMode === 'az' ? theme.colors.accent : theme.colors.textMuted }}>A–Z</Text></Pressable></View>
    <FlatList
      data={visibleFriends}
      keyExtractor={(item) => item.id}
      contentContainerStyle={visibleFriends.length ? styles.list : styles.emptyList}
      ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.spinner} /> : errorMessage ? <ErrorView message={errorMessage} onRetry={() => void load(true)} /> : <EmptyView message={searchQuery ? '没有找到好友' : '还没有好友'} />}
      onRefresh={() => void load(true)}
      refreshing={refreshing}
      renderItem={({ item }) => <View style={[styles.friendRow, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Pressable style={styles.friendMain} onPress={() => { const route = profileRouteForUid(item.uid); if (route) router.push(route) }}><Avatar label={item.nickname} uri={item.avatarUrl || item.profile?.avatarUrl} /><View style={styles.friendText}><Text style={[styles.name, { color: theme.colors.text }]}>{item.displayName || item.nickname}</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>UID {item.uid}{item.equippedBadge?.name ? ` · ${item.equippedBadge.name}` : ''}</Text></View></Pressable><Pressable onPress={() => setGroupTarget(item)}><Text style={{ color: theme.colors.accent, fontSize: 13 }}>{groups.find((group) => group.id === item.groupId)?.name || '分组'}</Text></Pressable></View>}
    />
    <Modal transparent animationType="fade" visible={Boolean(groupTarget)} onRequestClose={() => setGroupTarget(null)}><View style={styles.modalBackdrop}><View style={[styles.modal, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Text style={[styles.modalTitle, { color: theme.colors.text }]}>选择好友分组</Text><Pressable disabled={groupBusy} onPress={() => void moveToGroup(null)} style={styles.modalOption}><Text style={{ color: theme.colors.textMuted }}>未分组</Text></Pressable>{groups.map((group) => <Pressable key={group.id} disabled={groupBusy} onPress={() => void moveToGroup(group.id)} style={styles.modalOption}><Text style={{ color: theme.colors.text }}>{group.name}</Text></Pressable>)}<Pressable onPress={() => setGroupTarget(null)} style={styles.modalOption}><Text style={{ color: theme.colors.accent }}>取消</Text></Pressable></View></View></Modal>
  </Screen>
}

const styles = StyleSheet.create({
  topBar: { minHeight: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  title: { fontSize: 17, fontWeight: '800' },
  searchRow: { minHeight: 44, marginHorizontal: 16, marginBottom: 12, paddingHorizontal: 12, borderWidth: 1, borderRadius: 2, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, minHeight: 42, paddingVertical: 8, fontSize: 15 },
  controls: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 9 },
  control: { paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderRadius: 2 },
  groupRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  groupChip: { paddingHorizontal: 10, paddingVertical: 7, borderWidth: 1, borderRadius: 2 },
  list: { paddingBottom: 24 },
  emptyList: { flexGrow: 1 },
  spinner: { paddingVertical: 30 },
  friendRow: { marginHorizontal: 16, marginBottom: 9, padding: 13, borderWidth: 1, borderRadius: 2, flexDirection: 'row', alignItems: 'center', gap: 8 },
  friendMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  friendText: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700' },
  meta: { marginTop: 4, fontSize: 12 },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 26, backgroundColor: 'rgba(0,0,0,.45)' },
  modal: { padding: 18, borderWidth: 1, borderRadius: 2 },
  modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 8 },
  modalOption: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#999' },
})
