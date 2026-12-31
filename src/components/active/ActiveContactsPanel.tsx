import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import * as Crypto from 'expo-crypto'
import { apiClient, ApiError, getUserFacingErrorMessage } from '@/src/api/client'
import { completePostShareTask, type PostShareTask } from '@/src/lib/post-share-task'
import { directMessagesApi } from '@/src/api/direct-messages'
import { phase4Api } from '@/src/api/phase4'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { SocialNotificationEntries } from '@/src/components/active/SocialNotificationEntries'
import { ContactSessionCache } from '@/src/lib/contact-session-cache'
import { subscribeFriendRemarkChange } from '@/src/lib/friend-remark-events'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { filterContactFriends, type ContactSortMode } from '@/src/lib/contact-search'
import { buildContactDirectory, contactDisplayName, CONTACT_INDEX_LETTERS, contactIndexAtPosition, isCompleteContactDirectory, type ContactDirectoryRow, type ContactIndexLetter } from '@/src/lib/contact-directory'
import { profileRouteForUid } from '@/src/lib/user-identity'
import type { Friend } from '@/src/types/phase4'
import { useAppTheme } from '@/src/theme'

const directoryCache=new ContactSessionCache<Awaited<ReturnType<typeof phase4Api.friendsDirectory>>>()
const UNGROUPED_FRIEND_GROUP_ID = '__ungrouped__'
type ContactGroup = { id: string; name: string; count?: number }
type ActiveContactsPanelProps = {
  active: boolean
  scrollTopRequest?: number
  shareText?: string | null
  shareTitle?: string
  shareTask?: PostShareTask | null
  /** The standalone route owns the header links; in-pager panel owns its own. */
  hideEntryLinks?: boolean
}

// An account change must synchronously detach the previous directory and its
// private friend remarks, rather than showing old data for one render.
export function ActiveContactsPanel(props: ActiveContactsPanelProps) {
  const { status, user, sessionGeneration } = useAuth()
  if (status !== 'authenticated' || !user) return <View style={styles.root} testID="active-contacts-panel"><ErrorView title="需要登录" message="登录后才能查看通讯录。" /></View>
  return <AuthenticatedContactsPanel key={user.id + ':' + sessionGeneration} ownerKey={`${user.id}:${sessionGeneration}`} {...props} />
}

function AuthenticatedContactsPanel({ active, shareText, shareTitle = '分享内容', shareTask,ownerKey,scrollTopRequest = 0 }: ActiveContactsPanelProps & {ownerKey:string}) {
  const theme = useAppTheme()
  const router = useRouter()
  const [cacheScope]=useState(()=>`${ownerKey}:${apiClient.getSessionGeneration()}`)
  const [initialDirectory]=useState(()=>directoryCache.get(cacheScope,null))
  const [friends, setFriends] = useState<Friend[]>(initialDirectory?.friends??[])
  const [groups, setGroups] = useState<ContactGroup[]>(initialDirectory?.groups??[])
  const [ungroupedCount, setUngroupedCount] = useState(initialDirectory?.ungroupedCount??0)
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null)
  const [sortMode, setSortMode] = useState<ContactSortMode>('az')
  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(!initialDirectory)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [groupTarget, setGroupTarget] = useState<Friend | null>(null)
  const [groupBusy, setGroupBusy] = useState(false)
  const [openingMessageFor, setOpeningMessageFor] = useState<string | null>(null)
  const [listHeight, setListHeight] = useState(0)
  const [headerHeight, setHeaderHeight] = useState(0)
  const requestSerial = useRef(0)
  const mounted = useRef(true)
  const openingMessageRef = useRef(false)
  const shareMessageIds = useRef(new Map<string, string>())
  const hasLoadedRef = useRef(Boolean(initialDirectory))
  const lastLoadedGroup = useRef<string | null>(null)
  const listRef = useRef<FlatList<ContactDirectoryRow<Friend>>>(null)
  const handledScrollTop = useRef(0)
  useEffect(() => { if (active && scrollTopRequest > handledScrollTop.current) { handledScrollTop.current = scrollTopRequest; listRef.current?.scrollToOffset({ offset: 0, animated: true }) } }, [active, scrollTopRequest])
  const accountGeneration = useRef(apiClient.getSessionGeneration())
  const isCurrent = useCallback(() => mounted.current && accountGeneration.current === apiClient.getSessionGeneration(), [])

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; requestSerial.current += 1 }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(searchInput.trim()), 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  const load = useCallback(async (refresh = false, retain = false) => {
    const serial = ++requestSerial.current
    if (!isCurrent()) return
    if (refresh) setRefreshing(true)
    else if (!retain) {
      const cached=directoryCache.get(cacheScope,selectedGroup)
      if(cached){setFriends(cached.friends);setGroups(cached.groups);setUngroupedCount(cached.ungroupedCount);setLoading(false)}
      else{setLoading(true);setRefreshing(false);setFriends([])}
    }
    setErrorMessage(null)
    try {
      // The existing authenticated Web directory endpoint returns the complete
      // scoped snapshot. A paginated subset cannot drive a truthful A–Z index.
      const response = await directoryCache.read(cacheScope, selectedGroup, async () => {
        const result = await phase4Api.friendsDirectory(selectedGroup)
      if (!isCompleteContactDirectory(result)) throw new Error('通讯录未完整加载，请重试')
        return result
      }, refresh)
      if (serial !== requestSerial.current || !isCurrent()) return
      hasLoadedRef.current = true
      lastLoadedGroup.current = selectedGroup
      setFriends(response.friends)
      setGroups(response.groups)
      setUngroupedCount(response.ungroupedCount)
    } catch (error) {
      if (serial === requestSerial.current && isCurrent() && error instanceof ApiError && [401,403,404,410].includes(error.status)) {
        directoryCache.clear(cacheScope);setFriends([]);setGroups([]);setUngroupedCount(0);hasLoadedRef.current=false
      }
      if (serial === requestSerial.current && isCurrent()) setErrorMessage(getUserFacingErrorMessage(error, '通讯录暂时无法加载'))
    } finally {
      if (serial === requestSerial.current && isCurrent()) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [selectedGroup, isCurrent,cacheScope])

  useEffect(() => {
    if (!active) return
    // A previously loaded account keeps its visible list when switching tabs.
    void load(false, hasLoadedRef.current && lastLoadedGroup.current === selectedGroup)
  }, [active, load, selectedGroup])

  // Prepare the account-scoped directory while the pager is on another tab.
  // Entering Contacts shares the same pending request instead of starting over.
  useEffect(() => {
    if (active || selectedGroup !== null || hasLoadedRef.current) return
    const timer = setTimeout(() => { if (isCurrent()) void load(false, false) }, 350)
    return () => clearTimeout(timer)
  }, [active, selectedGroup, isCurrent, load])

  useEffect(() => subscribeFriendRemarkChange(generation => {
    if (generation!==accountGeneration.current || !isCurrent()) return
    directoryCache.clear(cacheScope)
    requestSerial.current += 1 // fence any earlier directory read
    if (active) void load(false,true)
  }), [active,cacheScope,isCurrent,load])

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false })
  }, [searchQuery, selectedGroup, sortMode])

  const openPrivateMessage = useCallback(async (friend: Friend) => {
    if (openingMessageRef.current || !isCurrent()) return
    if (shareTask && apiClient.getSessionGeneration() !== shareTask.generation) { router.back(); return }
    openingMessageRef.current = true
    setOpeningMessageFor(friend.id)
    try {
      // Authoritative mutual-follow/access check is unchanged.
      const conversationId = await directMessagesApi.openForUid(friend.uid)
      if (!isCurrent()) return
      if (shareText) {
        let clientMessageId = shareMessageIds.current.get(conversationId)
        if (!clientMessageId) {
          clientMessageId = Crypto.randomUUID()
          shareMessageIds.current.set(conversationId, clientMessageId)
        }
        if (shareTask && apiClient.getSessionGeneration() !== shareTask.generation) return
        await directMessagesApi.sendText(conversationId, shareText, clientMessageId)
        if (!isCurrent()) return
        await completePostShareTask(shareTask ?? null)
        if (shareTask && apiClient.getSessionGeneration() !== shareTask.generation) return
      }
      if (!isCurrent()) return
      router.push({ pathname: '/messages/[conversationId]', params: {
        conversationId,
        peerName: friend.displayName || friend.nickname,
        peerAvatar: friend.avatarUrl || friend.profile?.avatarUrl || '',
        peerUid: String(friend.uid),
      } })
    } catch (error) {
      if (!isCurrent()) return
      if (error instanceof ApiError && error.status === 403) {
        Alert.alert('暂不能私信', error.code === 'MUTUAL_FOLLOW_REQUIRED' ? '互相关注后才能发起私信。' : '当前无法发起私信。')
      } else if (error instanceof ApiError && error.status === 404) {
        Alert.alert('无法打开私信', '用户不存在或已不可用。')
      } else {
        Alert.alert('私信暂不可用', getUserFacingErrorMessage(error, '请稍后重试。'))
      }
    } finally {
      openingMessageRef.current = false
      if (isCurrent()) setOpeningMessageFor(null)
    }
  }, [router, shareText, shareTask, isCurrent])

  const moveToGroup = async (groupId: string | null) => {
    if (!groupTarget || groupBusy || !isCurrent()) return
    setGroupBusy(true)
    try {
      await phase4Api.setFriendGroup(groupTarget.id, groupId)
      if (!isCurrent()) return
      setGroupTarget(null)
      directoryCache.clear(cacheScope)
      await load(true)
    } catch (error) {
      if (isCurrent()) setErrorMessage(getUserFacingErrorMessage(error, '好友分组更新失败'))
    } finally { if (isCurrent()) setGroupBusy(false) }
  }

  const visibleFriends = useMemo(() => filterContactFriends(friends, searchQuery), [friends, searchQuery])
  const directory = useMemo(() => buildContactDirectory(visibleFriends, sortMode), [visibleFriends, sortMode])
  const groupNames = useMemo(() => new Map(groups.map(group => [group.id, group.name])), [groups])
  const searchPending = searchInput.trim() !== searchQuery
  const showIndex = sortMode === 'az' && !loading && !searchPending && listHeight >= 188 && headerHeight > 0 && directory.targets.size > 0
  const jumpToLetter = useCallback((letter: ContactIndexLetter) => {
    const offset = directory.targets.get(letter)
    if (offset == null || !isCurrent()) return false
    listRef.current?.scrollToOffset({ offset: offset + headerHeight, animated: false })
    return true
  }, [directory.targets, isCurrent, headerHeight])

  const openProfile = useCallback((item: Friend) => {
    if (!isCurrent()) return
    const route = profileRouteForUid(item.uid)
    if (route) router.push(route)
  }, [router, isCurrent])

  const renderRow = useCallback(({ item }: { item: ContactDirectoryRow<Friend> }) => item.kind === 'section'
    ? <View style={[styles.section, { height: item.height, backgroundColor: theme.colors.accentSoft }]} testID={`contacts-section-${item.letter}`}><Text style={[styles.sectionLabel, { color: theme.colors.textMuted }]}>{item.letter}</Text></View>
    : <ContactRow friend={item.friend} groupName={groupNames.get(item.friend.groupId || '')} opening={openingMessageFor === item.friend.id} disabled={openingMessageFor !== null} share={Boolean(shareText)} onProfile={openProfile} onMessage={openPrivateMessage} onGroup={setGroupTarget} height={item.height} />,
  [theme.colors.accentSoft, theme.colors.textMuted, groupNames, openingMessageFor, shareText, openProfile, openPrivateMessage])

  return <View style={styles.root} testID="active-contacts-panel">
    <View style={styles.listRegion} onLayout={event => setListHeight(event.nativeEvent.layout.height)}>
      <FlatList
        ref={listRef}
        ListHeaderComponent={<View onLayout={event => setHeaderHeight(event.nativeEvent.layout.height)} testID="contacts-scroll-header">
    {shareText ? <Text numberOfLines={1} style={[styles.shareContext, { color: theme.colors.textMuted }]}>{`分享「${shareTitle}」给一位好友`}</Text> : null}
    {!shareText?<SocialNotificationEntries active={active}/>:null}
    <View style={[styles.searchRow, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      <Text style={{ color: theme.colors.textMuted, fontSize: 18 }} accessibilityElementsHidden>⌕</Text>
      <TextInput accessibilityLabel="搜索好友" autoCapitalize="none" autoCorrect={false} onChangeText={setSearchInput} placeholder="搜索好友" placeholderTextColor={theme.colors.textMuted} returnKeyType="search" style={[styles.searchInput, { color: theme.colors.text }]} value={searchInput} />
      {searchPending ? <ActivityIndicator color={theme.colors.accent} size="small" /> : searchInput ? <Pressable accessibilityLabel="清除搜索" hitSlop={6} onPress={() => setSearchInput('')}><Text style={{ color: theme.colors.accent }}>清除</Text></Pressable> : null}
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.groupRow} style={styles.groupScroll}>
      {[{ id: null, name: '全部', count: undefined }, { id: UNGROUPED_FRIEND_GROUP_ID, name: '未分组', count: ungroupedCount }, ...groups].map(group => (
        <Pressable accessibilityRole="button" accessibilityState={{ selected: selectedGroup === group.id }} key={group.id || 'all'} onPress={() => { if (selectedGroup !== group.id) { requestSerial.current += 1; const cached=directoryCache.get(cacheScope,group.id); setFriends(cached?.friends??[]); if(cached){setGroups(cached.groups);setUngroupedCount(cached.ungroupedCount)} setLoading(!cached); setSelectedGroup(group.id) } }} style={[styles.groupChip, selectedGroup === group.id && { backgroundColor: theme.colors.accentSoft }]}>
          <Text numberOfLines={1} style={{ color: selectedGroup === group.id ? theme.colors.accent : theme.colors.textMuted, fontSize: 13, fontWeight: selectedGroup === group.id ? '700' : '400' }}>{group.name}{typeof group.count === 'number' ? ` ${group.count}` : ''}</Text>
        </Pressable>
      ))}
    </ScrollView>
    <View style={[styles.controls, { borderBottomColor: theme.colors.border }]}>
      <Text style={[styles.count, { color: theme.colors.textMuted }]}>{loading ? '通讯录' : `${visibleFriends.length} 位好友`}</Text>
      <View style={styles.sortControls}>
        {([{ key: 'server', label: '最近联系' }, { key: 'az', label: 'A–Z' }] as const).map(mode =>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: sortMode === mode.key }} key={mode.key} onPress={() => setSortMode(mode.key)} style={[styles.control, sortMode === mode.key && { backgroundColor: theme.colors.accentSoft }]}>
            <Text style={{ color: sortMode === mode.key ? theme.colors.accent : theme.colors.textMuted, fontSize: 12, fontWeight: sortMode === mode.key ? '700' : '400' }}>{mode.label}</Text>
          </Pressable>)}
      </View>
    </View>
        </View>}
        data={directory.rows}
        keyExtractor={(item) => item.key}
        contentContainerStyle={visibleFriends.length ? [styles.list, showIndex && styles.indexInset] : styles.emptyList}
        getItemLayout={(_, index) => {
          const row = directory.rows[index]
          return { length: row?.height ?? 0, offset: headerHeight + (row?.offset ?? 0), index }
        }}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.spinner} /> : errorMessage ? <ErrorView message={errorMessage} onRetry={() => void load()} /> : <EmptyView message={searchQuery ? '没有找到好友' : '还没有好友'} />}
        ListFooterComponent={visibleFriends.length && errorMessage ? <ErrorView message={errorMessage} onRetry={() => void load(true)} /> : null}
        onRefresh={() => void load(true)}
        refreshing={refreshing}
        renderItem={renderRow}
      />
      {showIndex ? <ContactIndexRail available={directory.targets} jump={jumpToLetter} height={Math.min(432, listHeight - 12)} /> : null}
    </View>
    <Modal transparent animationType="fade" visible={Boolean(groupTarget)} onRequestClose={() => setGroupTarget(null)}>
      <View style={styles.modalBackdrop}><View style={[styles.modal, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <Text style={[styles.modalTitle, { color: theme.colors.text }]}>选择好友分组</Text>
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.modalOptions}>
          <Pressable disabled={groupBusy} onPress={() => void moveToGroup(null)} style={[styles.modalOption, { borderBottomColor: theme.colors.border }]}><Text style={{ color: theme.colors.textMuted }}>未分组</Text></Pressable>
          {groups.map(group => <Pressable key={group.id} disabled={groupBusy} onPress={() => void moveToGroup(group.id)} style={[styles.modalOption, { borderBottomColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>{group.name}</Text></Pressable>)}
        </ScrollView>
        <Pressable disabled={groupBusy} onPress={() => setGroupTarget(null)} style={styles.modalOption}><Text style={{ color: theme.colors.accent }}>取消</Text></Pressable>
      </View></View>
    </Modal>
  </View>
}

type ContactRowProps = {
  friend: Friend; groupName?: string; opening: boolean; disabled: boolean; share: boolean; height: number
  onProfile: (friend: Friend) => void; onMessage: (friend: Friend) => void; onGroup: (friend: Friend) => void
}
const ContactRow = memo(function ContactRow({ friend, groupName, opening, disabled, share, height, onProfile, onMessage, onGroup }: ContactRowProps) {
  const theme = useAppTheme()
  const name = contactDisplayName(friend)
  return <View style={[styles.friendRow, { height, borderBottomColor: theme.colors.border }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`查看${name}的主页`} style={styles.friendMain} onPress={() => onProfile(friend)}>
      <Avatar uid={friend.uid} label={friend.nickname} uri={friend.avatarUrl || friend.profile?.avatarUrl} size={40} />
      <View style={styles.friendText}>
        <Text numberOfLines={1} style={[styles.name, { color: theme.colors.text }]}>{name}</Text>
        <Text numberOfLines={1} style={[styles.meta, { color: theme.colors.textMuted }]}>UID {friend.uid}{friend.equippedBadge?.name ? ` · ${friend.equippedBadge.name}` : ''}</Text>
      </View>
    </Pressable>
    <View style={styles.friendActions}>
      <Pressable accessibilityRole="button" accessibilityLabel={share ? `发送分享给${name}` : `私信${name}`} disabled={disabled} onPress={() => void onMessage(friend)} style={styles.action}>
        <Text numberOfLines={1} style={{ color: theme.colors.accent, fontSize: 12, opacity: disabled && !opening ? .5 : 1 }}>{opening ? (share ? '发送中' : '打开中') : (share ? '发送分享' : '私信')}</Text>
      </Pressable>
      {!share ? <Pressable accessibilityRole="button" accessibilityLabel={`设置${name}的分组`} onPress={() => onGroup(friend)} style={styles.action}>
        <Text numberOfLines={1} style={{ color: theme.colors.textMuted, fontSize: 12 }}>{groupName || '分组'}</Text>
      </Pressable> : null}
    </View>
  </View>
})

function ContactIndexRail({ available, jump, height }: { available: ReadonlyMap<ContactIndexLetter, number>; jump: (letter: ContactIndexLetter) => boolean; height: number }) {
  const theme = useAppTheme()
  const [current, setCurrent] = useState<ContactIndexLetter | null>(null)
  const last = useRef<ContactIndexLetter | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const clearTimer = useCallback(() => { if (timer.current !== undefined) clearTimeout(timer.current); timer.current = undefined }, [])
  useEffect(() => () => clearTimer(), [clearTimer])
  useEffect(() => { last.current = null; setCurrent(null); clearTimer() }, [available, clearTimer])
  const choose = useCallback((letter: ContactIndexLetter | null) => {
    if (!letter || last.current === letter || !available.has(letter)) return
    if (jump(letter)) { last.current = letter; setCurrent(letter) }
  }, [available, jump])
  const finish = useCallback(() => { clearTimer(); timer.current = setTimeout(() => { last.current = null; setCurrent(null) }, 450) }, [clearTimer])
  // The coordinate reported by the old JS responder can be relative to a child
  // Text and the overlay can lose the touch to FlatList. Native gesture events
  // measure y in the detector's rail view and keep ownership for the entire drag.
  const gesture = useMemo(() => Gesture.Pan().minDistance(0).runOnJS(true)
    // eslint-disable-next-line react-hooks/refs -- Native gesture invokes this callback after render, never during construction.
    .onBegin(event => { clearTimer(); last.current = null; choose(contactIndexAtPosition(event.y, height)) })
    // eslint-disable-next-line react-hooks/refs -- A real native touch owns the rail; the list ref is used only then.
    .onUpdate(event => choose(contactIndexAtPosition(event.y, height)))
    // eslint-disable-next-line react-hooks/refs -- The finalizer runs on actual gesture completion.
    .onFinalize(() => { Keyboard.dismiss(); finish() }), [choose, clearTimer, finish, height])
  return <GestureDetector gesture={gesture}><View collapsable={false}
    style={[styles.rail, { height, top: '50%', transform: [{ translateY: -height / 2 }] }]}
    testID="contacts-letter-index"
  >
    {CONTACT_INDEX_LETTERS.map(letter => <Text
      key={letter} pointerEvents="none" allowFontScaling={false}
      accessibilityRole="button" accessible={available.has(letter)}
      accessibilityLabel={`跳转到 ${letter}`} accessibilityState={{ disabled: !available.has(letter), selected: current === letter }}
      onAccessibilityAction={() => { last.current = null; choose(letter); finish() }} accessibilityActions={[{ name: 'activate' }]}
      style={[styles.railLetter, { height: height / CONTACT_INDEX_LETTERS.length, lineHeight: height / CONTACT_INDEX_LETTERS.length, fontSize: Math.min(12, Math.max(8, height / CONTACT_INDEX_LETTERS.length - 2)), color: current === letter ? theme.colors.accent : available.has(letter) ? theme.colors.textMuted : theme.colors.border, fontWeight: current === letter ? '800' : '500' }]}
    >{letter}</Text>)}
    {current ? <View pointerEvents="none" style={[styles.railBubble, { backgroundColor: theme.colors.accent }]}><Text allowFontScaling={false} style={styles.railBubbleText}>{current}</Text></View> : null}
  </View></GestureDetector>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  entryRow: { paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 14 },
  entryLink: { minHeight: 32, justifyContent: 'center' },
  entryText: { fontSize: 13, fontWeight: '600' },
  shareContext: { marginHorizontal: 16, marginVertical: 6, fontSize: 13 },
  searchRow: { minHeight: 38, marginHorizontal: 14, marginTop: 5, marginBottom: 7, paddingHorizontal: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 5, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, minHeight: 36, paddingVertical: 5, fontSize: 14 },
  groupScroll: { flexGrow: 0, flexShrink: 0 },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, paddingBottom: 5 },
  groupChip: { paddingHorizontal: 10, height: 32, borderRadius: 4, justifyContent: 'center' },
  controls: { minHeight: 35, flexDirection: 'row', paddingHorizontal: 14, paddingBottom: 4, alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  count: { fontSize: 12 },
  sortControls: { flexDirection: 'row', gap: 4 },
  control: { paddingHorizontal: 10, height: 29, justifyContent: 'center', borderRadius: 4 },
  listRegion: { flex: 1, position: 'relative' },
  list: { paddingBottom: 12 },
  indexInset: { paddingRight: 28 },
  emptyList: { flexGrow: 1 },
  spinner: { paddingVertical: 30 },
  retry: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  section: { paddingHorizontal: 16, justifyContent: 'center' },
  sectionLabel: { fontSize: 12, fontWeight: '700' },
  friendRow: { marginLeft: 14, marginRight: 10, paddingLeft: 2, paddingRight: 2, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 6 },
  friendMain: { flex: 1, minWidth: 0, height: '100%', flexDirection: 'row', alignItems: 'center', gap: 10 },
  friendText: { flex: 1, minWidth: 0 },
  name: { fontSize: 14, fontWeight: '700' },
  meta: { marginTop: 3, fontSize: 11 },
  friendActions: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  action: { maxWidth: 65, minHeight: 42, minWidth: 32, paddingHorizontal: 3, justifyContent: 'center' },
  rail: { position: 'absolute', zIndex: 10, right: 0, width: 28, alignItems: 'center', justifyContent: 'center' },
  railLetter: { textAlign: 'center', includeFontPadding: false, width: '100%' },
  railBubble: { position: 'absolute', width: 46, height: 46, borderRadius: 10, right: 33, top: '50%', transform: [{ translateY: -23 }], alignItems: 'center', justifyContent: 'center' },
  railBubbleText: { fontSize: 25, fontWeight: '800', color: '#fff' },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 26, backgroundColor: 'rgba(0,0,0,.45)' },
  modal: { padding: 16, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, maxHeight: '70%' },
  modalTitle: { fontSize: 17, fontWeight: '800', marginBottom: 6 },
  modalOptions: { flexGrow: 0 },
  modalOption: { minHeight: 42, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
})
