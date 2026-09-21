import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { prescriptionApi } from '@/src/api/prescription'
import { useAuth } from '@/src/auth/AuthProvider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { LoadingView } from '@/src/components/LoadingView'
import { Screen } from '@/src/components/Screen'
import type { PrescriptionHistory, PrescriptionHistoryRecord } from '@/src/types/phase5'
import { useAppTheme } from '@/src/theme'

function getErrorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : '历史处方暂时无法加载'
}

export default function PrescriptionHistoryScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status: authStatus } = useAuth()
  const [history, setHistory] = useState<PrescriptionHistory | null>(null)
  const [dateInput, setDateInput] = useState('')
  const [appliedDate, setAppliedDate] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (page = 1, date = appliedDate, refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      setHistory(await prescriptionApi.history(page, { date: date || undefined, limit: 20 }))
    } catch (nextError) {
      setError(getErrorMessage(nextError))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [appliedDate])

  useEffect(() => {
    if (authStatus === 'authenticated') void load()
  }, [authStatus, load])

  const applyDate = () => {
    const nextDate = dateInput.trim()
    setAppliedDate(nextDate)
    void load(1, nextDate)
  }

  const renderItem = ({ item }: { item: PrescriptionHistoryRecord }) => <View style={[styles.item, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><View style={styles.itemHeader}><Text style={[styles.date, { color: theme.colors.text }]}>{item.dateKey}</Text><Text style={[styles.points, { color: theme.colors.accent }]}>+{item.points}</Text></View>{item.lyric ? <><Text style={[styles.song, { color: theme.colors.text }]}>{item.lyric.songTitle || '未命名歌曲'}</Text><Text style={[styles.album, { color: theme.colors.textMuted }]}>{item.lyric.albumTitle || '每日处方'}</Text><Text numberOfLines={4} style={[styles.lyric, { color: theme.colors.textMuted }]}>{item.lyric.text}</Text></> : <Text style={[styles.album, { color: theme.colors.textMuted }]}>处方内容暂不可用</Text>}</View>

  if (authStatus !== 'authenticated') return <LoadingView />
  if (loading && !history) return <LoadingView label="正在读取历史处方…" />
  if (error && !history) return <Screen><ErrorView message={error} onRetry={() => void load()} /></Screen>
  return <Screen>
    <FlatList
      data={history?.records || []}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(1, appliedDate, true)} tintColor={theme.colors.accent} />}
      ListHeaderComponent={<View><View style={styles.topBar}><Pressable onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.title, { color: theme.colors.text }]}>历史处方</Text><View style={styles.spacer} /></View><View style={styles.filters}><TextInput value={dateInput} onChangeText={setDateInput} placeholder="按日期 YYYY-MM-DD" placeholderTextColor={theme.colors.textMuted} style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]} autoCapitalize="none" /><Pressable onPress={applyDate} style={[styles.filterButton, { backgroundColor: theme.colors.accent }]}><Text style={styles.filterText}>查询</Text></Pressable></View>{error ? <ErrorView message={error} onRetry={() => void load(1, appliedDate)} /> : null}<Text style={[styles.caption, { color: theme.colors.textMuted }]}>{history ? `第 ${history.pagination.page} / ${Math.max(history.pagination.totalPages, 1)} 页 · 服务端历史` : ''}</Text></View>}
      ListEmptyComponent={<EmptyView message="还没有历史处方" />}
      ListFooterComponent={history ? <View style={styles.pagination}><Pressable disabled={!history.pagination.hasPrevious || loading} onPress={() => void load(history.pagination.page - 1)} style={[styles.pageButton, { borderColor: theme.colors.accent, opacity: history.pagination.hasPrevious && !loading ? 1 : 0.4 }]}><Text style={{ color: theme.colors.accent }}>上一页</Text></Pressable>{loading ? <ActivityIndicator color={theme.colors.accent} /> : null}<Pressable disabled={!history.pagination.hasNext || loading} onPress={() => void load(history.pagination.page + 1)} style={[styles.pageButton, { borderColor: theme.colors.accent, opacity: history.pagination.hasNext && !loading ? 1 : 0.4 }]}><Text style={{ color: theme.colors.accent }}>下一页</Text></Pressable></View> : null}
    />
  </Screen>
}

const styles = StyleSheet.create({
  list: { paddingBottom: 28 },
  topBar: { minHeight: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  title: { fontSize: 18, fontWeight: '800' },
  spacer: { width: 48 },
  filters: { flexDirection: 'row', gap: 8, marginHorizontal: 16, marginBottom: 8 },
  input: { flex: 1, minHeight: 42, paddingHorizontal: 10, borderWidth: 1, borderRadius: 2 },
  filterButton: { minWidth: 58, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 2 },
  filterText: { color: '#fff', fontWeight: '700' },
  caption: { marginHorizontal: 16, marginBottom: 10, fontSize: 12 },
  item: { marginHorizontal: 16, marginBottom: 10, padding: 14, borderWidth: 1, borderRadius: 2 },
  itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  date: { fontSize: 15, fontWeight: '800' },
  points: { fontSize: 15, fontWeight: '800' },
  song: { marginTop: 10, fontSize: 16, fontWeight: '700' },
  album: { marginTop: 3, fontSize: 12 },
  lyric: { marginTop: 10, fontSize: 14, lineHeight: 21 },
  pagination: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12, paddingVertical: 16 },
  pageButton: { paddingHorizontal: 12, paddingVertical: 9, borderWidth: 1, borderRadius: 2 },
})
