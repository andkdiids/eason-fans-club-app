import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { checkinApi } from '@/src/api/checkin'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { LoadingView } from '@/src/components/LoadingView'
import { Screen } from '@/src/components/Screen'
import { buildCalendarWeeks, type CalendarCell } from '@/src/lib/calendar'
import type { CheckinDetail, CheckinHistory } from '@/src/types/phase5'
import { useAppTheme } from '@/src/theme'

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

function errorMessage(error: unknown) {
  return getUserFacingErrorMessage(error, '挂号历史暂时无法加载')
}

export default function CheckinHistoryScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status: authStatus } = useAuth()
  const [history, setHistory] = useState<CheckinHistory | null>(null)
  const [detail, setDetail] = useState<CheckinDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)

  const load = useCallback(async (year?: number, month?: number) => {
    setLoading(true)
    setError(null)
    try {
      setHistory(await checkinApi.history(year, month))
    } catch (nextError) {
      setError(errorMessage(nextError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (authStatus === 'authenticated') void load()
  }, [authStatus, load])

  const weeks = useMemo(() => history ? buildCalendarWeeks(history.year, history.month, history.records) : [], [history])

  const shiftMonth = (delta: number) => {
    if (!history) return
    const next = new Date(Date.UTC(history.year, history.month - 1 + delta, 1))
    void load(next.getUTCFullYear(), next.getUTCMonth() + 1)
  }

  const openDate = async (cell: CalendarCell) => {
    if (!cell.inMonth || !cell.record) return
    setDetailLoading(true)
    setDetailError(null)
    try {
      setDetail(await checkinApi.detail(cell.dateKey))
    } catch (nextError) {
      setDetailError(errorMessage(nextError))
      setDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }

  if (authStatus !== 'authenticated') return <LoadingView />
  if (loading && !history) return <LoadingView label="正在读取挂号历史…" />
  if (error && !history) return <Screen><ErrorView message={error} onRetry={() => void load()} /></Screen>
  if (!history) return <Screen><ErrorView message="没有可显示的挂号历史" onRetry={() => void load()} /></Screen>

  const canGoPrevious = history.year > history.earliestYear || (history.year === history.earliestYear && history.month > 1)
  const canGoNext = history.year < history.currentYear || (history.year === history.currentYear && history.month < history.currentMonth)
  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
          <Text style={[styles.title, { color: theme.colors.text }]}>挂号历史</Text>
          <View style={styles.spacer} />
        </View>
        <View style={styles.monthBar}>
          <Pressable disabled={!canGoPrevious || loading} onPress={() => shiftMonth(-1)} style={styles.monthButton}><Text style={[styles.arrow, { color: canGoPrevious ? theme.colors.accent : theme.colors.textMuted }]}>‹</Text></Pressable>
          <Text style={[styles.monthTitle, { color: theme.colors.text }]}>{history.year} 年 {history.month} 月</Text>
          <Pressable disabled={!canGoNext || loading} onPress={() => shiftMonth(1)} style={styles.monthButton}><Text style={[styles.arrow, { color: canGoNext ? theme.colors.accent : theme.colors.textMuted }]}>›</Text></Pressable>
        </View>
        {error ? <ErrorView message={error} onRetry={() => void load(history.year, history.month)} /> : null}
        <View style={[styles.calendar, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
          <View style={styles.weekRow}>{WEEKDAYS.map((day) => <Text key={day} style={[styles.weekday, { color: theme.colors.textMuted }]}>{day}</Text>)}</View>
          {weeks.map((week, weekIndex) => <View key={`week-${weekIndex}`} style={styles.weekRow}>{week.map((cell) => <Pressable key={cell.dateKey} disabled={!cell.inMonth || !cell.record} onPress={() => void openDate(cell)} style={[styles.dayCell, !cell.inMonth && styles.outsideDay]}><Text style={[styles.dayNumber, { color: cell.inMonth ? theme.colors.text : theme.colors.textMuted }]}>{cell.day}</Text>{cell.record ? <Text style={[styles.checkMark, { color: theme.colors.success }]}>{cell.record.moodEmoji || '✓'}</Text> : null}</Pressable>)}</View>)}
        </View>
        <Text style={[styles.legend, { color: theme.colors.textMuted }]}>带标记日期表示已有挂号记录。补签资格仅展示，补签操作将在后续阶段提供。</Text>
        {detailLoading ? <ActivityIndicator color={theme.colors.accent} style={styles.detailLoading} /> : null}
        {detailError ? <ErrorView message={detailError} /> : null}
        {detail?.record ? <View style={[styles.detailCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Text style={[styles.detailTitle, { color: theme.colors.text }]}>{detail.record.dateKey || detail.record.checkDate || '挂号详情'}</Text><Text style={[styles.detailText, { color: theme.colors.textMuted }]}>获得挂号费：{detail.record.points}</Text><Text style={[styles.detailText, { color: theme.colors.textMuted }]}>连续记录：{detail.record.streakDay ?? '—'} 天</Text>{detail.record.moodText ? <Text style={[styles.detailText, { color: theme.colors.textMuted }]}>心情：{detail.record.moodText}</Text> : null}{detail.record.message ? <Text style={[styles.detailText, { color: theme.colors.textMuted }]}>留言：{detail.record.message}</Text> : null}</View> : null}
      </ScrollView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  content: { paddingBottom: 30 },
  topBar: { minHeight: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  title: { fontSize: 18, fontWeight: '800' },
  spacer: { width: 48 },
  monthBar: { minHeight: 48, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  monthButton: { width: 44, height: 40, alignItems: 'center', justifyContent: 'center' },
  arrow: { fontSize: 28, lineHeight: 30 },
  monthTitle: { fontSize: 17, fontWeight: '800' },
  calendar: { margin: 16, padding: 8, borderWidth: 1, borderRadius: 2 },
  weekRow: { flexDirection: 'row' },
  weekday: { flex: 1, paddingVertical: 8, textAlign: 'center', fontSize: 12 },
  dayCell: { flex: 1, minHeight: 53, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'transparent' },
  outsideDay: { opacity: 0.35 },
  dayNumber: { fontSize: 14 },
  checkMark: { marginTop: 2, fontSize: 12 },
  legend: { marginHorizontal: 16, fontSize: 12, lineHeight: 19 },
  detailLoading: { marginTop: 18 },
  detailCard: { margin: 16, padding: 16, borderWidth: 1, borderRadius: 2 },
  detailTitle: { fontSize: 17, fontWeight: '800' },
  detailText: { marginTop: 8, fontSize: 13, lineHeight: 20 },
})
