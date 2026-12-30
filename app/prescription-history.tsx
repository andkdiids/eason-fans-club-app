import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native'
import { useRouter } from 'expo-router'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { prescriptionApi } from '@/src/api/prescription'
import { useAuth } from '@/src/auth/AuthProvider'
import { LoadingView } from '@/src/components/LoadingView'
import { PrescriptionThumbnail } from '@/src/components/PrescriptionSleeve'
import { PrescriptionShareAction } from '@/src/components/PrescriptionShareAction'
import { PRESCRIPTION_DESIGN_CANVAS } from '@/src/lib/prescription-design'
import { prescriptionHistoryRecordToDraw } from '@/src/lib/prescription-history-draw'
import { Screen } from '@/src/components/Screen'
import type { PrescriptionHistory, PrescriptionHistoryRecord } from '@/src/types/phase5'
import { useAppTheme } from '@/src/theme'

function getErrorMessage(error: unknown) {
  return getUserFacingErrorMessage(error, '历史处方暂时无法加载')
}

export default function PrescriptionHistoryScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { width: screenWidth } = useWindowDimensions()
  const { status: authStatus, user } = useAuth()
  const [history, setHistory] = useState<PrescriptionHistory | null>(null)
  const [queryDraft, setQueryDraft] = useState('')
  const [dateDraft, setDateDraft] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [appliedDate, setAppliedDate] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const columns = screenWidth < 350 ? 2 : 3
  const gap = 12
  const cardWidth = useMemo(() => (screenWidth - 32 - gap * (columns - 1)) / columns, [columns, screenWidth])

  const load = useCallback(async (page = 1, q = '', date = '', refresh = false) => {
    if (refresh) setRefreshing(true)
    else if (page === 1) setLoading(true)
    else setLoadingMore(true)
    setError(null)
    try {
      const next = await prescriptionApi.history(page, { q: q || undefined, date: date || undefined, limit: 20 })
      setHistory((current) => page === 1 || !current
        ? next
        : { ...next, records: [...current.records, ...next.records.filter((record) => !current.records.some((existing) => existing.id === record.id))] })
    } catch (nextError) {
      setError(getErrorMessage(nextError))
    } finally {
      setLoading(false)
      setLoadingMore(false)
      setRefreshing(false)
    }
  }, [])

  const firstLoadRef = useRef(false)
  useEffect(() => {
    if (authStatus === 'authenticated' && !firstLoadRef.current) {
      firstLoadRef.current = true
      void load(1, '', '')
    }
  }, [authStatus, load])

  const applySearch = () => {
    const q = queryDraft.trim()
    const date = dateDraft.trim()
    setAppliedQuery(q)
    setAppliedDate(date)
    void load(1, q, date)
  }

  const records = history?.records || []
  const latestDraw = records[0] ? prescriptionHistoryRecordToDraw(records[0]) : null
  const renderItem = ({ item }: { item: PrescriptionHistoryRecord }) => {
    const draw = prescriptionHistoryRecordToDraw(item)
    return <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.lyric?.songTitle || '每日处方'}，${item.dateKey}`}
      onPress={() => router.push({ pathname: '/prescription-detail', params: { date: item.dateKey } })}
      style={[styles.item, { width: cardWidth, marginBottom: 16 }]}
    >
      <View style={[styles.sleeveFrame, { width: cardWidth, height: cardWidth / PRESCRIPTION_DESIGN_CANVAS.aspectRatio, backgroundColor: theme.colors.surfaceMuted }]}>
        <PrescriptionThumbnail draw={draw} width={cardWidth} height={cardWidth / PRESCRIPTION_DESIGN_CANVAS.aspectRatio} uid={user?.uid} nickname={user?.nickname} avatarUrl={user?.avatarUrl} />
      </View>
      <Text numberOfLines={1} style={[styles.song, { color: theme.colors.text }]}>{item.lyric?.songTitle || '未命名处方'}</Text>
      <Text numberOfLines={1} style={[styles.date, { color: theme.colors.textMuted }]}>{item.dateKey}</Text>
    </Pressable>
  }

  if (authStatus !== 'authenticated') return <LoadingView />
  if (loading && !history) return <LoadingView label="正在打开处方唱片架…" />

  return <Screen>
    <FlatList
      key={`shelf-${columns}`}
      data={records}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? [styles.row, { borderBottomColor: theme.colors.border }] : undefined}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(1, appliedQuery, appliedDate, true)} tintColor={theme.colors.accent} />}
      onEndReached={() => {
        if (!loading && !loadingMore && history?.pagination.hasNext) void load(history.pagination.page + 1, appliedQuery, appliedDate)
      }}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={<View>
        <View style={styles.topBar}>
          <Pressable accessibilityRole="button" onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
          <View style={styles.heading}><Text style={[styles.title, { color: theme.colors.text }]}>我的处方</Text><Text style={[styles.english, { color: theme.colors.textMuted }]}>PRESCRIPTION COLLECTION</Text></View>
          <View style={styles.topActions}>
            {latestDraw ? <PrescriptionShareAction compact draw={latestDraw} uid={user?.uid} nickname={user?.nickname} avatarUrl={user?.avatarUrl} /> : null}
            <Pressable accessibilityRole="button" accessibilityLabel={searchOpen ? '关闭搜索' : '搜索处方'} onPress={() => setSearchOpen((open) => !open)} style={styles.searchToggle}><Text style={[styles.searchIcon, { color: theme.colors.text }]}>⌕</Text></Pressable>
          </View>
        </View>
        <View style={styles.stats}>
          <Text style={[styles.statPrimary, { color: theme.colors.text }]}>{history ? `已收集 ${history.pagination.total} 张处方` : '正在读取收藏…'}</Text>
          <Text style={[styles.statNote, { color: theme.colors.textMuted }]}>每一天，都是一张新的内页</Text>
        </View>
        {searchOpen ? <View style={styles.searchPanel}>
          <TextInput value={queryDraft} onChangeText={setQueryDraft} onSubmitEditing={applySearch} returnKeyType="search" placeholder="搜索歌名或歌词" placeholderTextColor={theme.colors.textMuted} style={[styles.searchInput, { color: theme.colors.text, backgroundColor: theme.colors.surfaceMuted }]} />
          <View style={styles.dateRow}>
            <TextInput value={dateDraft} onChangeText={setDateDraft} onSubmitEditing={applySearch} returnKeyType="search" placeholder="日期 YYYY-MM-DD（可选）" placeholderTextColor={theme.colors.textMuted} autoCapitalize="none" style={[styles.dateInput, { color: theme.colors.text, backgroundColor: theme.colors.surfaceMuted }]} />
            <Pressable accessibilityRole="button" onPress={applySearch} style={[styles.searchButton, { backgroundColor: theme.colors.accent }]}><Text style={styles.searchButtonText}>查找</Text></Pressable>
          </View>
          <Text style={[styles.searchHint, { color: theme.colors.textMuted }]}>搜索处方历史记录。</Text>
        </View> : null}
        <View style={styles.shelfHeader}><Text style={[styles.shelfTitle, { color: theme.colors.text }]}>{appliedQuery || appliedDate ? '搜索结果' : '唱片架'}</Text><Text style={[styles.shelfCount, { color: theme.colors.textMuted }]}>{history ? `${history.pagination.total} 张` : ''}</Text></View>
        <View style={[styles.shelfRule, { backgroundColor: theme.colors.border }]} />
        {error ? <View style={styles.inlineError}><Text style={[styles.errorText, { color: theme.colors.danger }]}>{error}</Text><Pressable onPress={() => void load(1, appliedQuery, appliedDate)}><Text style={{ color: theme.colors.accent }}>重试</Text></Pressable></View> : null}
      </View>}
      ListEmptyComponent={!loading ? <View style={styles.empty}>
        <View style={[styles.emptyRecord, { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceMuted }]}><View style={[styles.emptyLabel, { backgroundColor: theme.colors.accent }]} /></View>
        <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>唱片架还空着</Text>
        <Text style={[styles.emptyText, { color: theme.colors.textMuted }]}>领取第一张每日处方，它就会留在这里。</Text>
        {!appliedQuery && !appliedDate ? <Pressable onPress={() => router.push('/daily-prescription')} style={[styles.emptyAction, { backgroundColor: theme.colors.accent }]}><Text style={styles.searchButtonText}>去领取今日处方</Text></Pressable> : null}
      </View> : null}
      ListFooterComponent={<View style={styles.footer}>{loadingMore ? <ActivityIndicator color={theme.colors.accent} /> : history?.pagination.hasNext ? <Text style={[styles.footerText, { color: theme.colors.textMuted }]}>继续向下，翻看更早的唱片</Text> : records.length ? <Text style={[styles.footerText, { color: theme.colors.textMuted }]}>已到唱片架底部</Text> : null}</View>}
    />
  </Screen>
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingBottom: 30 },
  topBar: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 54, fontSize: 14, fontWeight: '600' },
  heading: { flex: 1, alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '800' },
  english: { marginTop: 2, fontSize: 8, letterSpacing: 1.1 },
  topActions: { minWidth: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  searchToggle: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  searchIcon: { fontSize: 28, lineHeight: 30 },
  stats: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#8A8176' },
  statPrimary: { fontSize: 14, fontWeight: '700' },
  statNote: { marginTop: 3, fontSize: 11 },
  searchPanel: { paddingTop: 12, gap: 8 },
  searchInput: { minHeight: 42, borderRadius: 7, paddingHorizontal: 12, fontSize: 14 },
  dateRow: { flexDirection: 'row', gap: 8 },
  dateInput: { flex: 1, minHeight: 40, borderRadius: 7, paddingHorizontal: 10, fontSize: 12 },
  searchButton: { minWidth: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 7 },
  searchButtonText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  searchHint: { fontSize: 10 },
  shelfHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 18, marginBottom: 8 },
  shelfTitle: { fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },
  shelfCount: { fontSize: 11 },
  shelfRule: { height: StyleSheet.hairlineWidth, marginBottom: 14 },
  row: { justifyContent: 'space-between', gap: 12, paddingBottom: 7, marginBottom: 7, borderBottomWidth: StyleSheet.hairlineWidth },
  item: { alignItems: 'stretch' },
  sleeveFrame: { overflow: 'hidden', borderRadius: 2 },
  song: { marginTop: 6, fontSize: 12, lineHeight: 16, fontWeight: '700' },
  date: { marginTop: 2, fontSize: 10, lineHeight: 14 },
  inlineError: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  errorText: { fontSize: 12, flexShrink: 1 },
  empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 20 },
  emptyRecord: { width: 88, height: 88, borderRadius: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  emptyLabel: { width: 28, height: 28, borderRadius: 14 },
  emptyTitle: { marginTop: 16, fontSize: 16, fontWeight: '700' },
  emptyText: { marginTop: 6, textAlign: 'center', fontSize: 12, lineHeight: 18 },
  emptyAction: { marginTop: 14, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 7 },
  footer: { minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  footerText: { fontSize: 10 },
})
