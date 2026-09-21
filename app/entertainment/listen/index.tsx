import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, Text } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { entertainmentApi } from '@/src/api/entertainment'
import { Screen } from '@/src/components/Screen'
import { ErrorView } from '@/src/components/ErrorView'
import { EntertainmentCard, EntertainmentTitle } from '@/src/components/entertainment/EntertainmentUi'
import { useAppTheme } from '@/src/theme'
import type { ListenLobby, ListenMode } from '@/src/types/entertainment'

const modes: { mode: ListenMode; title: string; description: string }[] = [
  { mode: 'EASY', title: '简单', description: '7 秒前奏 · 选择题' }, { mode: 'ADVANCED', title: '进阶', description: '5 秒前奏 · 选择题' },
  { mode: 'HARD', title: '困难', description: '3 秒前奏 · 选择题' }, { mode: 'EXPERT', title: '专家', description: '7 秒前奏 · 输入歌名，服务端搜索提示' },
]

export default function ListenLobbyScreen() {
  const theme = useAppTheme(); const router = useRouter()
  const [lobby, setLobby] = useState<ListenLobby | null>(null); const [loading, setLoading] = useState(true); const [starting, setStarting] = useState<ListenMode | null>(null); const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => { setError(null); try { setLobby(await entertainmentApi.lobby()) } catch (caught) { setError(caught instanceof ApiError ? caught.message : '听听暂时无法加载') } finally { setLoading(false) } }, [])
  useEffect(() => { void load() }, [load])
  const launch = async (mode: ListenMode, replacePausedSessionId?: string) => { if (starting) return; setStarting(mode); setError(null); try { const result = await entertainmentApi.startSession(mode, { replacePausedSessionId }); router.push({ pathname: '/entertainment/listen/play', params: { sessionId: result.session.id } }) } catch (caught) { setError(caught instanceof ApiError ? caught.message : '无法开始游戏') } finally { setStarting(null) } }
  const start = (mode: ListenMode) => {
    const paused = lobby?.pausedSessions.find((item) => item.mode === mode)
    if (!paused) { void launch(mode); return }
    Alert.alert('发现暂停存档', '继续已有场次，或由服务端放弃该存档并开始新场次？', [
      { text: '取消', style: 'cancel' },
      { text: '继续', onPress: () => router.push({ pathname: '/entertainment/listen/play', params: { sessionId: paused.id } }) },
      { text: '开始新场次', style: 'destructive', onPress: () => void launch(mode, paused.id) },
    ])
  }
  if (loading) return <Screen edges={['bottom']}><ActivityIndicator color={theme.colors.accent} style={styles.loader} /></Screen>
  return <Screen edges={['bottom']}><ScrollView refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />} contentContainerStyle={styles.content}>
    <EntertainmentTitle title="听听" subtitle="生命、分数、连击、题目顺序和正确答案全部以服务端为准。" />
    {error ? <ErrorView message={error} onRetry={() => void load()} /> : null}
    {lobby ? <Text style={[styles.best, { color: theme.colors.textMuted }]}>本周最佳 {lobby.weeklyBest ?? '—'} · 本月最佳 {lobby.monthlyBest ?? '—'}</Text> : null}
    {modes.map((item) => <EntertainmentCard key={item.mode} title={item.title} description={item.description} disabled={starting !== null || (item.mode === 'EXPERT' && lobby?.expertEnabled === false)} onPress={() => start(item.mode)}>{starting === item.mode ? <ActivityIndicator color={theme.colors.accent} style={styles.inlineLoader} /> : null}</EntertainmentCard>)}
    {lobby?.activeSessions.map((session) => <EntertainmentCard key={session.id} title={`继续${modes.find((item) => item.mode === session.mode)?.title || session.mode}`} description={`第 ${session.currentPosition} 题`} onPress={() => router.push({ pathname: '/entertainment/listen/play', params: { sessionId: session.id } })} />)}
    {lobby?.pausedSessions.map((session) => <EntertainmentCard key={session.id} title={`恢复${modes.find((item) => item.mode === session.mode)?.title || session.mode}`} description={`分数 ${session.score ?? 0} · 剩余生命 ${session.livesRemaining ?? '—'}`} onPress={() => router.push({ pathname: '/entertainment/listen/play', params: { sessionId: session.id } })} />)}
  </ScrollView></Screen>
}

const styles = StyleSheet.create({ content: { paddingBottom: 28 }, loader: { marginTop: 80 }, inlineLoader: { marginTop: 10, alignSelf: 'flex-start' }, best: { paddingHorizontal: 16, paddingBottom: 14, fontSize: 13 } })
