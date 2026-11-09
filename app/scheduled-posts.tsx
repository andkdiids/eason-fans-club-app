import { useCallback, useRef, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { phase4Api } from '@/src/api/phase4'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { formatPostScheduleTime } from '@/src/lib/post-scheduling'
import type { ScheduledPostItem } from '@/src/types/phase4'
import { useAppTheme } from '@/src/theme'

export default function ScheduledPostsScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, sessionGeneration } = useAuth()
  const [posts, setPosts] = useState<ScheduledPostItem[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [busyPostId, setBusyPostId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const sequence = useRef(0)
  const loadInFlight = useRef(false)
  const focusGeneration = useRef(0)
  const cancelInFlight = useRef(false)

  const load = useCallback(async (nextPage = 1, refresh = false) => {
    if (nextPage > 1 && loadInFlight.current) return
    loadInFlight.current = true
    const requestId = ++sequence.current
    if (refresh) setRefreshing(true)
    else if (nextPage > 1) setLoadingMore(true)
    else setLoading(true)
    setError(null)
    try {
      const response = await phase4Api.scheduledPosts(nextPage)
      if (requestId !== sequence.current) return
      setPosts((current) => nextPage === 1 ? response.posts : [...current, ...response.posts.filter((item) => !current.some((row) => row.id === item.id))])
      setPage(response.page)
      setHasMore(response.hasMore)
    } catch (cause) {
      if (requestId === sequence.current) setError(getUserFacingErrorMessage(cause, '待发布内容暂时无法读取'))
    } finally {
      if (requestId === sequence.current) { loadInFlight.current = false; setLoading(false); setRefreshing(false); setLoadingMore(false) }
    }
  }, [])

  useFocusEffect(useCallback(() => {
    // Re-run on account switches even while this route remains focused.
    void sessionGeneration
    focusGeneration.current += 1
    cancelInFlight.current = false
    setPosts([]); setPage(1); setHasMore(false); setBusyPostId(null)
    if (status === 'authenticated') void load(1)
    else { setLoading(false); setPosts([]) }
    return () => { sequence.current += 1; focusGeneration.current += 1; cancelInFlight.current = false; loadInFlight.current = false }
  }, [load, sessionGeneration, status]))

  const cancel = (post: ScheduledPostItem) => {
    if (cancelInFlight.current) return
    if (post.moderationStatus !== 'APPROVED') {
      Alert.alert('暂不能取消', '该内容尚未审核通过，当前发布流程不支持取消操作。')
      return
    }
    const confirmationGeneration = focusGeneration.current
    Alert.alert('取消定时发布', '确认后将取消本条定时发布。', [
      { text: '继续等待', style: 'cancel' },
      { text: '确认取消', style: 'destructive', onPress: () => void (async () => {
        if (confirmationGeneration !== focusGeneration.current || cancelInFlight.current) return
        cancelInFlight.current = true
        const requestId = focusGeneration.current
        setBusyPostId(post.id)
        try {
          await phase4Api.cancelScheduledPost(post.id)
          if (requestId === focusGeneration.current) {
            setPosts((current) => current.filter((item) => item.id !== post.id))
            void load(1, true)
          }
        } catch (cause) {
          if (requestId === focusGeneration.current) Alert.alert('取消未确认', getUserFacingErrorMessage(cause, '取消失败，请刷新查看最新状态。'))
        } finally { if (requestId === focusGeneration.current) { cancelInFlight.current = false; setBusyPostId(null) } }
      })() },
    ])
  }

  const header = <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
    <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable>
    <Text style={[styles.title, { color: theme.colors.text }]}>待发布内容</Text>
    <View style={styles.back} />
  </View>

  if (status !== 'authenticated') return <Screen edges={['top']}><>{header}<View style={styles.empty}><Text style={{ color: theme.colors.textMuted }}>登录后查看自己的待发布内容</Text><Pressable accessibilityRole="button" onPress={() => router.push('/(auth)/login')} style={[styles.button, { backgroundColor: theme.colors.accent }]}><Text style={{ color: '#fff', fontWeight: '700' }}>去登录</Text></Pressable></View></></Screen>
  if (loading && !posts.length) return <Screen edges={['top']}><>{header}<View style={styles.empty}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在读取待发布内容…</Text></View></></Screen>
  if (error && !posts.length) return <Screen edges={['top']}><>{header}<ErrorView message={error} onRetry={() => void load(1, true)} /></></Screen>

  return <Screen edges={['top']}>
    <FlatList
      data={posts}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={<>{header}{error ? <Text accessibilityRole="alert" style={{ color: theme.colors.danger, padding: 14 }}>{error}</Text> : null}</>}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(1, true)} tintColor={theme.colors.accent} />}
      onEndReached={() => { if (!loading && !refreshing && !loadingMore && hasMore) void load(page + 1) }}
      onEndReachedThreshold={0.4}
      ListEmptyComponent={<View style={styles.empty}><Text style={{ color: theme.colors.textMuted }}>{error || '暂无待发布内容'}</Text></View>}
      ListFooterComponent={loadingMore ? <ActivityIndicator color={theme.colors.accent} style={{ padding: 18 }} /> : null}
      renderItem={({ item }) => <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <View style={styles.row}><Text style={[styles.cardTitle, { color: theme.colors.text }]}>{item.title || '无标题'}</Text><Text style={[styles.status, { color: item.moderationStatus === 'APPROVED' ? theme.colors.success : theme.colors.accent }]}>{item.moderationStatus === 'APPROVED' ? '审核通过 · 待发布' : '等待审核'}</Text></View>
        <Text numberOfLines={5} style={[styles.body, { color: theme.colors.textMuted }]}>{item.content || item.summary}</Text>
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>计划发布时间：{formatPostScheduleTime(item.scheduledPublishAt)} · {item.boardName || '分区待确认'}</Text>
        {item.moderationStatus === 'APPROVED' ? <Pressable accessibilityRole="button" disabled={busyPostId === item.id} onPress={() => cancel(item)} style={[styles.cancel, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.danger }}>{busyPostId === item.id ? '正在取消…' : '取消定时发布'}</Text></Pressable> : <Text style={[styles.meta, { color: theme.colors.textMuted }]}>审核通过后可取消定时发布。</Text>}
      </View>}
    />
  </Screen>
}

const styles = StyleSheet.create({
  header: { minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  back: { width: 68, minHeight: 44, justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700' },
  list: { paddingBottom: 18 },
  card: { marginHorizontal: 14, marginTop: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 14, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardTitle: { flex: 1, fontSize: 16, fontWeight: '700', lineHeight: 22 },
  status: { fontSize: 12, fontWeight: '600' },
  body: { fontSize: 13, lineHeight: 19 },
  meta: { fontSize: 11, lineHeight: 16 },
  cancel: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, marginTop: 4 },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 8 },
  empty: { flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
})
