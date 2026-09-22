import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { forumApi } from '@/src/api/forum'
import { useAuth } from '@/src/auth/AuthProvider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { PostCard } from '@/src/components/PostCard'
import { Screen } from '@/src/components/Screen'
import type { DiscoveryMode, ForumBoard, TrendingTopic } from '@/src/types/forum'
import type { PostSummary } from '@/src/types/post'
import { useAppTheme } from '@/src/theme'

const modeOptions: { key: DiscoveryMode; label: string }[] = [
  { key: 'recommend', label: '推荐' },
  { key: 'latest', label: '最新' },
  { key: 'hot', label: '热门' },
]

function normalizePost(post: PostSummary) {
  return { ...post, content: post.content || post.contentPreview || '' }
}

function ChoiceChip({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  const theme = useAppTheme()
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.chip, { borderColor: active ? theme.colors.accent : theme.colors.border, backgroundColor: active ? theme.colors.accentSoft : theme.colors.surface }]}>
      <Text style={[styles.chipText, { color: active ? theme.colors.accent : theme.colors.textMuted }]}>{label}</Text>
    </Pressable>
  )
}

export default function SquareScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, signOut } = useAuth()
  const [posts, setPosts] = useState<PostSummary[]>([])
  const [boards, setBoards] = useState<ForumBoard[]>([])
  const [trendingTopics, setTrendingTopics] = useState<TrendingTopic[]>([])
  const [selectedBoard, setSelectedBoard] = useState('all')
  const [mode, setMode] = useState<DiscoveryMode>('recommend')
  const [cursor, setCursor] = useState<string | null>(null)
  const [feedSeed, setFeedSeed] = useState<string | null>(null)
  const [seenPostIds, setSeenPostIds] = useState<string[]>([])
  const [seenAuthorIds, setSeenAuthorIds] = useState<string[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const loadFeed = useCallback(async (reset: boolean) => {
    if (reset) setRefreshing(true)
    else setLoading(true)
    setErrorMessage(null)
    try {
      const response = await forumApi.discover({
        mode,
        board: selectedBoard === 'all' ? undefined : selectedBoard,
        limit: 12,
        cursor: reset ? null : cursor,
        feedSeed: reset ? null : feedSeed,
        seenPostIds: reset ? [] : seenPostIds,
        seenAuthorIds: reset ? [] : seenAuthorIds,
      })
      const nextPosts = response.posts.map(normalizePost)
      setBoards(response.boards)
      setTrendingTopics(response.trendingTopics || [])
      setPosts((current) => reset ? nextPosts : [...current, ...nextPosts.filter((post) => !current.some((item) => item.id === post.id))])
      setCursor(response.nextCursor)
      setFeedSeed(response.feedSeed)
      setHasMore(response.hasMore)
      setSeenPostIds((current) => [...new Set([...current, ...nextPosts.map((post) => post.id)])].slice(-500))
      setSeenAuthorIds((current) => [...new Set([...current, ...nextPosts.map((post) => post.author.id)])].slice(-500))
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await signOut()
        return
      }
      setErrorMessage(error instanceof ApiError ? error.message : '广场暂时无法加载')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [cursor, feedSeed, mode, selectedBoard, seenAuthorIds, seenPostIds, signOut])

  useEffect(() => {
    if (status !== 'authenticated') return
    setPosts([])
    setCursor(null)
    setFeedSeed(null)
    setSeenPostIds([])
    setSeenAuthorIds([])
    void loadFeed(true)
  // Reset only when the selected feed changes. loadFeed also depends on the
  // current cursor, so including it here would restart the feed after every
  // successful page append.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, selectedBoard, status])

  if (status !== 'authenticated') {
    return <Screen><ErrorView title="需要登录" message="登录后即可查看广场内容。" /></Screen>
  }

  const listHeader = (
    <View>
      <View style={styles.header}>
        <View style={styles.titleRow}><View><Text style={[styles.title, { color: theme.colors.text }]}>E院广场</Text><Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>发现 E 院里的新动态</Text></View><View style={styles.headerActions}><Pressable onPress={() => router.push('/checkin')}><Text style={[styles.headerAction, { color: theme.colors.accent }]}>挂号</Text></Pressable><Pressable onPress={() => router.push('/entertainment')}><Text style={[styles.headerAction, { color: theme.colors.accent }]}>娱乐</Text></Pressable><Pressable onPress={() => router.push('/search')}><Text style={[styles.headerAction, { color: theme.colors.accent }]}>搜索</Text></Pressable><Pressable onPress={() => router.push('/create-post')}><Text style={[styles.headerAction, { color: theme.colors.accent }]}>发帖</Text></Pressable></View></View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        <ChoiceChip active={selectedBoard === 'all'} label="全部" onPress={() => setSelectedBoard('all')} />
        {boards.map((board) => <ChoiceChip key={board.id} active={selectedBoard === board.slug} label={board.name} onPress={() => setSelectedBoard(board.slug)} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {modeOptions.map((option) => <ChoiceChip key={option.key} active={mode === option.key} label={option.label} onPress={() => setMode(option.key)} />)}
      </ScrollView>
      {trendingTopics.length ? (
        <View style={styles.trendingBlock}>
          <View style={styles.trendingHeader}><Text style={[styles.sectionLabel, { color: theme.colors.textMuted }]}>正在讨论</Text><Pressable onPress={() => router.push('/topic/index')}><Text style={[styles.topicLink, { color: theme.colors.accent }]}>全部话题</Text></Pressable></View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topicRow}>
            {trendingTopics.map((topic) => (
              <Pressable key={topic.id} onPress={() => router.push({ pathname: '/topic/[topicId]', params: { topicId: topic.id } })}>
                <Text style={[styles.topicLink, { color: theme.colors.accent }]}>#{topic.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  )

  return (
    <Screen edges={['top']}>
      <FlatList
        contentContainerStyle={posts.length === 0 ? styles.emptyList : styles.list}
        data={posts}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.emptySpinner} /> : errorMessage ? <ErrorView message={errorMessage} onRetry={() => void loadFeed(true)} /> : <EmptyView message="还没有公开帖子" />}
        ListFooterComponent={loading && posts.length > 0 ? <ActivityIndicator color={theme.colors.accent} style={styles.footer} /> : null}
        onEndReached={() => { if (hasMore && !loading) void loadFeed(false) }}
        onEndReachedThreshold={0.45}
        onRefresh={() => void loadFeed(true)}
        refreshing={refreshing}
        renderItem={({ item }) => <PostCard onPress={() => router.push({ pathname: '/post/[postId]', params: { postId: item.id } })} post={item} />}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  list: { paddingBottom: 24 },
  emptyList: { flexGrow: 1, paddingBottom: 24 },
  header: { paddingHorizontal: 16, paddingTop: 22, paddingBottom: 10 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  headerActions: { flexDirection: 'row', gap: 12, paddingTop: 5 },
  headerAction: { fontSize: 14, fontWeight: '700' },
  title: { fontSize: 26, fontWeight: '800' },
  subtitle: { marginTop: 4, fontSize: 13 },
  chipRow: { gap: 8, paddingHorizontal: 16, paddingVertical: 7 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderRadius: 2 },
  chipText: { fontSize: 13, fontWeight: '600' },
  trendingBlock: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  sectionLabel: { fontSize: 12, marginBottom: 6 },
  trendingHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topicRow: { gap: 12 },
  topicLink: { fontSize: 13, fontWeight: '600' },
  footer: { paddingVertical: 18 },
  emptySpinner: { paddingVertical: 28 },
})
