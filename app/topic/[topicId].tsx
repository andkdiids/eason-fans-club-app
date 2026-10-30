import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ApiError, getUserFacingErrorMessage } from '@/src/api/client'
import { topicsApi } from '@/src/api/topics'
import { useAuth } from '@/src/auth/AuthProvider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { PostCard } from '@/src/components/PostCard'
import { GlobalShareButton } from '@/src/components/GlobalShareButton'
import { Screen } from '@/src/components/Screen'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { subscribePostMutations } from '@/src/lib/post-mutation-events'
import type { PostSummary } from '@/src/types/post'
import type { TopicSummary } from '@/src/types/topic'
import { useAppTheme } from '@/src/theme'

function normalizeTopicPost(input: Record<string, unknown>): PostSummary {
  const user = (input.User || input.author || {}) as Record<string, unknown>
  const profile = (user.Profile || user.profile || null) as Record<string, unknown> | null
  const topicRows = Array.isArray(input.PostTopic) ? input.PostTopic : []
  return {
    id: String(input.id || ''),
    title: String(input.title || ''),
    content: String(input.summary || input.content || ''),
    createdAt: String(input.createdAt || new Date().toISOString()),
    likeCount: Number(input.likeCount || 0),
    replyCount: Number(input.replyCount || 0),
    viewCount: Number(input.viewCount || 0),
    topics: topicRows.map((row) => {
      const item = row as { Topic?: { id?: string; name?: string } }
      return { id: String(item.Topic?.id || ''), name: String(item.Topic?.name || '') }
    }).filter((topic) => topic.id && topic.name),
    board: { name: '话题', slug: 'topic' },
    author: {
      id: String(user.id || ''),
      uid: typeof user.uid === 'number' ? user.uid : undefined,
      nickname: String(user.nickname || user.displayName || '院友'),
      avatarUrl: typeof profile?.avatarUrl === 'string' ? profile.avatarUrl : typeof user.avatarUrl === 'string' ? user.avatarUrl : null,
    },
  }
}

export default function TopicDetailScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { topicId } = useLocalSearchParams<{ topicId: string }>()
  const { status, signOut } = useAuth()
  const [topic, setTopic] = useState<TopicSummary | null>(null)
  const [posts, setPosts] = useState<PostSummary[]>([])
  const [sort, setSort] = useState<'latest' | 'hot'>('latest')
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const load = useCallback(async (nextPage: number, replace: boolean) => {
    if (replace) setRefreshing(true)
    else setLoading(true)
    setErrorMessage(null)
    try {
      if (!topicId) return
      const response = await topicsApi.get(topicId, sort, nextPage)
      setTopic(response.topic)
      const nextPosts = response.posts.map((post) => normalizeTopicPost(post as Record<string, unknown>)).filter((post) => post.id)
      setPosts((current) => replace ? nextPosts : [...current, ...nextPosts.filter((post) => !current.some((item) => item.id === post.id))])
      setPage(response.page)
      setHasMore(response.page < response.totalPages)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await signOut()
        return
      }
      setErrorMessage(getUserFacingErrorMessage(error, '话题暂时无法加载'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [signOut, sort, topicId])

  useEffect(() => {
    if (status === 'authenticated') {
      setPosts([])
      void load(1, true)
    }
  }, [load, status])

  useEffect(() => subscribePostMutations((event) => {
    setPosts((current) => event.type === 'deleted'
      ? current.filter((item) => item.id !== event.postId)
      : current.map((item) => item.id === event.postId ? { ...item, ...event.patch } : item))
  }), [])

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后即可查看话题内容。" /></Screen>

  return (
    <Screen edges={['top']}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
        <Text numberOfLines={1} style={[styles.topTitle, { color: theme.colors.text }]}>{topic ? `#${topic.name}` : '话题'}</Text>
        {topic ? <GlobalShareButton target={{ kind: 'topic', topicId: topic.id, title: topic.name, description: topic.description, imageUrl: topic.coverImage }} accessibilityLabel="分享话题" /> : <View style={styles.topSpacer} />}
      </View>
      <View style={[styles.topicHeader, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
        <Text style={[styles.topicName, { color: theme.colors.text }]}>{topic ? `#${topic.name}` : '话题'}</Text>
        {topic?.description ? <Text style={[styles.description, { color: theme.colors.textMuted }]}>{topic.description}</Text> : null}
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{topic?.postCount || 0} 篇帖子 · {topic?.participantCount || 0} 位参与者</Text>
        <View style={styles.sortRow}>
          {(['latest', 'hot'] as const).map((value) => <Pressable key={value} onPress={() => setSort(value)} style={[styles.sortButton, { borderColor: sort === value ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: sort === value ? theme.colors.accent : theme.colors.textMuted }}>{value === 'latest' ? '最新' : '热门'}</Text></Pressable>)}
        </View>
      </View>
      <FlatList
        contentContainerStyle={posts.length ? styles.list : styles.emptyList}
        data={posts}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.emptySpinner} /> : errorMessage ? <ErrorView message={errorMessage} onRetry={() => void load(1, true)} /> : <EmptyView message="这个话题还没有公开帖子" />}
        ListFooterComponent={loading && posts.length ? <ActivityIndicator color={theme.colors.accent} style={styles.footer} /> : null}
        onEndReached={() => { if (hasMore && !loading) void load(page + 1, false) }}
        onEndReachedThreshold={0.45}
        onRefresh={() => void load(1, true)}
        refreshing={refreshing}
        renderItem={({ item }) => <PostCard post={item} onPress={() => router.push(postDetailRoute(item.id, item.author.uid))} />}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50, paddingHorizontal: 16 },
  back: { fontSize: 15, fontWeight: '600' },
  topTitle: { maxWidth: 220, fontSize: 16, fontWeight: '700' },
  topSpacer: { width: 48 },
  topicHeader: { marginHorizontal: 16, marginBottom: 12, padding: 14, borderWidth: 1, borderRadius: 2 },
  topicName: { fontSize: 20, fontWeight: '800' },
  description: { marginTop: 6, fontSize: 13, lineHeight: 20 },
  meta: { marginTop: 8, fontSize: 12 },
  sortRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  sortButton: { paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderRadius: 2 },
  list: { paddingBottom: 24 },
  emptyList: { flexGrow: 1, paddingBottom: 24 },
  emptySpinner: { paddingVertical: 28 },
  footer: { paddingVertical: 18 },
})
