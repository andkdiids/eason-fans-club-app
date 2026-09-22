import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type DimensionValue,
} from 'react-native'
import { useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ApiError } from '@/src/api/client'
import { growthApi } from '@/src/api/growth'
import { notificationsApi } from '@/src/api/notifications'
import { phase4Api } from '@/src/api/phase4'
import { Avatar } from '@/src/components/Avatar'
import { ErrorView } from '@/src/components/ErrorView'
import { activeTaskStatusLabel, formatActiveTaskProgress, serverProgressPercent } from '@/src/lib/active-syndrome'
import type { ActiveSyndromeDataSource, ActiveSyndromeOverview, ActiveSyndromeTask } from '@/src/types/activeSyndrome'
import type { Friend } from '@/src/types/phase4'
import { useAppTheme } from '@/src/theme'

type ActiveSyndromeOverlayProps = { dataSource?: ActiveSyndromeDataSource; bottomOffset?: number; onTaskPress?: (task: ActiveSyndromeTask) => void }
type ActiveTab = 'friends' | 'contacts' | 'today' | 'new-life'
const tabs: { key: ActiveTab; label: string }[] = [
  { key: 'friends', label: '好友' },
  { key: 'contacts', label: '通讯录' },
  { key: 'today', label: '今天只做一件事' },
  { key: 'new-life', label: '新生活' },
]

const lightOverlayColors = { background: '#F7FAFC', surface: '#FFFFFF', border: '#D9E1E8', accent: '#2F78B7', accentSoft: '#EAF4FD', text: '#1D3347', textMuted: '#6E8496', success: '#2E8A5A', overlay: 'rgba(20, 50, 75, 0.30)' } as const
const darkOverlayColors = { background: '#16232D', surface: '#20323F', border: '#3C586A', accent: '#8BC8EF', accentSoft: '#29465A', text: '#F0F7FB', textMuted: '#B7CBD8', success: '#8FD2A9', overlay: 'rgba(0, 0, 0, 0.56)' } as const
type OverlayColors = typeof lightOverlayColors

function getErrorMessage(error: unknown, fallback: string) { return error instanceof ApiError ? error.message : error instanceof Error ? error.message : fallback }

function TaskRow({ colors, task, onPress, action }: { colors: OverlayColors; task: ActiveSyndromeTask; onPress?: (task: ActiveSyndromeTask) => void; action?: { label: string; onPress: () => void; disabled?: boolean } }) {
  const status = activeTaskStatusLabel(task)
  const mark = task.completed ? '✓' : (task.progress || 0) > 0 ? '◐' : '○'
  const content = <>
    <Text style={[styles.taskMark, { color: task.completed ? colors.success : colors.accent }]}>{mark}</Text>
    <View style={styles.taskCopy}><Text style={[styles.taskTitle, { color: colors.text }]} numberOfLines={2}>{task.title}</Text><Text style={[styles.taskStatus, { color: task.completed ? colors.success : colors.textMuted }]}>{status}</Text></View>
    <Text style={[styles.taskProgress, { color: colors.textMuted }]}>{formatActiveTaskProgress(task)}</Text>
    {action ? <Pressable accessibilityRole="button" accessibilityLabel={action.label} disabled={action.disabled} onPress={action.onPress} style={[styles.taskAction, { borderColor: colors.border, backgroundColor: colors.accentSoft, opacity: action.disabled ? 0.55 : 1 }]}><Text style={[styles.taskActionText, { color: colors.accent }]}>{action.disabled ? '处理中' : action.label}</Text></Pressable> : null}
  </>
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={task.title + '，' + status} onPress={() => onPress(task)} style={[styles.taskRow, { borderBottomColor: colors.border }]}>{content}</Pressable> : <View accessibilityLabel={task.title + '，' + status} style={[styles.taskRow, { borderBottomColor: colors.border }]}>{content}</View>
}

function SectionTitle({ colors, children }: { colors: OverlayColors; children: string }) { return <Text style={[styles.sectionTitle, { color: colors.text }]}>{children}</Text> }
function EmptySection({ colors, message }: { colors: OverlayColors; message: string }) { return <Text style={[styles.emptyText, { color: colors.textMuted }]}>{message}</Text> }

function FriendRow({ friend, onPress, colors }: { friend: Friend; onPress: () => void; colors: OverlayColors }) {
  const badge = friend.equippedBadge?.name || friend.equippedBadges?.[0]?.name
  return <Pressable accessibilityRole="button" accessibilityLabel={`查看${friend.displayName || friend.nickname}资料`} onPress={onPress} style={[styles.friendRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <Avatar label={friend.nickname} uri={friend.avatarUrl || friend.profile?.avatarUrl} size={42} />
    <View style={styles.friendCopy}><Text style={[styles.friendName, { color: colors.text }]} numberOfLines={1}>{friend.displayName || friend.nickname}</Text><Text style={[styles.friendMeta, { color: colors.textMuted }]} numberOfLines={1}>UID {friend.uid}{badge ? ` · ${badge}` : ''}</Text></View>
    <Text style={[styles.friendArrow, { color: colors.accent }]}>›</Text>
  </Pressable>
}

export function ActiveSyndromeOverlay({ dataSource = growthApi, bottomOffset = 76, onTaskPress }: ActiveSyndromeOverlayProps) {
  const theme = useAppTheme()
  const colors = (theme.isDark ? darkOverlayColors : lightOverlayColors) as OverlayColors
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<ActiveTab>('friends')
  const [overview, setOverview] = useState<ActiveSyndromeOverview | null>(null)
  const [friends, setFriends] = useState<Friend[]>([])
  const [groups, setGroups] = useState<{ id: string; name: string; count?: number }[]>([])
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null)
  const [contactQuery, setContactQuery] = useState('')
  const [unreadCount, setUnreadCount] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [socialLoading, setSocialLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [friendsError, setFriendsError] = useState<string | null>(null)
  const [notificationsError, setNotificationsError] = useState<string | null>(null)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [claimingTaskCode, setClaimingTaskCode] = useState<string | null>(null)
  const claimingTaskRef = useRef<string | null>(null)
  const requestSerial = useRef(0)

  const reloadGrowth = useCallback(async () => {
    const serial = ++requestSerial.current
    setLoading(true); setError(null)
    try { const next = await dataSource.getOverview(); if (serial === requestSerial.current) setOverview(next) }
    catch (nextError) { if (serial === requestSerial.current) setError(getErrorMessage(nextError, '活跃症数据暂时无法加载')) }
    finally { if (serial === requestSerial.current) setLoading(false) }
  }, [dataSource])

  const reloadSocial = useCallback(async () => {
    setSocialLoading(true); setFriendsError(null); setNotificationsError(null)
    const [friendsResult, groupsResult, unreadResult] = await Promise.allSettled([phase4Api.friends(), phase4Api.friendGroups(), notificationsApi.unreadCount()])
    if (friendsResult.status === 'fulfilled') { setFriends(friendsResult.value.friends); setGroups(friendsResult.value.groups) } else setFriendsError(getErrorMessage(friendsResult.reason, '好友数据暂时无法加载'))
    if (groupsResult.status === 'fulfilled') setGroups(groupsResult.value.groups)
    if (unreadResult.status === 'fulfilled') setUnreadCount(Math.max(0, Number(unreadResult.value.count) || 0)); else setNotificationsError(getErrorMessage(unreadResult.reason, '通知未读数暂时无法读取'))
    setSocialLoading(false)
  }, [])

  const reload = useCallback(async () => { await Promise.all([reloadGrowth(), reloadSocial()]) }, [reloadGrowth, reloadSocial])
  useEffect(() => { if (open) void reload() }, [open, reload])
  const close = useCallback(() => { setOpen(false); setActiveTab('friends') }, [])

  const claimNewLifeTask = useCallback(async (taskCode: string) => {
    if (!dataSource.claimNewLifeTask || claimingTaskRef.current) return
    claimingTaskRef.current = taskCode; setClaimingTaskCode(taskCode); setError(null)
    try { await dataSource.claimNewLifeTask(taskCode); await reload() }
    catch (nextError) { setError(getErrorMessage(nextError, '新生活奖励暂时无法领取')) }
    finally { claimingTaskRef.current = null; setClaimingTaskCode(null) }
  }, [dataSource, reload])

  const filteredContacts = useMemo(() => {
    const query = contactQuery.trim().toLocaleLowerCase()
    return friends.filter((friend) => {
      if (selectedGroup && (friend.groupId || '__ungrouped__') !== selectedGroup) return false
      if (!query) return true
      return `${friend.displayName || ''} ${friend.nickname} ${friend.uid}`.toLocaleLowerCase().includes(query)
    })
  }, [contactQuery, friends, selectedGroup])
  const todayPercent = overview ? serverProgressPercent(overview.today.completed, overview.today.total) : 0

  const renderToday = () => overview ? <>
    <View style={[styles.todayCard, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={styles.todayHeader}><View><Text style={[styles.todayLabel, { color: colors.textMuted }]}>今天只做一件事</Text><Text style={[styles.todayCount, { color: colors.text }]}>{overview.today.completed + ' / ' + overview.today.total}</Text></View><Text style={[styles.points, { color: colors.accent }]}>医保余额 {overview.points}</Text></View><View style={[styles.progressTrack, { backgroundColor: colors.accentSoft }]}><View style={[styles.progressFill, { backgroundColor: colors.accent, width: (String(todayPercent) + '%') as DimensionValue }]} /></View><Text style={[styles.dateText, { color: colors.textMuted }]}>{overview.today.dateKey + ' · ' + overview.timezone}</Text></View>
    <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}><SectionTitle colors={colors}>今日任务</SectionTitle>{overview.today.items.length ? overview.today.items.map((task) => <TaskRow key={task.code} colors={colors} task={task} onPress={onTaskPress} />) : <EmptySection colors={colors} message="今日暂无任务" />}</View>
    <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}><SectionTitle colors={colors}>本周进度</SectionTitle>
      <Text style={[styles.weekCount, { color: colors.text }]}>完成 {overview.week.completedDays + '/' + overview.week.totalDays} 天</Text><View style={styles.milestones}>{overview.week.milestones.map((milestone) => <View key={milestone.days} style={[styles.milestone, { borderColor: milestone.claimed ? colors.success : colors.border, backgroundColor: milestone.claimed ? colors.accentSoft : colors.background }]}><Text style={[styles.milestoneMark, { color: milestone.claimed ? colors.success : colors.textMuted }]}>{milestone.claimed ? '✓' : '○'}</Text><Text style={[styles.milestoneText, { color: colors.text }]}>{`${milestone.days} 天 +${milestone.reward}`}</Text><Text style={[styles.milestoneStatus, { color: milestone.claimed ? colors.success : colors.textMuted }]}>{milestone.claimed ? '已领取' : milestone.claimable ? '已达成' : '未达成'}</Text></View>)}</View></View>
    <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}><SectionTitle colors={colors}>支线</SectionTitle>{overview.passive.items.length ? overview.passive.items.map((task) => <TaskRow key={task.code} colors={colors} task={task} onPress={onTaskPress} />) : <EmptySection colors={colors} message="暂无支线进度" />}</View>
    <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Pressable accessibilityRole="button" onPress={() => setRulesOpen((value) => !value)} style={styles.rulesHeader}><SectionTitle colors={colors}>奖励规则</SectionTitle><Text style={[styles.rulesToggle, { color: colors.accent }]}>{rulesOpen ? '收起' : '展开'}</Text></Pressable>
      {rulesOpen ? overview.rewardRules.length ? overview.rewardRules.map((group) => <View key={group.key} style={styles.ruleGroup}>
        <Text style={[styles.ruleGroupTitle, { color: colors.text }]}>{group.title}</Text>
        {group.description ? <Text style={[styles.ruleDescription, { color: colors.textMuted }]}>{group.description}</Text> : null}
        {group.items.map((rule) => <Text key={rule.code} style={[styles.ruleItem, { color: colors.textMuted }]}>{rule.title + '：' + rule.amountLabel + (rule.detail ? ' · ' + rule.detail : '')}</Text>)}
      </View>) : <EmptySection colors={colors} message="服务端暂未提供规则说明" /> : null}
    </View>
  </> : <ActivityIndicator color={colors.accent} style={styles.initialLoading} />

  const renderNewLife = () => overview ? <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}><SectionTitle colors={colors}>新生活</SectionTitle><Text style={[styles.weekCount, { color: colors.text }]}>{overview.newLife.completedCount + '/' + overview.newLife.total + ' 项已完成'}</Text>{overview.newLife.items.length ? overview.newLife.items.map((task) => <TaskRow key={task.code} colors={colors} task={task} onPress={onTaskPress} action={task.completed && task.claimed === false && dataSource.claimNewLifeTask ? { label: '领取', disabled: claimingTaskCode !== null, onPress: () => void claimNewLifeTask(task.code) } : undefined} />) : <EmptySection colors={colors} message="暂无新生活项目" />}</View> : <ActivityIndicator color={colors.accent} style={styles.initialLoading} />

  const renderFriends = () => <><View style={styles.socialHeader}><View><Text style={[styles.sectionTitle, { color: colors.text }]}>好友</Text><Text style={[styles.socialHint, { color: colors.textMuted }]}>{friends.length ? `${friends.length} 位好友` : '服务端好友列表'}</Text></View><Pressable accessibilityRole="button" onPress={() => router.push('/friend-requests')} style={[styles.secondaryButton, { borderColor: colors.border }]}><Text style={{ color: colors.accent }}>新的朋友</Text></Pressable></View>{friendsError ? <ErrorView message={friendsError} onRetry={() => void reloadSocial()} /> : null}{socialLoading && !friends.length ? <ActivityIndicator color={colors.accent} style={styles.initialLoading} /> : null}{!socialLoading && !friendsError && !friends.length ? <EmptySection colors={colors} message="还没有好友" /> : null}{friends.map((friend) => <FriendRow key={friend.id} friend={friend} colors={colors} onPress={() => { if (friend.uid) router.push(`/user/${friend.uid}`) }} />)}<Text style={[styles.chatNote, { color: colors.textMuted }]}>私信暂未开放 Mobile Bearer，好友资料与关系功能仍可使用。</Text></>

  const renderContacts = () => <><View style={styles.socialHeader}><View><Text style={[styles.sectionTitle, { color: colors.text }]}>通讯录</Text><Text style={[styles.socialHint, { color: colors.textMuted }]}>搜索、分组与用户资料</Text></View><Pressable accessibilityRole="button" onPress={() => router.push('/contacts')}><Text style={{ color: colors.accent, fontWeight: '700' }}>完整通讯录 ›</Text></Pressable></View><TextInput value={contactQuery} onChangeText={setContactQuery} placeholder="搜索好友" placeholderTextColor={colors.textMuted} style={[styles.searchInput, { borderColor: colors.border, color: colors.text, backgroundColor: colors.surface }]} /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.groupRow}><Pressable onPress={() => setSelectedGroup(null)} style={[styles.groupChip, { borderColor: selectedGroup === null ? colors.accent : colors.border }]}><Text style={{ color: selectedGroup === null ? colors.accent : colors.textMuted }}>全部</Text></Pressable><Pressable onPress={() => setSelectedGroup('__ungrouped__')} style={[styles.groupChip, { borderColor: selectedGroup === '__ungrouped__' ? colors.accent : colors.border }]}><Text style={{ color: selectedGroup === '__ungrouped__' ? colors.accent : colors.textMuted }}>未分组</Text></Pressable>{groups.map((group) => <Pressable key={group.id} onPress={() => setSelectedGroup(group.id)} style={[styles.groupChip, { borderColor: selectedGroup === group.id ? colors.accent : colors.border }]}><Text style={{ color: selectedGroup === group.id ? colors.accent : colors.textMuted }}>{group.name}</Text></Pressable>)}</ScrollView>{friendsError ? <ErrorView message={friendsError} onRetry={() => void reloadSocial()} /> : null}{filteredContacts.map((friend) => <FriendRow key={friend.id} friend={friend} colors={colors} onPress={() => { if (friend.uid) router.push(`/user/${friend.uid}`) }} />)}{!socialLoading && !friendsError && !filteredContacts.length ? <EmptySection colors={colors} message={contactQuery ? '没有找到好友' : '还没有好友'} /> : null}</>

  return <>
    {!open ? <View pointerEvents="box-none" style={StyleSheet.absoluteFill}><Pressable accessibilityRole="button" accessibilityLabel="打开活跃症" onPress={() => setOpen(true)} style={[styles.floatingButton, { bottom: insets.bottom + bottomOffset, backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.floatingTitle, { color: colors.accent }]}>活跃症</Text>{overview ? <Text style={[styles.floatingProgress, { color: colors.textMuted }]}>{overview.today.completed + '/' + overview.today.total}</Text> : null}</Pressable></View> : null}
    <Modal visible={open} transparent animationType="slide" onRequestClose={close} statusBarTranslucent><View style={styles.modalRoot}><Pressable accessibilityLabel="关闭活跃症" onPress={close} style={[styles.scrim, { backgroundColor: colors.overlay }]} /><View style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 12) }]}><View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}><View><Text style={[styles.sheetTitle, { color: colors.text }]}>活跃症</Text><Text style={[styles.sheetSubtitle, { color: colors.textMuted }]}>{friends.length ? `${friends.length} 位好友` : '社交与每日生活'}</Text></View><View style={styles.headerActions}><Pressable accessibilityRole="button" accessibilityLabel="通知中心" onPress={() => router.push('/(tabs)/notifications')} style={styles.notificationButton}><SymbolView name={{ ios: 'bell', android: 'notifications', web: 'notifications' }} tintColor={colors.accent} size={18} /><Text style={[styles.notificationLabel, { color: colors.accent }]}>通知中心</Text>{unreadCount && unreadCount > 0 ? <Text style={[styles.badge, { backgroundColor: colors.accent }]}>{unreadCount > 99 ? '99+' : unreadCount}</Text> : null}</Pressable><Pressable accessibilityRole="button" accessibilityLabel="关闭活跃症" onPress={close} style={styles.closeButton}><Text style={[styles.closeText, { color: colors.accent }]}>×</Text></Pressable></View></View><View style={[styles.tabBar, { borderBottomColor: colors.border }]}>{tabs.map((tab) => <Pressable key={tab.key} accessibilityRole="tab" accessibilityState={{ selected: activeTab === tab.key }} testID={`active-syndrome-tab-${tab.key}`} onPress={() => setActiveTab(tab.key)} style={[styles.tab, activeTab === tab.key && { borderBottomColor: colors.accent }]}><Text style={[styles.tabText, { color: activeTab === tab.key ? colors.accent : colors.textMuted }]}>{tab.label}</Text></Pressable>)}</View><ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={(loading || socialLoading) && Boolean(overview)} onRefresh={() => void reload()} tintColor={colors.accent} />}>{activeTab === 'friends' ? renderFriends() : activeTab === 'contacts' ? renderContacts() : activeTab === 'today' ? (loading && !overview ? <ActivityIndicator color={colors.accent} style={styles.initialLoading} /> : error ? <ErrorView message={error} onRetry={() => void reloadGrowth()} /> : renderToday()) : activeTab === 'new-life' ? (loading && !overview ? <ActivityIndicator color={colors.accent} style={styles.initialLoading} /> : error ? <ErrorView message={error} onRetry={() => void reloadGrowth()} /> : renderNewLife()) : null}{notificationsError && activeTab !== 'friends' ? <Text style={[styles.sectionNotice, { color: colors.textMuted }]}>{notificationsError}</Text> : null}</ScrollView></View></View></Modal>
  </>
}

const styles = StyleSheet.create({
  floatingButton: { position: 'absolute', right: 12, minWidth: 66, paddingHorizontal: 11, paddingVertical: 9, borderWidth: 1, borderRadius: 8, shadowColor: '#1D3347', shadowOpacity: 0.08, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  floatingTitle: { fontSize: 13, fontWeight: '800', textAlign: 'center' }, floatingProgress: { fontSize: 11, marginTop: 2, textAlign: 'center' },
  modalRoot: { flex: 1, justifyContent: 'flex-end' }, scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }, sheet: { height: '94%', borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: 'hidden' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 15, paddingBottom: 12, borderBottomWidth: 1 }, sheetTitle: { fontSize: 21, fontWeight: '800' }, sheetSubtitle: { fontSize: 12, marginTop: 3 }, headerActions: { flexDirection: 'row', alignItems: 'center', gap: 5 }, notificationButton: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, position: 'relative' }, bell: { fontSize: 19, fontWeight: '700' }, notificationLabel: { fontSize: 11, fontWeight: '700' }, badge: { minWidth: 17, paddingHorizontal: 4, borderRadius: 10, color: '#fff', fontSize: 9, fontWeight: '800', textAlign: 'center' }, closeButton: { minWidth: 38, minHeight: 38, alignItems: 'center', justifyContent: 'center' }, closeText: { fontSize: 29, fontWeight: '300', lineHeight: 32 },
  tabBar: { flexDirection: 'row', borderBottomWidth: 1, paddingHorizontal: 8 }, tab: { flex: 1, minHeight: 47, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent', paddingHorizontal: 2 }, tabText: { fontSize: 12, fontWeight: '800', textAlign: 'center' }, content: { padding: 14, paddingBottom: 24, gap: 10 }, initialLoading: { marginVertical: 28 },
  socialHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 5 }, socialHint: { fontSize: 11, marginTop: 3 }, secondaryButton: { minHeight: 34, justifyContent: 'center', borderWidth: 1, paddingHorizontal: 10 }, friendRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 9 }, friendCopy: { flex: 1, minWidth: 0 }, friendName: { fontSize: 14, fontWeight: '800' }, friendMeta: { fontSize: 11, marginTop: 3 }, friendArrow: { fontSize: 22, fontWeight: '400', paddingLeft: 5 }, chatNote: { fontSize: 11, lineHeight: 17, paddingVertical: 6 }, searchInput: { minHeight: 42, borderWidth: 1, paddingHorizontal: 11, fontSize: 14 }, groupRow: { gap: 7, paddingVertical: 6 }, groupChip: { paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1 },
  todayCard: { padding: 15, borderWidth: 1, borderRadius: 8 }, todayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }, todayLabel: { fontSize: 13, fontWeight: '700' }, todayCount: { fontSize: 28, fontWeight: '900', marginTop: 2 }, points: { fontSize: 12, fontWeight: '800' }, progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 14 }, progressFill: { height: '100%', borderRadius: 4 }, dateText: { fontSize: 11, marginTop: 10 }, sectionCard: { padding: 13, borderWidth: 1, borderRadius: 8 }, sectionTitle: { fontSize: 16, fontWeight: '800' }, taskRow: { minHeight: 55, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth }, taskMark: { width: 20, fontSize: 18, textAlign: 'center' }, taskCopy: { flex: 1, minWidth: 0 }, taskTitle: { fontSize: 14, fontWeight: '700' }, taskStatus: { fontSize: 11, marginTop: 3 }, taskProgress: { fontSize: 12, fontWeight: '700' }, taskAction: { minWidth: 48, minHeight: 30, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, borderWidth: 1, borderRadius: 6 }, taskActionText: { fontSize: 12, fontWeight: '800' }, emptyText: { fontSize: 13, paddingVertical: 12 }, weekCount: { fontSize: 14, fontWeight: '700', marginTop: 7 }, milestones: { gap: 8, marginTop: 12 }, milestone: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderWidth: 1, borderRadius: 6 }, milestoneMark: { fontSize: 16, width: 18, textAlign: 'center' }, milestoneText: { flex: 1, fontSize: 13, fontWeight: '700' }, milestoneStatus: { fontSize: 11 }, rulesHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, rulesToggle: { fontSize: 12, fontWeight: '700' }, ruleGroup: { marginTop: 13, gap: 5 }, ruleGroupTitle: { fontSize: 13, fontWeight: '800' }, ruleDescription: { fontSize: 11, lineHeight: 17 }, ruleItem: { fontSize: 12, lineHeight: 19 }, sectionNotice: { fontSize: 11, lineHeight: 17, paddingTop: 4 },
})
