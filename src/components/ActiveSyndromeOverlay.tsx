import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type DimensionValue,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { growthApi } from '@/src/api/growth'
import { ErrorView } from '@/src/components/ErrorView'
import {
  activeTaskStatusLabel,
  formatActiveTaskProgress,
  serverProgressPercent,
} from '@/src/lib/active-syndrome'
import type {
  ActiveSyndromeDataSource,
  ActiveSyndromeOverview,
  ActiveSyndromeTask,
} from '@/src/types/activeSyndrome'
import { useAppTheme } from '@/src/theme'

type ActiveSyndromeOverlayProps = {
  dataSource?: ActiveSyndromeDataSource
  bottomOffset?: number
  onTaskPress?: (task: ActiveSyndromeTask) => void
}

const lightOverlayColors = {
  background: '#F7FBFF',
  surface: '#FFFFFF',
  border: '#D8EAF7',
  accent: '#2F78B7',
  accentSoft: '#EAF5FC',
  text: '#1D3347',
  textMuted: '#6E8496',
  success: '#2E8A5A',
  overlay: 'rgba(20, 50, 75, 0.24)',
} as const

const darkOverlayColors = {
  background: '#16232D',
  surface: '#20323F',
  border: '#3C586A',
  accent: '#8BC8EF',
  accentSoft: '#29465A',
  text: '#F0F7FB',
  textMuted: '#B7CBD8',
  success: '#8FD2A9',
  overlay: 'rgba(0, 0, 0, 0.52)',
} as const

type OverlayColors = typeof lightOverlayColors

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : '活跃症数据暂时无法加载'
}

function TaskRow({
  colors,
  task,
  onPress,
  action,
}: {
  colors: OverlayColors
  task: ActiveSyndromeTask
  onPress?: (task: ActiveSyndromeTask) => void
  action?: {
    label: string
    onPress: () => void
    disabled?: boolean
  }
}) {
  const status = activeTaskStatusLabel(task)
  const mark = task.completed ? '✓' : (task.progress || 0) > 0 ? '◐' : '○'
  const content = (
    <>
      <Text style={[styles.taskMark, { color: task.completed ? colors.success : colors.accent }]}>{mark}</Text>
      <View style={styles.taskCopy}>
        <Text style={[styles.taskTitle, { color: colors.text }]} numberOfLines={2}>{task.title}</Text>
        <Text style={[styles.taskStatus, { color: task.completed ? colors.success : colors.textMuted }]}>{status}</Text>
      </View>
      <Text style={[styles.taskProgress, { color: colors.textMuted }]}>{formatActiveTaskProgress(task)}</Text>
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          disabled={action.disabled}
          onPress={action.onPress}
          style={[styles.taskAction, { borderColor: colors.border, backgroundColor: colors.accentSoft, opacity: action.disabled ? 0.55 : 1 }]}
        >
          <Text style={[styles.taskActionText, { color: colors.accent }]}>{action.disabled ? '处理中' : action.label}</Text>
        </Pressable>
      ) : null}
    </>
  )

  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={task.title + '，' + status}
      onPress={() => onPress(task)}
      style={[styles.taskRow, { borderBottomColor: colors.border }]}
    >
      {content}
    </Pressable>
  ) : (
    <View accessibilityLabel={task.title + '，' + status} style={[styles.taskRow, { borderBottomColor: colors.border }]}>
      {content}
    </View>
  )
}

function SectionTitle({ colors, children }: { colors: OverlayColors; children: string }) {
  return <Text style={[styles.sectionTitle, { color: colors.text }]}>{children}</Text>
}

function EmptySection({ colors, message }: { colors: OverlayColors; message: string }) {
  return <Text style={[styles.emptyText, { color: colors.textMuted }]}>{message}</Text>
}

export function ActiveSyndromeOverlay({
  dataSource = growthApi,
  bottomOffset = 76,
  onTaskPress,
}: ActiveSyndromeOverlayProps) {
  const theme = useAppTheme()
  const colors = (theme.isDark ? darkOverlayColors : lightOverlayColors) as OverlayColors
  const insets = useSafeAreaInsets()
  const [open, setOpen] = useState(false)
  const [overview, setOverview] = useState<ActiveSyndromeOverview | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [claimingTaskCode, setClaimingTaskCode] = useState<string | null>(null)
  const claimingTaskRef = useRef<string | null>(null)
  const requestSerial = useRef(0)

  const reload = useCallback(async () => {
    const serial = requestSerial.current + 1
    requestSerial.current = serial
    setLoading(true)
    setError(null)
    try {
      const next = await dataSource.getOverview()
      if (serial === requestSerial.current) setOverview(next)
    } catch (nextError) {
      if (serial === requestSerial.current) setError(getErrorMessage(nextError))
    } finally {
      if (serial === requestSerial.current) setLoading(false)
    }
  }, [dataSource])

  useEffect(() => {
    if (open) void reload()
  }, [open, reload])

  const close = useCallback(() => setOpen(false), [])
  const claimNewLifeTask = useCallback(async (taskCode: string) => {
    if (!dataSource.claimNewLifeTask || claimingTaskRef.current) return
    claimingTaskRef.current = taskCode
    setClaimingTaskCode(taskCode)
    setError(null)
    try {
      await dataSource.claimNewLifeTask(taskCode)
      // The claim endpoint returns an overview, but the follow-up GET keeps
      // the displayed state on the same read contract as opening the sheet.
      await reload()
    } catch (nextError) {
      setError(getErrorMessage(nextError))
    } finally {
      claimingTaskRef.current = null
      setClaimingTaskCode(null)
    }
  }, [dataSource, reload])
  const todayPercent = overview ? serverProgressPercent(overview.today.completed, overview.today.total) : 0

  return (
    <>
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="打开活跃症"
          onPress={() => setOpen(true)}
          style={[
            styles.floatingButton,
            {
              bottom: insets.bottom + bottomOffset,
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.floatingTitle, { color: colors.accent }]}>活跃症</Text>
          {overview ? <Text style={[styles.floatingProgress, { color: colors.textMuted }]}>{overview.today.completed + '/' + overview.today.total}</Text> : null}
        </Pressable>
      </View>

      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <View style={styles.modalRoot}>
          <Pressable accessibilityLabel="关闭活跃症" onPress={close} style={[styles.scrim, { backgroundColor: colors.overlay }]} />
          <View style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 12) }]}>
            <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
              <View>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>活跃症</Text>
                {overview ? <Text style={[styles.sheetSubtitle, { color: colors.textMuted }]}>今天完成 {overview.today.completed + '/' + overview.today.total}</Text> : null}
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="关闭活跃症" onPress={close} style={styles.closeButton}>
                <Text style={[styles.closeText, { color: colors.accent }]}>×</Text>
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.content}
              refreshControl={<RefreshControl refreshing={loading && Boolean(overview)} onRefresh={() => void reload()} tintColor={colors.accent} />}
            >
              {loading && !overview ? <ActivityIndicator color={colors.accent} style={styles.initialLoading} /> : null}
              {error ? <ErrorView message={error} onRetry={() => void reload()} /> : null}
              {overview ? (
                <>
                  <View style={[styles.todayCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <View style={styles.todayHeader}>
                      <View>
                        <Text style={[styles.todayLabel, { color: colors.textMuted }]}>今天只做一件事</Text>
                        <Text style={[styles.todayCount, { color: colors.text }]}>{overview.today.completed + ' / ' + overview.today.total}</Text>
                      </View>
                      <Text style={[styles.points, { color: colors.accent }]}>医保余额 {overview.points}</Text>
                    </View>
                    <View style={[styles.progressTrack, { backgroundColor: colors.accentSoft }]}>
                      <View style={[styles.progressFill, { backgroundColor: colors.accent, width: (String(todayPercent) + '%') as DimensionValue }]} />
                    </View>
                    <Text style={[styles.dateText, { color: colors.textMuted }]}>{overview.today.dateKey + ' · ' + overview.timezone}</Text>
                  </View>

                  <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <SectionTitle colors={colors}>今日任务</SectionTitle>
                    {overview.today.items.length ? overview.today.items.map((task) => <TaskRow key={task.code} colors={colors} task={task} onPress={onTaskPress} />) : <EmptySection colors={colors} message="今日暂无任务" />}
                  </View>

                  <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <SectionTitle colors={colors}>本周进度</SectionTitle>
                    <Text style={[styles.weekCount, { color: colors.text }]}>完成 {overview.week.completedDays + '/' + overview.week.totalDays} 天</Text>
                    <View style={styles.milestones}>
                      {overview.week.milestones.map((milestone) => (
                        <View key={milestone.days} style={[styles.milestone, { borderColor: milestone.claimed ? colors.success : colors.border, backgroundColor: milestone.claimed ? colors.accentSoft : colors.background }]}>
                          <Text style={[styles.milestoneMark, { color: milestone.claimed ? colors.success : colors.textMuted }]}>{milestone.claimed ? '✓' : '○'}</Text>
                          <Text style={[styles.milestoneText, { color: colors.text }]}>{milestone.days + ' 天 +' + milestone.reward}</Text>
                          <Text style={[styles.milestoneStatus, { color: milestone.claimed ? colors.success : colors.textMuted }]}>{milestone.claimed ? '已领取' : milestone.claimable ? '已达成' : '未达成'}</Text>
                        </View>
                      ))}
                    </View>
                  </View>

                  <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <SectionTitle colors={colors}>支线</SectionTitle>
                    {overview.passive.items.length ? overview.passive.items.map((task) => <TaskRow key={task.code} colors={colors} task={task} onPress={onTaskPress} />) : <EmptySection colors={colors} message="暂无支线进度" />}
                  </View>

                  <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <SectionTitle colors={colors}>新生活</SectionTitle>
                    <Text style={[styles.weekCount, { color: colors.text }]}>{overview.newLife.completedCount + '/' + overview.newLife.total + ' 项已完成'}</Text>
                    {overview.newLife.items.length ? overview.newLife.items.map((task) => (
                      <TaskRow
                        key={task.code}
                        colors={colors}
                        task={task}
                        onPress={onTaskPress}
                        action={task.completed && task.claimed === false && dataSource.claimNewLifeTask ? {
                          label: '领取',
                          disabled: claimingTaskCode !== null,
                          onPress: () => void claimNewLifeTask(task.code),
                        } : undefined}
                      />
                    )) : <EmptySection colors={colors} message="暂无新生活项目" />}
                  </View>

                  <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Pressable accessibilityRole="button" onPress={() => setRulesOpen((value) => !value)} style={styles.rulesHeader}>
                      <SectionTitle colors={colors}>奖励规则</SectionTitle>
                      <Text style={[styles.rulesToggle, { color: colors.accent }]}>{rulesOpen ? '收起' : '展开'}</Text>
                    </Pressable>
                    {rulesOpen ? overview.rewardRules.length ? overview.rewardRules.map((group) => (
                      <View key={group.key} style={styles.ruleGroup}>
                        <Text style={[styles.ruleGroupTitle, { color: colors.text }]}>{group.title}</Text>
                        {group.description ? <Text style={[styles.ruleDescription, { color: colors.textMuted }]}>{group.description}</Text> : null}
                        {group.items.map((rule) => <Text key={rule.code} style={[styles.ruleItem, { color: colors.textMuted }]}>{rule.title + '：' + rule.amountLabel + (rule.detail ? ' · ' + rule.detail : '')}</Text>)}
                      </View>
                    )) : <EmptySection colors={colors} message="服务端暂未提供规则说明" /> : null}
                  </View>
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  )
}

const styles = StyleSheet.create({
  floatingButton: {
    position: 'absolute',
    right: 12,
    minWidth: 66,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderWidth: 1,
    borderRadius: 8,
    shadowColor: '#1D3347',
    shadowOpacity: 0.08,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  floatingTitle: { fontSize: 13, fontWeight: '800', textAlign: 'center' },
  floatingProgress: { fontSize: 11, marginTop: 2, textAlign: 'center' },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  sheet: { maxHeight: '86%', borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 13, borderBottomWidth: 1 },
  sheetTitle: { fontSize: 21, fontWeight: '800' },
  sheetSubtitle: { fontSize: 12, marginTop: 3 },
  closeButton: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 30, fontWeight: '300', lineHeight: 32 },
  content: { padding: 16, paddingBottom: 22, gap: 12 },
  initialLoading: { marginVertical: 32 },
  todayCard: { padding: 16, borderWidth: 1, borderRadius: 8 },
  todayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  todayLabel: { fontSize: 13, fontWeight: '700' },
  todayCount: { fontSize: 28, fontWeight: '900', marginTop: 2 },
  points: { fontSize: 12, fontWeight: '800' },
  progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 14 },
  progressFill: { height: '100%', borderRadius: 4 },
  dateText: { fontSize: 11, marginTop: 10 },
  sectionCard: { padding: 14, borderWidth: 1, borderRadius: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  taskRow: { minHeight: 55, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  taskMark: { width: 20, fontSize: 18, textAlign: 'center' },
  taskCopy: { flex: 1 },
  taskTitle: { fontSize: 14, fontWeight: '700' },
  taskStatus: { fontSize: 11, marginTop: 3 },
  taskProgress: { fontSize: 12, fontWeight: '700' },
  taskAction: { minWidth: 48, minHeight: 30, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, borderWidth: 1, borderRadius: 6 },
  taskActionText: { fontSize: 12, fontWeight: '800' },
  emptyText: { fontSize: 13, paddingVertical: 12 },
  weekCount: { fontSize: 14, fontWeight: '700', marginTop: 7 },
  milestones: { gap: 8, marginTop: 12 },
  milestone: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderWidth: 1, borderRadius: 6 },
  milestoneMark: { fontSize: 16, width: 18, textAlign: 'center' },
  milestoneText: { flex: 1, fontSize: 13, fontWeight: '700' },
  milestoneStatus: { fontSize: 11 },
  rulesHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rulesToggle: { fontSize: 12, fontWeight: '700' },
  ruleGroup: { marginTop: 13, gap: 5 },
  ruleGroupTitle: { fontSize: 13, fontWeight: '800' },
  ruleDescription: { fontSize: 11, lineHeight: 17 },
  ruleItem: { fontSize: 12, lineHeight: 19 },
})
