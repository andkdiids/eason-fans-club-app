import { useCallback, useMemo, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { ActiveSyndromeDataSource, ActiveSyndromeOverview, ActiveSyndromeTask } from '@/src/types/activeSyndrome'
import { createTaskPressHandler, getPendingNewLifeClaims } from '@/src/lib/active-ui'
import { useAppTheme } from '@/src/theme'
import { CompactTaskRow, SectionHeading } from '@/src/components/active/ActiveTaskPrimitives'

type ActiveNewLifePanelProps = {
  overview: ActiveSyndromeOverview | null
  dataSource: ActiveSyndromeDataSource
  reload: () => Promise<void>
  setError: (error: unknown | null) => void
  onTaskPress?: (task: ActiveSyndromeTask) => void
}

export function ActiveNewLifePanel({ overview, dataSource, reload, setError, onTaskPress }: ActiveNewLifePanelProps) {
  const { colors } = useAppTheme()
  const [newLifeExpanded, setNewLifeExpanded] = useState(false)
  const [newLifeCompletedExpanded, setNewLifeCompletedExpanded] = useState(false)
  const [claimingTaskCode, setClaimingTaskCode] = useState<string | null>(null)
  const claimingTaskRef = useRef<string | null>(null)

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
  }, [dataSource, reload, setError])

  const completedNewLifeTasks = useMemo(() => overview?.newLife.items.filter((task) => task.completed && task.claimed !== false) || [], [overview])
  const unfinishedNewLifeTasks = useMemo(() => overview?.newLife.items.filter((task) => !task.completed) || [], [overview])
  const pendingClaims = useMemo(() => getPendingNewLifeClaims(overview), [overview])

  const renderTaskRows = (tasks: readonly ActiveSyndromeTask[]) => tasks.map((task) => <CompactTaskRow
    key={task.code}
    task={task}
    onPress={onTaskPress ? createTaskPressHandler(task, onTaskPress) : undefined}
    onClaim={task.completed && task.claimed === false && dataSource.claimNewLifeTask ? () => void claimNewLifeTask(task.code) : undefined}
    claiming={claimingTaskCode !== null}
  />)

  const newLifeComplete = overview ? overview.newLife.items.length > 0 && unfinishedNewLifeTasks.length === 0 && completedNewLifeTasks.every((task) => task.claimed !== false) : false

  return <View style={styles.panel} testID="active-new-life-panel">
    {overview ? <View style={styles.section} testID="active-new-life-section">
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
        : <Text style={[styles.sectionHint, { color: colors.textMuted }]}>{newLifeComplete ? '所有任务已完成' : unfinishedNewLifeTasks.length ? '一次性任务 · 未完成项优先显示' : '任务已完成'}</Text>}
    </View> : <View style={styles.section} testID="active-new-life-section">
      <SectionHeading title="新生活" />
      <Text style={[styles.emptyText, { color: colors.textMuted }]}>新生活任务暂不可用</Text>
    </View>}
    {pendingClaims.length ? <View style={styles.section} testID="active-pending-claims">
      <SectionHeading title="待领取" trailing={String(pendingClaims.length)} />
      <Text style={[styles.sectionHint, { color: colors.textMuted }]}>奖励状态更新后会显示在这里</Text>
      {renderTaskRows(pendingClaims)}
    </View> : null}
  </View>
}

const styles = StyleSheet.create({
  panel: { flex: 1, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28 },
  section: { paddingTop: 10, paddingBottom: 9 },
  sectionHeading: { width: '100%', minHeight: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionHeadingRight: { flexDirection: 'row', alignItems: 'center' },
  sectionTitle: { flexShrink: 0, fontSize: 16, lineHeight: 22, fontWeight: '800' },
  sectionTrailing: { flexShrink: 0, fontSize: 13, lineHeight: 19, fontVariant: ['tabular-nums'] },
  sectionHint: { fontSize: 11, lineHeight: 16, marginTop: 2, marginBottom: 4 },
  emptyText: { fontSize: 12, lineHeight: 18, paddingVertical: 7 },
  completedToggle: { minHeight: 39, marginTop: 2, paddingHorizontal: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth },
  completedLabel: { fontSize: 12, lineHeight: 18 },
  expandLabel: { fontSize: 12, lineHeight: 18, fontWeight: '700' },
  expandButton: { minWidth: 48, minHeight: 38, justifyContent: 'center', alignItems: 'flex-end' },
})
