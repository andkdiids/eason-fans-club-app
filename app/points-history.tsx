import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { pointsApi } from '@/src/api/points'
import { useAuth } from '@/src/auth/AuthProvider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { LoadingView } from '@/src/components/LoadingView'
import { Screen } from '@/src/components/Screen'
import {
  beijingTodayKey, DEFAULT_POINTS_HISTORY_SCOPE, isMatchingPointsHistory, POINTS_HISTORY_RANGES,
  POINTS_HISTORY_SOURCES, pointsHistorySourceAmount, samePointsHistoryDateScope, validPointsHistoryDate, type PointsHistoryScope,
} from '@/src/lib/points-history-model'
import type { PointRecord, PointsHistory, PointsHistoryBreakdown, PointsHistoryCategory, PointsHistoryRange } from '@/src/types/phase5'
import { useAppTheme } from '@/src/theme'

const primarySources = POINTS_HISTORY_SOURCES.slice(1, 5)
const otherSources = POINTS_HISTORY_SOURCES.slice(5)
const numberFormat = new Intl.NumberFormat('zh-CN')
function signed(value: number | null | undefined) {
  return value == null ? '—' : `${value > 0 ? '+' : ''}${numberFormat.format(value === 0 ? 0 : value)}`
}

export default function PointsHistoryScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status: authStatus } = useAuth()
  const [history, setHistory] = useState<PointsHistory | null>(null)
  const [currentBalance, setCurrentBalance] = useState<number | null>(null)
  const [summary, setSummary] = useState<PointsHistoryBreakdown | null>(null)
  const [scope, setScope] = useState<PointsHistoryScope>(DEFAULT_POINTS_HISTORY_SCOPE)
  const [dateInput, setDateInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dateError, setDateError] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const list = useRef<FlatList<PointRecord>>(null)
  const requestEpoch = useRef(0)
  const [ownerGeneration] = useState(() => apiClient.getSessionGeneration())
  const isCurrent = useCallback(() => apiClient.getSessionGeneration() === ownerGeneration, [ownerGeneration])
  const historyRef = useRef<PointsHistory | null>(null)
  const scopeRef = useRef<PointsHistoryScope>(DEFAULT_POINTS_HISTORY_SCOPE)

  const load = useCallback(async (nextScope: PointsHistoryScope, page = 1, options: { reuseSnapshot?: boolean; refresh?: boolean; clear?: boolean } = {}) => {
    if (!isCurrent()) return
    const epoch = ++requestEpoch.current
    const previous = historyRef.current
    const previousScope: PointsHistoryScope | null = previous ? { range: previous.filter.range, category: previous.filter.category, date: previous.filter.dateKey ?? undefined } : null
    const canReuse = options.reuseSnapshot && previous?.snapshotAt && previousScope
      && samePointsHistoryDateScope(previousScope, nextScope)
    const snapshot = canReuse ? previous.snapshotAt : null
    const retainedSummary = canReuse ? previous.summary : null
    scopeRef.current = nextScope
    setScope(nextScope)
    if (options.clear) {
      setHistory(null)
      if (!snapshot) historyRef.current = null
    }
    if (!snapshot) setSummary(null)
    if (options.refresh) setRefreshing(true)
    else setRefreshing(false)
    setLoading(true)
    setError(null)
    try {
      const result = await pointsApi.history(nextScope, page, 20, snapshot)
      if (!isCurrent() || epoch !== requestEpoch.current || !isMatchingPointsHistory(result, nextScope, snapshot)) return
      const combined = { ...result, summary: result.summary ?? retainedSummary }
      setHistory(combined)
      setCurrentBalance(combined.currentBalance)
      historyRef.current = combined
      setSummary(combined.summary)
      if (page > 1 && !options.clear) list.current?.scrollToOffset({ offset: 0, animated: false })
    } catch (reason) {
      if (!isCurrent() || epoch !== requestEpoch.current) return
      setError(getUserFacingErrorMessage(reason, '挂号费流水暂时无法加载'))
    } finally {
      if (isCurrent() && epoch === requestEpoch.current) { setLoading(false); setRefreshing(false) }
    }
  }, [isCurrent])

  useEffect(() => {
    if (authStatus === 'authenticated') void load(DEFAULT_POINTS_HISTORY_SCOPE, 1, { clear: true })
    return () => { requestEpoch.current += 1; historyRef.current = null }
  }, [authStatus, load])

  const selectRange = (range: PointsHistoryRange) => {
    if (range === scopeRef.current.range) return
    const date = range === 'date' ? beijingTodayKey() : undefined
    setDateError(false)
    setDateInput(date ?? '')
    void load({ ...scopeRef.current, range, date }, 1, { clear: true })
  }
  const selectCategory = (category: PointsHistoryCategory) => {
    if (category === scopeRef.current.category) return
    setExpanded(false)
    void load({ ...scopeRef.current, category }, 1, { reuseSnapshot: true, clear: true })
  }
  const applyDate = () => {
    const date = dateInput.trim()
    if (!validPointsHistoryDate(date)) { setDateError(true); return }
    setDateError(false)
    void load({ ...scopeRef.current, range: 'date', date }, 1, { clear: true })
  }
  const retry = () => void load(scopeRef.current, 1, { clear: true })
  const result = pointsHistorySourceAmount(summary, scope.category)
  const categoryLabel = POINTS_HISTORY_SOURCES.find(source => source.value === scope.category)?.label ?? '全部来源'
  const renderItem = ({ item }: { item: PointRecord }) => <View style={[styles.item, { borderBottomColor: theme.colors.border }]}>
    <View style={styles.itemCopy}>
      <Text style={[styles.label, { color: theme.colors.text }]}>{item.sourceLabel}</Text>
      {item.description ? <Text style={[styles.description, { color: theme.colors.textMuted }]}>{item.description}</Text> : null}
      <Text style={[styles.date, { color: theme.colors.textMuted }]}>{item.displayDateTime || item.displayTime || item.createdAt || ''}</Text>
    </View>
    <Text style={[styles.amount, { color: item.amount >= 0 ? theme.colors.success : theme.colors.danger }]}>{signed(item.amount)}</Text>
  </View>
  const sourceButton = (option: typeof POINTS_HISTORY_SOURCES[number]) => {
    const amount = pointsHistorySourceAmount(summary, option.value)
    const selected = scope.category === option.value
    return <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`${option.label}，入账 ${signed(amount?.income)}`} onPress={() => selectCategory(option.value)} style={({ pressed }) => [styles.sourceRow, { backgroundColor: selected ? theme.colors.accentSoft : theme.colors.surface, borderColor: selected ? theme.colors.accent : theme.colors.border, opacity: pressed ? 0.7 : 1 }]}>
      <Text numberOfLines={1} style={[styles.sourceLabel, { color: selected ? theme.colors.accent : theme.colors.text }]}>{option.label}</Text>
      <Text style={[styles.sourceAmount, { color: theme.colors.success }]}>{signed(amount?.income)}</Text>
    </Pressable>
  }

  if (authStatus !== 'authenticated') return <LoadingView />
  return <Screen>
    <View style={styles.topBar}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.topAction}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
      <Text style={[styles.title, { color: theme.colors.text }]}>挂号费流水</Text><View style={styles.topAction} />
    </View>
    <FlatList
      ref={list}
      data={history?.records || []}
      keyExtractor={item => item.id}
      renderItem={renderItem}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(scopeRef.current, 1, { refresh: true })} tintColor={theme.colors.accent} />}
      ListHeaderComponent={<View style={styles.header}>
        <View style={styles.balanceRow}><Text style={[styles.balanceLabel, { color: theme.colors.textMuted }]}>当前医保余额</Text><Text style={[styles.balance, { color: theme.colors.text }]}>{currentBalance !== null ? numberFormat.format(currentBalance) : '—'}</Text></View>
        <View style={styles.filters}>{POINTS_HISTORY_RANGES.map(option => <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: scope.range === option.value }} onPress={() => selectRange(option.value)} style={[styles.chip, { borderColor: scope.range === option.value ? theme.colors.accent : theme.colors.border, backgroundColor: scope.range === option.value ? theme.colors.accentSoft : theme.colors.surface }]}><Text numberOfLines={1} style={[styles.chipLabel, { color: scope.range === option.value ? theme.colors.accent : theme.colors.textMuted }]}>{option.label}</Text></Pressable>)}</View>
        {scope.range === 'date' ? <View style={styles.dateFilter}><TextInput accessibilityLabel="所选记录日期" value={dateInput} onChangeText={value => { setDateInput(value); setDateError(false) }} placeholder="YYYY-MM-DD" placeholderTextColor={theme.colors.textMuted} style={[styles.input, { color: theme.colors.text, borderColor: dateError ? theme.colors.danger : theme.colors.border }]} autoCapitalize="none" autoCorrect={false} maxLength={10} onSubmitEditing={applyDate} /><Pressable accessibilityRole="button" onPress={applyDate} style={[styles.filterButton, { backgroundColor: theme.colors.accent }]}><Text style={[styles.filterText, { color: theme.colors.background }]}>查询</Text></Pressable></View> : null}
        {dateError ? <Text accessibilityRole="alert" style={[styles.caption, { color: theme.colors.danger }]}>请输入正确日期，例如 2026-12-30。</Text> : null}
        <View style={styles.summaryHeader}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>{categoryLabel}</Text><Pressable accessibilityRole="button" onPress={() => selectCategory('all')} style={styles.clearButton}><Text style={[styles.caption, { color: theme.colors.accent }]}>全部来源</Text></Pressable></View>
        <View style={[styles.totals, { backgroundColor: theme.colors.surfaceMuted }]}>
          {[{ label: '入账', value: result?.income, color: theme.colors.success }, { label: '支出', value: result ? -result.expense : null, color: result?.expense ? theme.colors.danger : theme.colors.text }, { label: '净额', value: result?.net, color: result && result.net !== 0 ? result.net > 0 ? theme.colors.success : theme.colors.danger : theme.colors.text }].map(entry => <View key={entry.label} style={styles.totalCell}><Text style={[styles.caption, { color: theme.colors.textMuted }]}>{entry.label}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={[styles.totalValue, { color: entry.color }]}>{signed(entry.value)}</Text></View>)}
        </View>
        <View style={styles.sources}>{primarySources.map(sourceButton)}</View>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)} style={styles.more}>
          <Text style={[styles.caption, { color: theme.colors.textMuted }]}>{summary ? '完整记录 · 入账含退款、追回' : loading ? '正在统计完整记录…' : '暂时无法读取汇总'}</Text>
          <Text style={[styles.caption, { color: theme.colors.accent }]}>{expanded ? '收起 ˄' : '更多来源 ˅'}</Text>
        </Pressable>
        {expanded ? <View style={styles.sources}>{otherSources.map(sourceButton)}</View> : null}
        {error ? <ErrorView message={error} onRetry={retry} /> : null}
        <View style={[styles.ledgerHeading, { borderBottomColor: theme.colors.border }]}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>流水明细</Text><Text style={[styles.caption, { color: theme.colors.textMuted }]}>{history ? `共 ${history.total} 条` : ''}</Text></View>
      </View>}
      ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.loading} /> : !error ? <EmptyView message="没有符合条件的流水" /> : null}
      ListFooterComponent={history && history.totalPages > 1 ? <View style={styles.pagination}>
        <Pressable accessibilityRole="button" disabled={history.page <= 1 || loading} onPress={() => void load(scopeRef.current, history.page - 1, { reuseSnapshot: true })} style={[styles.pageButton, { borderColor: theme.colors.border, opacity: history.page > 1 && !loading ? 1 : 0.45 }]}><Text style={{ color: theme.colors.accent }}>上一页</Text></Pressable>
        {loading ? <ActivityIndicator color={theme.colors.accent} /> : <Text style={[styles.caption, { color: theme.colors.textMuted }]}>{history.page} / {history.totalPages}</Text>}
        <Pressable accessibilityRole="button" disabled={history.page >= history.totalPages || loading} onPress={() => void load(scopeRef.current, history.page + 1, { reuseSnapshot: true })} style={[styles.pageButton, { borderColor: theme.colors.border, opacity: history.page < history.totalPages && !loading ? 1 : 0.45 }]}><Text style={{ color: theme.colors.accent }}>下一页</Text></Pressable>
      </View> : null}
    />
  </Screen>
}
const styles = StyleSheet.create({
  topBar: { minHeight: 48, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, topAction: { minWidth: 56, minHeight: 44, justifyContent: 'center' }, back: { fontSize: 14, fontWeight: '600' }, title: { fontSize: 18, fontWeight: '800' }, list: { paddingBottom: 24 }, header: { marginHorizontal: 14 },
  balanceRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, balanceLabel: { fontSize: 12 }, balance: { fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  filters: { flexDirection: 'row', gap: 5, marginTop: 3 }, chip: { flex: 1, minHeight: 39, paddingHorizontal: 2, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, alignItems: 'center', justifyContent: 'center' }, chipLabel: { fontSize: 12, fontWeight: '600' },
  dateFilter: { flexDirection: 'row', gap: 8, marginTop: 7 }, input: { flex: 1, minHeight: 42, paddingHorizontal: 9, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6 }, filterButton: { minWidth: 60, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 6 }, filterText: { fontWeight: '700' },
  summaryHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 38, gap: 6 }, sectionTitle: { fontSize: 14, fontWeight: '800' }, clearButton: { paddingVertical: 9, paddingLeft: 10 }, caption: { fontSize: 11, lineHeight: 16, flexShrink: 1 },
  totals: { flexDirection: 'row', paddingVertical: 10, paddingHorizontal: 4, borderRadius: 7 }, totalCell: { flex: 1, alignItems: 'center', gap: 3, paddingHorizontal: 3 }, totalValue: { fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  sources: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 }, sourceRow: { flexBasis: '48%', flexGrow: 1, minHeight: 36, paddingHorizontal: 7, gap: 5, borderWidth: StyleSheet.hairlineWidth, borderRadius: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, sourceLabel: { fontSize: 12, fontWeight: '600', flexShrink: 1 }, sourceAmount: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] }, more: { minHeight: 39, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  ledgerHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 38, borderBottomWidth: StyleSheet.hairlineWidth }, item: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginHorizontal: 14, paddingVertical: 10, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth }, itemCopy: { flex: 1, gap: 3 }, label: { fontSize: 14, fontWeight: '700' }, description: { fontSize: 12, lineHeight: 17 }, date: { fontSize: 11 }, amount: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'], marginTop: 2 },
  loading: { marginVertical: 20 }, pagination: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12, paddingVertical: 12 }, pageButton: { minHeight: 42, paddingHorizontal: 15, justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 6 },
})
