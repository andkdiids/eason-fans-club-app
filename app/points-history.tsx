import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { pointsApi } from '@/src/api/points'
import { useAuth } from '@/src/auth/AuthProvider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { LoadingView } from '@/src/components/LoadingView'
import { Screen } from '@/src/components/Screen'
import type { PointRecord, PointsHistory, PointsHistoryRange } from '@/src/types/phase5'
import { useAppTheme } from '@/src/theme'

const FILTERS: { value: PointsHistoryRange; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'today', label: '今日' },
  { value: 'week', label: '本周' },
  { value: 'date', label: '指定日期' },
]

function getErrorMessage(error: unknown) {
  return getUserFacingErrorMessage(error, '余额流水暂时无法加载')
}

export default function PointsHistoryScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status: authStatus } = useAuth()
  const [history, setHistory] = useState<PointsHistory | null>(null)
  const [range, setRange] = useState<PointsHistoryRange>('all')
  const [dateInput, setDateInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (page = 1, nextRange = range, date = dateInput.trim(), refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      setHistory(await pointsApi.history(nextRange, page, 20, nextRange === 'date' ? date : undefined))
    } catch (nextError) {
      setError(getErrorMessage(nextError))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [dateInput, range])

  useEffect(() => {
    if (authStatus === 'authenticated') void load()
  }, [authStatus, load])

  const selectRange = (nextRange: PointsHistoryRange) => {
    setRange(nextRange)
    void load(1, nextRange)
  }

  const renderItem = ({ item }: { item: PointRecord }) => <View style={[styles.item, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><View style={styles.itemHeader}><Text style={[styles.label, { color: theme.colors.text }]}>{item.sourceLabel}</Text><Text style={[styles.amount, { color: item.amount >= 0 ? theme.colors.success : theme.colors.danger }]}>{item.amount >= 0 ? '+' : ''}{item.amount}</Text></View>{item.description ? <Text style={[styles.description, { color: theme.colors.textMuted }]}>{item.description}</Text> : null}<Text style={[styles.date, { color: theme.colors.textMuted }]}>{item.displayDateTime || item.displayTime || item.createdAt || ''}</Text></View>

  if (authStatus !== 'authenticated') return <LoadingView />
  if (loading && !history) return <LoadingView label="正在读取余额流水…" />
  if (error && !history) return <Screen><ErrorView message={error} onRetry={() => void load()} /></Screen>
  return <Screen>
    <FlatList
      data={history?.records || []}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(1, range, dateInput.trim(), true)} tintColor={theme.colors.accent} />}
      ListHeaderComponent={<View><View style={styles.topBar}><Pressable onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.title, { color: theme.colors.text }]}>挂号费流水</Text><View style={styles.spacer} /></View><View style={styles.balanceBox}><Text style={[styles.balanceLabel, { color: theme.colors.textMuted }]}>当前余额</Text><Text style={[styles.balance, { color: theme.colors.text }]}>{history?.currentBalance ?? '—'}</Text></View><View style={styles.filters}>{FILTERS.map((item) => <Pressable key={item.value} onPress={() => selectRange(item.value)} style={[styles.chip, { borderColor: range === item.value ? theme.colors.accent : theme.colors.border, backgroundColor: range === item.value ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: range === item.value ? theme.colors.accent : theme.colors.textMuted }}>{item.label}</Text></Pressable>)}</View>{range === 'date' ? <View style={styles.dateFilter}><TextInput value={dateInput} onChangeText={setDateInput} placeholder="YYYY-MM-DD" placeholderTextColor={theme.colors.textMuted} style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]} autoCapitalize="none" /><Pressable onPress={() => void load(1, 'date')} style={[styles.filterButton, { backgroundColor: theme.colors.accent }]}><Text style={styles.filterText}>查询</Text></Pressable></View> : null}{error ? <ErrorView message={error} onRetry={() => void load(1, range)} /> : null}<Text style={[styles.caption, { color: theme.colors.textMuted }]}>{history ? `第 ${history.page} / ${Math.max(history.totalPages, 1)} 页 · ${history.filter.timezone}` : ''}</Text></View>}
      ListEmptyComponent={<EmptyView message="没有符合条件的流水" />}
      ListFooterComponent={history ? <View style={styles.pagination}><Pressable disabled={history.page <= 1 || loading} onPress={() => void load(history.page - 1)} style={[styles.pageButton, { borderColor: theme.colors.accent, opacity: history.page > 1 && !loading ? 1 : 0.4 }]}><Text style={{ color: theme.colors.accent }}>上一页</Text></Pressable>{loading ? <ActivityIndicator color={theme.colors.accent} /> : null}<Pressable disabled={history.page >= history.totalPages || loading} onPress={() => void load(history.page + 1)} style={[styles.pageButton, { borderColor: theme.colors.accent, opacity: history.page < history.totalPages && !loading ? 1 : 0.4 }]}><Text style={{ color: theme.colors.accent }}>下一页</Text></Pressable></View> : null}
    />
  </Screen>
}

const styles = StyleSheet.create({
  list: { paddingBottom: 28 },
  topBar: { minHeight: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  title: { fontSize: 18, fontWeight: '800' },
  spacer: { width: 48 },
  balanceBox: { marginHorizontal: 16, marginBottom: 12, padding: 16, borderWidth: 1, borderColor: 'transparent' },
  balanceLabel: { fontSize: 12 },
  balance: { marginTop: 4, fontSize: 28, fontWeight: '800' },
  filters: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 8 },
  chip: { paddingHorizontal: 11, paddingVertical: 8, borderWidth: 1, borderRadius: 2 },
  dateFilter: { flexDirection: 'row', gap: 8, marginHorizontal: 16, marginBottom: 8 },
  input: { flex: 1, minHeight: 42, paddingHorizontal: 10, borderWidth: 1, borderRadius: 2 },
  filterButton: { minWidth: 58, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 2 },
  filterText: { color: '#fff', fontWeight: '700' },
  caption: { marginHorizontal: 16, marginBottom: 10, fontSize: 12 },
  item: { marginHorizontal: 16, marginBottom: 10, padding: 14, borderWidth: 1, borderRadius: 2 },
  itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 15, fontWeight: '700' },
  amount: { fontSize: 16, fontWeight: '800' },
  description: { marginTop: 8, fontSize: 13, lineHeight: 19 },
  date: { marginTop: 7, fontSize: 12 },
  pagination: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12, paddingVertical: 16 },
  pageButton: { paddingHorizontal: 12, paddingVertical: 9, borderWidth: 1, borderRadius: 2 },
})
