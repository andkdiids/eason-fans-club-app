import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { entertainmentApi } from '@/src/api/entertainment'
import { Avatar } from '@/src/components/Avatar'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { EntertainmentTitle, SegmentedButtons } from '@/src/components/entertainment/EntertainmentUi'
import { useAppTheme } from '@/src/theme'
import type { ListenLeaderboard, ListenLeaderboardRow, ListenMode, UnifiedLeaderboard, UnifiedLeaderboardRow } from '@/src/types/entertainment'

type Board = 'listen' | 'unified'; type Range = 'this-week' | 'this-month' | 'last-month'
type RankingRow = ListenLeaderboardRow | UnifiedLeaderboardRow

export default function EntertainmentRankingsScreen() {
  const theme = useAppTheme(); const [board, setBoard] = useState<Board>('listen'); const [mode, setMode] = useState<ListenMode>('EASY'); const [range, setRange] = useState<Range>('this-week')
  const [listen, setListen] = useState<ListenLeaderboard | null>(null); const [unified, setUnified] = useState<UnifiedLeaderboard | null>(null); const [loading, setLoading] = useState(true); const [refreshing, setRefreshing] = useState(false); const [error, setError] = useState<string | null>(null)
  const load = useCallback(async (refresh = false) => { if (refresh) setRefreshing(true); else setLoading(true); setError(null); try { if (board === 'listen') setListen(await entertainmentApi.listenLeaderboard(mode, range)); else setUnified(await entertainmentApi.unifiedListenLeaderboard(mode, range)) } catch (caught) { setError(getUserFacingErrorMessage(caught, '排行榜暂时无法加载')) } finally { setLoading(false); setRefreshing(false) } }, [board, mode, range])
  useEffect(() => { void load() }, [load])
  const rows: RankingRow[] = board === 'listen' ? (listen?.rows || []) : (unified?.rows || [])
  const header = <View><EntertainmentTitle title="排行榜" subtitle="查看当前成绩与排名。" /><SegmentedButtons value={board} onChange={setBoard} options={[{ value: 'listen', label: '听听榜' }, { value: 'unified', label: '统一榜' }]} /><SegmentedButtons value={mode} onChange={setMode} options={[{ value: 'EASY', label: '简单' }, { value: 'ADVANCED', label: '进阶' }, { value: 'HARD', label: '困难' }, { value: 'EXPERT', label: '专家' }]} /><SegmentedButtons value={range} onChange={setRange} options={[{ value: 'this-week', label: '本周' }, { value: 'this-month', label: '本月' }, { value: 'last-month', label: '上月' }]} />{board === 'listen' && listen?.currentUser ? <Text style={[styles.mine, { color: theme.colors.textMuted }]}>我的名次：第 {listen.currentUser.rank} 名 · {listen.currentUser.score} 分</Text> : null}</View>
  return <Screen edges={['bottom']}><FlatList<RankingRow> data={rows} keyExtractor={(item) => 'user' in item ? item.user.id : item.userId} ListHeaderComponent={header} contentContainerStyle={rows.length ? styles.list : styles.empty} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />} ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.loader} /> : error ? <ErrorView message={error} onRetry={() => void load()} /> : <EmptyView message="当前榜单还没有成绩" />} renderItem={({ item }) => 'user' in item ? <UnifiedRow row={item} /> : <ListenRow row={item} />} /></Screen>
}

function RankShell({ rank, uid, name, avatar, children }: { rank: number; uid: number; name: string; avatar: string | null; children: React.ReactNode }) { const theme = useAppTheme(); return <View style={[styles.row, { borderBottomColor: theme.colors.border }]}><Text style={[styles.rank, { color: theme.colors.accent }]}>{rank}</Text><Avatar uid={uid} uri={avatar} label={name} size={42} /><View style={styles.details}><Text style={[styles.name, { color: theme.colors.text }]}>{name}</Text>{children}</View></View> }
function ListenRow({ row }: { row: ListenLeaderboardRow }) { const theme = useAppTheme(); return <RankShell rank={row.rank} uid={row.uid} name={row.nickname} avatar={row.avatarUrl}><Text style={{ color: theme.colors.textMuted }}>{row.score} 分 · 正确 {row.correctCount} · 最高连击 {row.maxStreak}</Text></RankShell> }
function UnifiedRow({ row }: { row: UnifiedLeaderboardRow }) { const theme = useAppTheme(); return <RankShell rank={row.rank} uid={row.user.uid} name={row.user.nickname} avatar={row.user.avatarUrl}><Text style={{ color: theme.colors.textMuted }}>{row.primaryLabel} {row.primaryValue}{row.secondary.length ? ` · ${row.secondary.map((item) => `${item.label} ${item.value}`).join(' · ')}` : ''}</Text></RankShell> }

const styles = StyleSheet.create({ list: { paddingBottom: 28 }, empty: { flexGrow: 1, paddingBottom: 28 }, mine: { paddingHorizontal: 16, paddingBottom: 10 }, loader: { marginTop: 30 }, row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth }, rank: { width: 28, textAlign: 'center', fontSize: 17, fontWeight: '800' }, details: { flex: 1, gap: 4 }, name: { fontSize: 15, fontWeight: '700' } })
