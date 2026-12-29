import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useAppTheme } from '@/src/theme'
import {
  activeTaskStatusLabel,
  formatActiveTaskProgress,
  serverProgressPercent,
} from '@/src/lib/active-syndrome'
import {
  getDailyDuelTask,
  resolveTaskNavigation,
  getNextWeeklyMilestone,
  splitTodayTasks,
} from '@/src/lib/active-ui'
import type { ActiveSyndromeOverview, ActiveSyndromeTask } from '@/src/types/activeSyndrome'
import { CompactTaskRow, SectionHeading, TaskGrid, sharedActiveStyles } from '@/src/components/active/ActiveTaskPrimitives'

type ActiveTodayPanelProps = {
  overview: ActiveSyndromeOverview | null
  loading: boolean
  error: unknown | null
  loadErrorCopy: string
  onReload: () => void
  onTaskPress?: (task: ActiveSyndromeTask) => void
}

export function ActiveTodayPanel({ overview, loading, error, loadErrorCopy, onReload, onTaskPress }: ActiveTodayPanelProps) {
  const { colors } = useAppTheme()
  const [completedExpanded, setCompletedExpanded] = useState(false)
  const todayTasks = overview ? splitTodayTasks(overview.today.items) : null
  const weeklyMilestone = getNextWeeklyMilestone(overview)

  const renderToday = () => {
    if (!overview || !todayTasks) return <View style={styles.section} testID="active-today-section">
      <SectionHeading title="今天只做一件事" />
      {loading || !error
        ? <ActivityIndicator size="small" color={colors.accent} style={styles.loading} />
        : <>
          <View style={styles.loadErrorRow} testID="active-load-error">
            <Text style={[styles.loadErrorText, { color: colors.textMuted }]}>{loadErrorCopy}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="重试活跃症数据" testID="active-load-retry" onPress={onReload} style={styles.loadRetryButton}>
              <Text style={[styles.loadRetryLabel, { color: colors.accent }]}>重试</Text>
            </Pressable>
          </View>
        </>}
    </View>
    const { unfinished, completed } = todayTasks
    return <View style={styles.section} testID="active-today-section">
      <SectionHeading testID="active-today-heading" title="今天只做一件事" trailing={`${overview.today.completed} / ${overview.today.total}`} />
      <Text style={[styles.sectionHint, { color: colors.textMuted }]}>{overview.today.complete ? '今天完成了' : overview.today.total === 0 ? '今天暂无任务' : `还差 ${Math.max(0, overview.today.total - overview.today.completed)} 项`}</Text>
      {overview.today.items.length === 0
        ? <Text style={[styles.emptyText, { color: colors.textMuted }]}>{overview.today.total === 0 ? '今天暂无任务' : '今日任务明细暂不可用'}</Text>
        : <>
          <TaskGrid tasks={unfinished} onTaskPress={onTaskPress} />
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
      </View> : <Pressable accessibilityRole="button" accessibilityLabel={`${task.title}，${activeTaskStatusLabel(task)}，打开 1v1`} testID="active-duel-entry" onPress={() => onTaskPress?.(task)} style={styles.duelRecord}>
        <View style={styles.duelCopy}>
          <Text style={[styles.duelTitle, { color: colors.text }]}>{task.title}</Text>
          <Text style={[styles.sectionHint, { color: colors.textMuted }]}>{activeTaskStatusLabel(task)}</Text>
        </View>
        <Text style={[styles.duelProgress, { color: colors.text }]}>{formatActiveTaskProgress(task)}　›</Text>
      </Pressable> : <Text style={[styles.emptyText, { color: colors.textMuted }]}>暂无 1v1 个人记录</Text>}
    </View>
  }

  const passiveItems = overview?.passive.items.filter((task) => task.code !== 'LISTEN_DUEL_BRANCH') ?? []

  return <ScrollView style={styles.viewport} contentContainerStyle={styles.panel} nestedScrollEnabled directionalLockEnabled showsVerticalScrollIndicator={false} testID="active-today-panel">
    {renderToday()}
    {renderWeekly()}
    {renderDuel()}
    {passiveItems.length ? <View style={styles.section} testID="active-passive-section">
      <SectionHeading title="之外" />
      {passiveItems.map((task) => <CompactTaskRow key={task.code} task={task} />)}
    </View> : null}
  </ScrollView>
}

const styles = StyleSheet.create({
  viewport: { flex: 1, minHeight: 0 },
  panel: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28 },
  ...sharedActiveStyles,
})
