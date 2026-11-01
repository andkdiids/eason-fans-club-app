import { useCallback, useMemo, useRef, useState } from 'react'
import {
  Alert,
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useFocusEffect, useNavigation, useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { SymbolView } from 'expo-symbols'
import { apiClient } from '@/src/api/client'
import { growthApi } from '@/src/api/growth'
import { notificationsApi } from '@/src/api/notifications'
import { Screen } from '@/src/components/Screen'
import { ActiveTaskPressTarget } from '@/src/components/ActiveTaskPressTarget'
import { useAuth } from '@/src/auth/AuthProvider'
import {
  activeTaskStatusLabel,
  formatActiveTaskProgress,
  serverProgressPercent,
} from '@/src/lib/active-syndrome'
import {
  getActiveQuickAccessItems,
  getActiveLoadErrorCopy,
  getDailyDuelTask,
  createTaskPressHandler,
  dispatchTaskNavigation,
  resolveTaskNavigation,
  getNextWeeklyMilestone,
  getPendingNewLifeClaims,
  isNewLifeComplete,
  splitTodayTasks,
  type ActiveQuickAccessKey,
} from '@/src/lib/active-ui'
import type { ActiveSyndromeDataSource, ActiveSyndromeOverview, ActiveSyndromeTask } from '@/src/types/activeSyndrome'
import { useAppTheme } from '@/src/theme'

type ActiveSyndromeScreenProps = {
  dataSource?: ActiveSyndromeDataSource
  onTaskPress?: (task: ActiveSyndromeTask) => void
}

function SectionHeading({ title, trailing, testID }: { title: string; trailing?: string; testID?: string }) {
  const { colors } = useAppTheme()
  return <View style={styles.sectionHeading}>
    <Text testID={testID} style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
    {trailing ? <Text style={[styles.sectionTrailing, { color: colors.textMuted }]}>{trailing}</Text> : null}
  </View>
}

function TaskCell({ task, completed = false, onPress }: { task: ActiveSyndromeTask; completed?: boolean; onPress?: () => void }) {
  const { colors } = useAppTheme()
  const navigation = resolveTaskNavigation(task)
  const canNavigate = navigation.type !== 'none'
  const content = <>
    <Text style={[styles.taskMark, { color: completed ? colors.success : colors.accent }]}>{completed ? '✓' : '○'}</Text>
    <Text numberOfLines={2} style={[styles.taskTitle, { color: colors.text }, completed && styles.completedTask]}>{task.title}</Text>
    <Text style={[styles.taskProgress, { color: colors.textMuted }]}>{formatActiveTaskProgress(task)}</Text>
    {navigation.type === 'none' ? <Text style={[styles.taskProgress, { color: colors.textMuted }]}>{navigation.fallback}</Text> : null}
  </>
  const cellStyle = [styles.taskCell, { borderBottomColor: colors.border }]
  return onPress
    ? <ActiveTaskPressTarget PressableComponent={Pressable} accessibilityLabel={`${task.title}，${activeTaskStatusLabel(task)}`} onPress={onPress} style={cellStyle} testID={`active-task-${task.code}`}>{content}</ActiveTaskPressTarget>
    : <View accessibilityLabel={`${task.title}，${activeTaskStatusLabel(task)}${canNavigate ? '' : `，${navigation.type === 'none' ? navigation.fallback : ''}`}`} style={cellStyle}>{content}</View>
}

function TaskGrid({ tasks, onTaskPress, completed = false }: {
  tasks: readonly ActiveSyndromeTask[]
  onTaskPress?: (task: ActiveSyndromeTask) => void
  completed?: boolean
}) {
  const rows: (readonly [ActiveSyndromeTask, ActiveSyndromeTask?])[] = []
  for (let index = 0; index < tasks.length; index += 2) rows.push([tasks[index], tasks[index + 1]])
  return <View style={styles.taskGrid}>
    {rows.map(([first, second]) => <View key={first.code} style={styles.taskGridRow}>
      <TaskCell task={first} completed={completed} onPress={onTaskPress ? createTaskPressHandler(first, onTaskPress) : undefined} />
      {second
        ? <TaskCell task={second} completed={completed} onPress={onTaskPress ? createTaskPressHandler(second, onTaskPress) : undefined} />
        : <View style={styles.taskCell} />}
    </View>)}
  </View>
}

function CompactTaskRow({ task, onPress, onClaim, claiming = false }: {
  task: ActiveSyndromeTask
  onPress?: () => void
  onClaim?: () => void
  claiming?: boolean
}) {
  const { colors } = useAppTheme()
  const navigation = resolveTaskNavigation(task)
  const canNavigate = navigation.type !== 'none'
  const row = <>
    <Text style={[styles.taskMark, { color: task.completed ? colors.success : colors.accent }]}>{task.completed ? '✓' : '○'}</Text>
    <View style={styles.compactTaskCopy}>
      <Text style={[styles.compactTaskTitle, { color: colors.text }]}>{task.title}</Text>
      <Text style={[styles.compactTaskMeta, { color: colors.textMuted }]}>{activeTaskStatusLabel(task)}{task.reward !== undefined ? ` · ${task.displayReward || `${task.reward} 积分`}` : ''}</Text>
      {navigation.type === 'none' ? <Text style={[styles.compactTaskMeta, { color: colors.textMuted }]}>{navigation.fallback}</Text> : null}
    </View>
    {task.progress !== undefined && task.cap !== undefined
      ? <Text style={[styles.taskProgress, { color: colors.textMuted }]}>{formatActiveTaskProgress(task)}</Text>
      : null}
    {onClaim ? <Pressable accessibilityRole="button" accessibilityLabel="领取" disabled={claiming} onPress={onClaim} style={[styles.claimButton, { backgroundColor: colors.accentSoft, opacity: claiming ? 0.55 : 1 }]}>
      <Text style={[styles.claimLabel, { color: colors.accent }]}>{claiming ? '处理中' : '领取'}</Text>
    </Pressable> : null}
  </>
  const style = [styles.compactTaskRow, { borderBottomColor: colors.border }]
  return onPress
    ? <ActiveTaskPressTarget PressableComponent={Pressable} accessibilityLabel={`${task.title}，${activeTaskStatusLabel(task)}`} onPress={onPress} style={style} testID={`active-task-${task.code}`}>{row}</ActiveTaskPressTarget>
    : <View accessibilityLabel={`${task.title}，${activeTaskStatusLabel(task)}${canNavigate ? '' : `，${navigation.type === 'none' ? navigation.fallback : ''}`}`} style={style}>{row}</View>
}

export function ActiveSyndromeScreen({ dataSource = growthApi, onTaskPress }: ActiveSyndromeScreenProps) {
  const { colors } = useAppTheme()
  const { status: authStatus } = useAuth()
  const router = useRouter()
  // Resolve the Tabs layout explicitly. The implicit navigation object can be
  // the enclosing stack in nested Expo Router contexts; navigating to `index`
  // on that object can fall through to the app's not-found route on Android.
  const tabsNavigation = useNavigation('/(tabs)') as { jumpTo: (name: string) => void }
  const [overview, setOverview] = useState<ActiveSyndromeOverview | null>(null)
  const [unreadCount, setUnreadCount] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<unknown | null>(null)
  const [completedExpanded, setCompletedExpanded] = useState(false)
  const [newLifeExpanded, setNewLifeExpanded] = useState(false)
  const [newLifeCompletedExpanded, setNewLifeCompletedExpanded] = useState(false)
  const [claimingTaskCode, setClaimingTaskCode] = useState<string | null>(null)
  const claimingTaskRef = useRef<string | null>(null)
  const requestSerial = useRef(0)
  const scrollRef = useRef<ScrollView>(null)
  const todayY = useRef(0)
  const newLifeY = useRef(0)

  const reload = useCallback(async () => {
    const serial = ++requestSerial.current
    setLoading(true)
    setError(null)
    const [growthResult, unreadResult] = await Promise.allSettled([
      dataSource.getOverview(),
      notificationsApi.unreadCount(),
    ])
    if (serial !== requestSerial.current) return
    if (growthResult.status === 'fulfilled') setOverview(growthResult.value)
    else setError(growthResult.reason)
    if (unreadResult.status === 'fulfilled') setUnreadCount(Math.max(0, Number(unreadResult.value.count) || 0))
    setLoading(false)
  }, [dataSource])

  useFocusEffect(useCallback(() => {
    void reload()
  }, [reload]))

  const claimNewLifeTask = useCallback(async (taskCode: string) => {
    if (!dataSource.claimNewLifeTask || claimingTaskRef.current) return
    claimingTaskRef.current = taskCode
    setClaimingTaskCode(taskCode)
    setError(null)
    try {
      await dataSource.claimNewLifeTask(taskCode)
      await reload()
    } catch (caught) {
      setError(caught)
    } finally {
      claimingTaskRef.current = null
      setClaimingTaskCode(null)
    }
  }, [dataSource, reload])

  const todayTasks = useMemo(() => overview ? splitTodayTasks(overview.today.items) : null, [overview])
  const pendingClaims = useMemo(() => getPendingNewLifeClaims(overview), [overview])
  const loadErrorCopy = getActiveLoadErrorCopy(error, authStatus, Boolean(apiClient.getAccessToken()))
  const completedNewLifeTasks = useMemo(() => overview?.newLife.items.filter((task) => task.completed && task.claimed !== false) || [], [overview])
  const unfinishedNewLifeTasks = useMemo(() => overview?.newLife.items.filter((task) => !task.completed) || [], [overview])
  const weeklyMilestone = getNextWeeklyMilestone(overview)
  const quickActions = getActiveQuickAccessItems(overview)

  const goToTask = useCallback((task: ActiveSyndromeTask) => {
    const navigation = resolveTaskNavigation(task)
    if (navigation.type === 'none') {
      if (__DEV__) console.warn('[ActiveSyndrome] No safe destination for task', task.code, task.actionHref)
      Alert.alert('暂时无法打开', navigation.fallback)
      return
    }
    if (onTaskPress) {
      onTaskPress(task)
      return
    }
    const dispatched = dispatchTaskNavigation(task, {
      push: (href) => router.push(href as never),
      // Use the Tabs navigator's tab-selection action directly. A route push
      // for a grouped screen can resolve to +not-found on Android even though
      // the tab itself is registered.
      selectTab: (name) => tabsNavigation.jumpTo(name),
      openExternal: (url) => {
        void WebBrowser.openBrowserAsync(url).catch((error) => {
          if (__DEV__) console.warn('[ActiveSyndrome] Unable to open task destination in browser', error)
          Alert.alert('暂时无法打开', '请稍后重试')
        })
      },
    })
    if (!dispatched) {
      if (__DEV__) console.warn('[ActiveSyndrome] Rejected unsafe task destination', task.code, task.actionHref)
      Alert.alert('暂时无法打开', '该任务暂无可直达页面')
    }
  }, [onTaskPress, router, tabsNavigation])

  const handleQuickAccess = useCallback((key: ActiveQuickAccessKey) => {
    if (key === 'chat') {
      router.push('/messages')
      return
    }
    if (key === 'friends') {
      router.push('/contacts')
      return
    }
    if (key === 'today') {
      scrollRef.current?.scrollTo({ y: todayY.current, animated: true })
      return
    }
    setNewLifeExpanded(true)
    scrollRef.current?.scrollTo({ y: newLifeY.current, animated: true })
  }, [router])

  const renderTaskRows = (tasks: readonly ActiveSyndromeTask[]) => tasks.map((task) => <CompactTaskRow
    key={task.code}
    task={task}
    onPress={createTaskPressHandler(task, goToTask)}
    onClaim={task.completed && task.claimed === false && dataSource.claimNewLifeTask ? () => void claimNewLifeTask(task.code) : undefined}
    claiming={claimingTaskCode !== null}
  />)

  const renderToday = () => {
    if (!overview || !todayTasks) return <View onLayout={(event) => { todayY.current = event.nativeEvent.layout.y }} style={styles.section} testID="active-today-section">
      <SectionHeading title="今天只做一件事" />
      {loading || !error
        ? <ActivityIndicator size="small" color={colors.accent} style={styles.loading} />
        : <>
          <View style={styles.loadErrorRow} testID="active-load-error">
            <Text style={[styles.loadErrorText, { color: colors.textMuted }]}>{loadErrorCopy}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="重试活跃症数据" testID="active-load-retry" onPress={() => void reload()} style={styles.loadRetryButton}>
              <Text style={[styles.loadRetryLabel, { color: colors.accent }]}>重试</Text>
            </Pressable>
          </View>
        </>}
    </View>
    const { unfinished, completed } = todayTasks
    return <View onLayout={(event) => { todayY.current = event.nativeEvent.layout.y }} style={styles.section} testID="active-today-section">
      <SectionHeading testID="active-today-heading" title="今天只做一件事" trailing={`${overview.today.completed} / ${overview.today.total}`} />
      <Text style={[styles.sectionHint, { color: colors.textMuted }]}>{overview.today.complete ? '今天完成了' : overview.today.total === 0 ? '今天暂无任务' : `还差 ${Math.max(0, overview.today.total - overview.today.completed)} 项`}</Text>
      {overview.today.items.length === 0
        ? <Text style={[styles.emptyText, { color: colors.textMuted }]}>{overview.today.total === 0 ? '今天暂无任务' : '今日任务明细暂不可用'}</Text>
        : <>
          <TaskGrid tasks={unfinished} onTaskPress={goToTask} />
          {completed.length ? <>
            <Pressable accessibilityRole="button" accessibilityLabel={`已完成 ${completed.length} 项`} accessibilityState={{ expanded: completedExpanded }} testID="active-completed-toggle" onPress={() => setCompletedExpanded((value) => !value)} style={[styles.completedToggle, { borderTopColor: colors.border }]}>
              <Text style={[styles.completedLabel, { color: colors.textMuted }]}>已完成 {completed.length} 项</Text>
              <Text style={[styles.expandLabel, { color: colors.accent }]}>{completedExpanded ? '收起' : '展开'}</Text>
            </Pressable>
            {completedExpanded ? <TaskGrid tasks={completed} completed /> : null}
          </> : null}
        </>}
    </View>
  }

  const renderWeekly = () => {
    if (!overview) return <View style={styles.section}><SectionHeading title="本周" /><Text style={[styles.emptyText, { color: colors.textMuted }]}>周进度暂不可用</Text></View>
    const percent = serverProgressPercent(overview.week.completedDays, overview.week.totalDays)
    return <View style={styles.section} testID="active-week-section">
      <SectionHeading title="本周" trailing={`${overview.week.completedDays} / ${overview.week.totalDays} 天`} />
      <View accessibilityRole="progressbar" accessibilityLabel={`本周完成 ${overview.week.completedDays} 天，共 ${overview.week.totalDays} 天`} style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
        <View style={[styles.progressFill, { width: `${percent}%`, backgroundColor: colors.accent }]} />
      </View>
      <Text style={[styles.sectionHint, { color: colors.textMuted }]}>{weeklyMilestone ? `下一档 · 再完成 ${Math.max(0, weeklyMilestone.days - overview.week.completedDays)} 天 · +${weeklyMilestone.reward}` : '本周里程碑已全部达成'}</Text>
    </View>
  }

  const renderDuel = () => {
    if (!overview) return <View style={styles.section}><SectionHeading title="1v1" /><Text style={[styles.emptyText, { color: colors.textMuted }]}>个人记录暂不可用</Text></View>
    const task = getDailyDuelTask(overview)
    const navigation = resolveTaskNavigation(task)
    return <View style={styles.section} testID="active-duel-section">
      <SectionHeading title="1v1" trailing="我的记录" />
      {task ? navigation.type === 'none' ? <View accessibilityLabel={`${task.title}，${navigation.fallback}`} style={styles.duelRecord}>
        <View style={styles.duelCopy}>
          <Text style={[styles.duelTitle, { color: colors.text }]}>{task.title}</Text>
          <Text style={[styles.sectionHint, { color: colors.textMuted }]}>{activeTaskStatusLabel(task)}</Text>
        </View>
        <Text style={[styles.duelProgress, { color: colors.text }]}>{formatActiveTaskProgress(task)}</Text>
      </View> : <Pressable accessibilityRole="button" accessibilityLabel={`${task.title}，${activeTaskStatusLabel(task)}，打开 1v1`} testID="active-duel-entry" onPress={() => goToTask(task)} style={styles.duelRecord}>
        <View style={styles.duelCopy}>
          <Text style={[styles.duelTitle, { color: colors.text }]}>{task.title}</Text>
          <Text style={[styles.sectionHint, { color: colors.textMuted }]}>{activeTaskStatusLabel(task)}</Text>
        </View>
        <Text style={[styles.duelProgress, { color: colors.text }]}>{formatActiveTaskProgress(task)}　›</Text>
      </Pressable> : <Text style={[styles.emptyText, { color: colors.textMuted }]}>暂无 1v1 个人记录</Text>}
    </View>
  }

  const renderNewLife = () => {
    if (!overview || isNewLifeComplete(overview)) return null
    return <View onLayout={(event) => { newLifeY.current = event.nativeEvent.layout.y }} style={styles.section} testID="active-new-life-section">
      <View style={styles.sectionHeading}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>新生活</Text>
        <View style={styles.sectionHeadingRight}>
          <Text style={[styles.sectionTrailing, { color: colors.textMuted }]}>{overview.newLife.completedCount} / {overview.newLife.total}</Text>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: newLifeExpanded }} accessibilityLabel={newLifeExpanded ? '收起新生活任务' : '展开新生活任务'} onPress={() => setNewLifeExpanded((value) => !value)} style={styles.expandButton}>
            <Text style={[styles.expandLabel, { color: colors.accent }]}>{newLifeExpanded ? '收起' : '查看'}</Text>
          </Pressable>
        </View>
      </View>
      {newLifeExpanded
        ? <>
          {unfinishedNewLifeTasks.length ? renderTaskRows(unfinishedNewLifeTasks) : <Text style={[styles.emptyText, { color: colors.textMuted }]}>任务已完成</Text>}
          {completedNewLifeTasks.length ? <>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: newLifeCompletedExpanded }} onPress={() => setNewLifeCompletedExpanded((value) => !value)} style={[styles.completedToggle, { borderTopColor: colors.border }]}>
              <Text style={[styles.completedLabel, { color: colors.textMuted }]}>已完成 {completedNewLifeTasks.length} 项</Text>
              <Text style={[styles.expandLabel, { color: colors.accent }]}>{newLifeCompletedExpanded ? '收起' : '展开'}</Text>
            </Pressable>
            {newLifeCompletedExpanded ? renderTaskRows(completedNewLifeTasks) : null}
          </> : null}
        </>
        : <Text style={[styles.sectionHint, { color: colors.textMuted }]}>{unfinishedNewLifeTasks.length ? '一次性任务 · 未完成项优先显示' : '所有任务已完成'}</Text>}
    </View>
  }

  const renderPendingClaims = () => pendingClaims.length ? <View style={styles.section} testID="active-pending-claims">
    <SectionHeading title="待领取" trailing={String(pendingClaims.length)} />
    <Text style={[styles.sectionHint, { color: colors.textMuted }]}>奖励状态更新后会显示在这里</Text>
    {renderTaskRows(pendingClaims)}
  </View> : null

  const quickAccessIcon = (key: ActiveQuickAccessKey) => {
    switch (key) {
      case 'chat': return { ios: 'bubble.left', android: 'chat_bubble_outline', web: 'chat_bubble_outline' } as const
      case 'friends': return { ios: 'person.2', android: 'people_outline', web: 'people_outline' } as const
      case 'today': return { ios: 'checkmark.circle', android: 'task_alt', web: 'task_alt' } as const
      case 'new-life': return { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' } as const
    }
  }

  return <Screen edges={['top']}>
    <View style={[styles.page, { backgroundColor: colors.background }]} testID="active-syndrome-screen">
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View>
          <Text style={[styles.pageTitle, { color: colors.text }]}>活跃症</Text>
          <Text style={[styles.pageSubtitle, { color: colors.textMuted }]}>每天一点点，慢慢变好</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="通知中心" onPress={() => router.push('/(tabs)/notifications')} style={styles.notificationButton}>
          <SymbolView name={{ ios: 'bell', android: 'notifications', web: 'notifications' }} tintColor={colors.accent} size={20} />
          {unreadCount !== null && unreadCount > 0 ? <Text style={[styles.notificationBadge, { backgroundColor: colors.accent }]}>{unreadCount > 99 ? '99+' : unreadCount}</Text> : null}
        </Pressable>
      </View>
      <View style={styles.quickAccess}>
        {quickActions.map((item) => <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.label} testID={`active-quick-${item.key}`} onPress={() => handleQuickAccess(item.key)} style={styles.quickAction}>
          <View style={styles.quickIconSlot}><SymbolView name={quickAccessIcon(item.key)} tintColor={item.key === 'today' ? colors.accent : colors.textMuted} size={20} /></View>
          <Text numberOfLines={2} style={[styles.quickLabel, { color: item.unavailable ? colors.textMuted : colors.text }]}>{item.label}</Text>
        </Pressable>)}
      </View>
      {error && overview ? <View style={styles.inlineError}><Text style={[styles.inlineErrorText, { color: colors.danger }]}>刷新失败，当前显示上次加载的数据</Text><Pressable onPress={() => void reload()}><Text style={{ color: colors.accent }}>重试</Text></Pressable></View> : null}
      <ScrollView
        ref={scrollRef}
        style={styles.body}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={loading && Boolean(overview)} onRefresh={() => void reload()} tintColor={colors.accent} />}
        showsVerticalScrollIndicator={false}
      >
        {renderToday()}
        {renderWeekly()}
        {renderDuel()}
        {overview?.passive.items.some((task) => task.code !== 'LISTEN_DUEL_BRANCH') ? <View style={styles.section} testID="active-passive-section">
          <SectionHeading title="之外" />
          {overview.passive.items.filter((task) => task.code !== 'LISTEN_DUEL_BRANCH').map((task) => <CompactTaskRow key={task.code} task={task} />)}
        </View> : null}
        {renderNewLife()}
        {renderPendingClaims()}
      </ScrollView>
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  header: { minHeight: 58, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  pageTitle: { fontSize: 20, lineHeight: 25, fontWeight: '800' },
  pageSubtitle: { fontSize: 11, lineHeight: 16, marginTop: 1 },
  notificationButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  notificationBadge: { position: 'absolute', top: 3, right: 1, minWidth: 17, paddingHorizontal: 4, overflow: 'hidden', borderRadius: 10, color: '#fff', fontSize: 9, lineHeight: 16, fontWeight: '800', textAlign: 'center' },
  quickAccess: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 4 },
  quickAction: { flex: 1, minWidth: 0, minHeight: 60, paddingHorizontal: 2, paddingVertical: 3, alignItems: 'center', justifyContent: 'center' },
  quickIconSlot: { width: 26, height: 25, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  quickLabel: { fontSize: 11, lineHeight: 14, minHeight: 28, textAlign: 'center' },
  body: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28 },
  section: { paddingTop: 10, paddingBottom: 9 },
  sectionHeading: { width: '100%', minHeight: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionHeadingRight: { flexDirection: 'row', alignItems: 'center' },
  sectionTitle: { flexShrink: 0, fontSize: 16, lineHeight: 22, fontWeight: '800' },
  sectionTrailing: { flexShrink: 0, fontSize: 13, lineHeight: 19, fontVariant: ['tabular-nums'] },
  sectionHint: { fontSize: 11, lineHeight: 16, marginTop: 2, marginBottom: 4 },
  emptyText: { fontSize: 12, lineHeight: 18, paddingVertical: 7 },
  taskGrid: { marginTop: 1 },
  taskGridRow: { minHeight: 44, flexDirection: 'row', alignItems: 'stretch' },
  taskCell: { flex: 1, minWidth: 0, minHeight: 44, paddingRight: 5, flexDirection: 'row', alignItems: 'center', gap: 5, borderBottomWidth: StyleSheet.hairlineWidth },
  taskMark: { width: 17, fontSize: 15, lineHeight: 20, textAlign: 'center', fontWeight: '700' },
  taskTitle: { flex: 1, minWidth: 0, fontSize: 12, lineHeight: 17 },
  completedTask: { opacity: 0.74 },
  taskProgress: { minWidth: 27, fontSize: 11, lineHeight: 16, textAlign: 'right', fontVariant: ['tabular-nums'] },
  completedToggle: { minHeight: 39, marginTop: 2, paddingHorizontal: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth },
  completedLabel: { fontSize: 12, lineHeight: 18 },
  expandLabel: { fontSize: 12, lineHeight: 18, fontWeight: '700' },
  expandButton: { minWidth: 48, minHeight: 38, justifyContent: 'center', alignItems: 'flex-end' },
  progressTrack: { height: 4, marginTop: 6, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 2 },
  duelRecord: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8 },
  duelCopy: { flex: 1, minWidth: 0 },
  duelTitle: { fontSize: 13, lineHeight: 18, fontWeight: '700' },
  duelProgress: { fontSize: 14, lineHeight: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  compactTaskRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  compactTaskCopy: { flex: 1, minWidth: 0, paddingVertical: 5 },
  compactTaskTitle: { fontSize: 12, lineHeight: 17, fontWeight: '600' },
  compactTaskMeta: { fontSize: 10, lineHeight: 15, marginTop: 1 },
  claimButton: { minWidth: 52, minHeight: 36, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 6 },
  claimLabel: { fontSize: 12, lineHeight: 18, fontWeight: '700' },
  inlineError: { minHeight: 36, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  inlineErrorText: { flex: 1, fontSize: 11, lineHeight: 16 },
  loadErrorRow: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  loadErrorText: { flex: 1, fontSize: 12, lineHeight: 18 },
  loadRetryButton: { minWidth: 48, minHeight: 34, justifyContent: 'center', alignItems: 'flex-end' },
  loadRetryLabel: { fontSize: 12, lineHeight: 18, fontWeight: '700' },
  loading: { marginVertical: 8 },
})
