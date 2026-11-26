import { Pressable, StyleSheet, Text, View } from 'react-native'
import { ActiveTaskPressTarget } from '@/src/components/ActiveTaskPressTarget'
import {
  activeTaskStatusLabel,
  formatActiveTaskProgress,
} from '@/src/lib/active-syndrome'
import {
  createTaskPressHandler,
  resolveTaskNavigation,
} from '@/src/lib/active-ui'
import type { ActiveSyndromeTask } from '@/src/types/activeSyndrome'
import { useAppTheme } from '@/src/theme'

export function SectionHeading({ title, trailing, testID }: { title: string; trailing?: string; testID?: string }) {
  const { colors } = useAppTheme()
  return <View style={styles.sectionHeading}>
    <Text testID={testID} style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
    {trailing ? <Text style={[styles.sectionTrailing, { color: colors.textMuted }]}>{trailing}</Text> : null}
  </View>
}

export function TaskCell({ task, completed = false, onPress }: { task: ActiveSyndromeTask; completed?: boolean; onPress?: () => void }) {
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

export function TaskGrid({ tasks, onTaskPress, completed = false }: {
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

export function CompactTaskRow({ task, onPress, onClaim, claiming = false }: {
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

const styles = StyleSheet.create({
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
  loadErrorRow: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  loadErrorText: { flex: 1, fontSize: 12, lineHeight: 18 },
  loadRetryButton: { minWidth: 48, minHeight: 34, justifyContent: 'center', alignItems: 'flex-end' },
  loadRetryLabel: { fontSize: 12, lineHeight: 18, fontWeight: '700' },
  loading: { marginVertical: 8 },
})

export const sharedActiveStyles = styles
