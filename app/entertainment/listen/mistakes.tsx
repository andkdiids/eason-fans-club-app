import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Image, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { entertainmentApi } from '@/src/api/entertainment'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { EntertainmentTitle, SegmentedButtons } from '@/src/components/entertainment/EntertainmentUi'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAppTheme } from '@/src/theme'
import type { ForgetLyricsData, ForgetLyricsItem, ForgetLyricsRange, ForgetLyricsSort } from '@/src/types/entertainment'

export default function ForgetLyricsScreen() {
  const theme = useAppTheme(); const [range, setRange] = useState<ForgetLyricsRange>('today'); const [sort, setSort] = useState<ForgetLyricsSort>('recent')
  const [data, setData] = useState<ForgetLyricsData | null>(null); const [loading, setLoading] = useState(true); const [refreshing, setRefreshing] = useState(false); const [error, setError] = useState<string | null>(null)
  const load = useCallback(async (refresh = false) => { if (refresh) setRefreshing(true); else setLoading(true); setError(null); try { setData(await entertainmentApi.forgetLyrics(range, sort)) } catch (caught) { setError(getUserFacingErrorMessage(caught, '忘记歌词暂时无法加载')) } finally { setLoading(false); setRefreshing(false) } }, [range, sort])
  useEffect(() => { void load() }, [load])
  const header = <View><EntertainmentTitle title="忘记歌词" subtitle="这里只展示听听错题，不合并其他游戏或离线记录。" /><SegmentedButtons value={range} onChange={setRange} options={[{ value: 'today', label: '今天' }, { value: '7d', label: '近 7 天' }, { value: 'all', label: '全部' }]} /><SegmentedButtons value={sort} onChange={setSort} options={[{ value: 'recent', label: '最近答错' }, { value: 'most', label: '错误最多' }]} />{data ? <Text style={[styles.total, { color: theme.colors.textMuted }]}>共 {data.total} 首</Text> : null}</View>
  return <Screen edges={['bottom']}><FlatList data={data?.items || []} keyExtractor={(item) => item.id} ListHeaderComponent={header} contentContainerStyle={(data?.items.length || 0) === 0 ? styles.empty : styles.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />} ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.loader} /> : error ? <ErrorView message={error} onRetry={() => void load()} /> : <EmptyView message="这个范围内没有听听错题" />} renderItem={({ item }) => <MistakeRow item={item} />} /></Screen>
}

function MistakeRow({ item }: { item: ForgetLyricsItem }) {
  const theme = useAppTheme(); const cover = resolveMediaUrl(item.coverUrl)
  return <View style={[styles.row, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>{cover ? <Image source={{ uri: cover }} style={styles.coverImage} /> : <View style={[styles.cover, styles.coverFallback, { backgroundColor: theme.colors.surfaceMuted }]}><Text style={{ color: theme.colors.textMuted }}>♪</Text></View>}<View style={styles.song}><Text numberOfLines={1} style={[styles.songTitle, { color: theme.colors.text }]}>{item.title}</Text><Text numberOfLines={1} style={{ color: theme.colors.textMuted }}>{[item.artist, item.albumName].filter(Boolean).join(' · ') || '资料暂缺'}</Text><Text style={[styles.count, { color: theme.colors.danger }]}>累计答错 {item.wrongCount} 次 · 当前范围 {item.rangeWrongCount} 次</Text></View></View>
}

const styles = StyleSheet.create({ list: { paddingBottom: 28 }, empty: { flexGrow: 1, paddingBottom: 28 }, total: { paddingHorizontal: 16, paddingBottom: 10 }, loader: { marginTop: 30 }, row: { flexDirection: 'row', borderWidth: 1, borderRadius: 10, marginHorizontal: 16, marginBottom: 10, padding: 10, gap: 12 }, coverImage: { width: 64, height: 64, borderRadius: 7 }, cover: { width: 64, height: 64, borderRadius: 7 }, coverFallback: { alignItems: 'center', justifyContent: 'center' }, song: { flex: 1, justifyContent: 'center', gap: 4 }, songTitle: { fontSize: 16, fontWeight: '700' }, count: { fontSize: 12, fontWeight: '700' } })
