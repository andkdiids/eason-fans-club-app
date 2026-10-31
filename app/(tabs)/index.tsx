import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { ApiError, getUserFacingErrorMessage, apiClient } from '@/src/api/client'
import { forumApi } from '@/src/api/forum'
import { repliesApi } from '@/src/api/replies'
import { useAuth } from '@/src/auth/AuthProvider'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { CategoryTabs } from '@/src/components/CategoryTabs'
import { Divider } from '@/src/components/Divider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { PlazaMasonryFeed } from '@/src/components/PlazaMasonryFeed'
import type { PlazaMasonryFeedHandle } from '@/src/components/PlazaMasonryFeed'
import type { PlazaDisplayPost } from '@/src/components/PlazaMasonryCard'
import { PlazaPrimaryHeader, type PlazaPrimaryMode } from '@/src/components/PlazaPrimaryHeader'
import { Screen } from '@/src/components/Screen'
import { useTabInteraction } from '@/src/components/TabInteractionContext'
import { confirmPostLikeSnapshot, PostLikeMutationGuard, publishPostLikeSnapshot, subscribePostLikeSnapshots, togglePostLikeSnapshot } from '@/src/lib/post-like-state'
import { postLikeErrorMessage } from '@/src/lib/post-like-error'
import { subscribePostMutations } from '@/src/lib/post-mutation-events'
import { normalizePlazaPost } from '@/src/lib/plaza-card-layout'
import { getPlazaSwipeTarget } from '@/src/lib/plaza-primary-swipe'
import { useReduceMotion } from '@/src/lib/use-reduce-motion'
import type { DiscoveryMode, ForumBoard, TrendingTopic } from '@/src/types/forum'
import type { PostSummary } from '@/src/types/post'
import { useAppTheme } from '@/src/theme'

function normalizePost(post: PostSummary): PlazaDisplayPost {
  return normalizePlazaPost(post)
}

type PlazaFeedSnapshot = {
  posts: PlazaDisplayPost[]
  cursor: string | null
  feedSeed: string | null
  seenPostIds: string[]
  seenAuthorIds: string[]
  hasMore: boolean
  scrollOffset: number
}

export default function SquareScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, signOut } = useAuth()
  const { register } = useTabInteraction()
  const reduceMotion = useReduceMotion()
  const feedRef = useRef<PlazaMasonryFeedHandle>(null)
  const feedSnapshots = useRef<Partial<Record<PlazaPrimaryMode, PlazaFeedSnapshot>>>({})
  const scrollOffset = useRef(0)
  const [posts, setPosts] = useState<PlazaDisplayPost[]>([])
  const [boards, setBoards] = useState<ForumBoard[]>([])
  const [trendingTopics, setTrendingTopics] = useState<TrendingTopic[]>([])
  const [selectedBoard, setSelectedBoard] = useState('all')
  const [primaryMode, setPrimaryMode] = useState<PlazaPrimaryMode>('recommend')
  const [restoreScrollOffset, setRestoreScrollOffset] = useState(0)
  const [cursor, setCursor] = useState<string | null>(null)
  const [feedSeed, setFeedSeed] = useState<string | null>(null)
  const [seenPostIds, setSeenPostIds] = useState<string[]>([])
  const [seenAuthorIds, setSeenAuthorIds] = useState<string[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [likeError, setLikeError] = useState<string | null>(null)
  const [likePendingIds, setLikePendingIds] = useState<Set<string>>(() => new Set())
  const likeMutationGuard = useRef(new PostLikeMutationGuard())
  const requestSequence = useRef(0)
  const refreshInFlight = useRef(false)
  const paginationInFlight = useRef(false)
  const mode: DiscoveryMode = primaryMode === 'latest' ? 'latest' : 'recommend'

  const loadFeed = useCallback(async (kind: 'initial' | 'refresh' | 'more') => {
    if (primaryMode === 'friends') {
      setInitialLoading(false)
      setRefreshing(false)
      setLoadingMore(false)
      return
    }
    const reset = kind !== 'more'
    if (kind === 'refresh' && refreshInFlight.current) return
    if (kind === 'more' && (paginationInFlight.current || refreshInFlight.current || !hasMore)) return
    const sequence = ++requestSequence.current
    if (kind === 'initial') {
      setInitialLoading(true)
      setRefreshing(false)
      setLoadingMore(false)
    } else if (kind === 'refresh') {
      refreshInFlight.current = true
      setInitialLoading(false)
      setLoadingMore(false)
      setRefreshing(true)
    } else {
      paginationInFlight.current = true
      setLoadingMore(true)
    }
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
      if (sequence !== requestSequence.current) return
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
      if (sequence !== requestSequence.current) return
      if (error instanceof ApiError && error.status === 401) {
        await signOut()
        return
      }
      setErrorMessage(getUserFacingErrorMessage(error, '广场暂时无法加载'))
    } finally {
      if (kind === 'refresh') refreshInFlight.current = false
      if (kind === 'more') paginationInFlight.current = false
      if (sequence === requestSequence.current) {
        if (kind === 'initial') setInitialLoading(false)
        if (kind === 'refresh') setRefreshing(false)
        if (kind === 'more') setLoadingMore(false)
      }
    }
  }, [cursor, feedSeed, hasMore, mode, primaryMode, selectedBoard, seenAuthorIds, seenPostIds, signOut])

  useEffect(() => {
    if (status !== 'authenticated') return
    requestSequence.current += 1
    const cached = selectedBoard === 'all' ? feedSnapshots.current[primaryMode] : undefined
    if (cached) {
      setPosts(cached.posts)
      setCursor(cached.cursor)
      setFeedSeed(cached.feedSeed)
      setSeenPostIds(cached.seenPostIds)
      setSeenAuthorIds(cached.seenAuthorIds)
      setHasMore(cached.hasMore)
      setInitialLoading(false)
      setRefreshing(false)
      setLoadingMore(false)
      setErrorMessage(null)
      scrollOffset.current = cached.scrollOffset
      return
    }
    setPosts([])
    setCursor(null)
    setFeedSeed(null)
    setSeenPostIds([])
    setSeenAuthorIds([])
    if (primaryMode === 'friends') {
      setInitialLoading(false)
      setRefreshing(false)
      setLoadingMore(false)
      return
    }
    void loadFeed('initial')
    // Reset only when the selected feed changes; pagination state is intentionally not a reset dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryMode, mode, selectedBoard, status])

  const onOpenPost = useCallback((post: PlazaDisplayPost) => {
    router.push(postDetailRoute(post.id, post.author.uid))
  }, [router])
  const onRefresh = useCallback(() => { void loadFeed('refresh') }, [loadFeed])
  const onLoadMore = useCallback(() => { void loadFeed('more') }, [loadFeed])
  const onRetry = useCallback(() => { void loadFeed('initial') }, [loadFeed])
  const selectBoard = useCallback((boardKey: string) => {
    setSelectedBoard(boardKey)
    setRestoreScrollOffset(0)
    feedRef.current?.scrollToTop(!reduceMotion)
  }, [reduceMotion])
  const selectPrimaryMode = useCallback((nextMode: PlazaPrimaryMode) => {
    if (nextMode === primaryMode) return
    if (!initialLoading && selectedBoard === 'all') {
      feedSnapshots.current[primaryMode] = {
        posts,
        cursor,
        feedSeed,
        seenPostIds,
        seenAuthorIds,
        hasMore,
        scrollOffset: scrollOffset.current,
      }
    } else if (selectedBoard !== 'all') {
      delete feedSnapshots.current[primaryMode]
    }
    setSelectedBoard('all')
    setPrimaryMode(nextMode)
    const cached = feedSnapshots.current[nextMode]
    if (cached) {
      setPosts(cached.posts)
      setCursor(cached.cursor)
      setFeedSeed(cached.feedSeed)
      setSeenPostIds(cached.seenPostIds)
      setSeenAuthorIds(cached.seenAuthorIds)
      setHasMore(cached.hasMore)
      setInitialLoading(false)
      scrollOffset.current = cached.scrollOffset
      setRestoreScrollOffset(cached.scrollOffset)
    } else {
      setPosts([])
      setCursor(null)
      setFeedSeed(null)
      setSeenPostIds([])
      setSeenAuthorIds([])
      setHasMore(false)
      setInitialLoading(nextMode !== 'friends')
      scrollOffset.current = 0
      setRestoreScrollOffset(0)
    }
    if (!cached) feedRef.current?.scrollToTop(!reduceMotion)
  }, [cursor, feedSeed, hasMore, initialLoading, posts, primaryMode, reduceMotion, seenAuthorIds, seenPostIds, selectedBoard])
  const onFeedScrollPositionChange = useCallback((offset: number) => {
    scrollOffset.current = offset
  }, [])
  const onSwipeMode = useCallback((translationX: number, velocityX: number) => {
    const nextMode = getPlazaSwipeTarget(primaryMode, translationX, velocityX)
    if (nextMode) selectPrimaryMode(nextMode)
  }, [primaryMode, selectPrimaryMode])
  const primarySwipe = useMemo(() => Gesture.Pan()
    .activeOffsetX([-24, 24])
    .failOffsetY([-12, 12])
    .runOnJS(true)
    // This is a JS-thread gesture event callback. It runs only after a completed pan, not while rendering.
    // eslint-disable-next-line react-hooks/refs
    .onEnd((event, success) => {
      if (success) onSwipeMode(event.translationX, event.velocityX)
    }), [onSwipeMode])
  const onLikePost = useCallback(async (post: PlazaDisplayPost) => {
    if (!likeMutationGuard.current.begin(post.id)) return
    const before = { likedByMe: Boolean(post.likedByMe), likeCount: post.likeCount }
    const optimistic = togglePostLikeSnapshot(before)
    setLikePendingIds((current) => new Set(current).add(post.id))
    setLikeError(null)
    setPosts((current) => current.map((item) => item.id === post.id ? { ...item, ...optimistic } : item))
    publishPostLikeSnapshot(post.id, optimistic)
    try {
      const response = optimistic.likedByMe ? await repliesApi.likePost(post.id) : await repliesApi.unlikePost(post.id)
      const confirmed = confirmPostLikeSnapshot(response)
      setPosts((current) => current.map((item) => item.id === post.id ? { ...item, ...confirmed } : item))
      publishPostLikeSnapshot(post.id, confirmed)
    } catch (error) {
      setPosts((current) => current.map((item) => item.id === post.id ? { ...item, ...before } : item))
      publishPostLikeSnapshot(post.id, before)
      setLikeError(postLikeErrorMessage(error, status === 'authenticated', Boolean(apiClient.getAccessToken())))
    } finally {
      likeMutationGuard.current.end(post.id)
      setLikePendingIds((current) => {
        const next = new Set(current)
        next.delete(post.id)
        return next
      })
    }
  }, [status])

  useEffect(() => subscribePostLikeSnapshots((postId, snapshot) => {
    setPosts((current) => current.map((item) => item.id === postId ? { ...item, ...snapshot } : item))
  }), [])
  useEffect(() => subscribePostMutations((event) => {
    setPosts((current) => event.type === 'deleted'
      ? current.filter((item) => item.id !== event.postId)
      : current.map((item) => item.id === event.postId ? { ...item, ...event.patch } : item))
    if (event.type === 'updated' && event.patch.isPinned !== undefined) void loadFeed('refresh')
  }), [loadFeed])
  const scrollToTop = useCallback(() => feedRef.current?.scrollToTop(!reduceMotion), [reduceMotion])
  const refreshAndScroll = useCallback(() => {
    feedRef.current?.scrollToTop(!reduceMotion)
    onRefresh()
  }, [onRefresh, reduceMotion])
  const tabHandlers = useMemo(() => ({ reselect: scrollToTop, doublePress: refreshAndScroll }), [refreshAndScroll, scrollToTop])
  useEffect(() => register('index', tabHandlers), [register, tabHandlers])

  if (status !== 'authenticated') {
    return <Screen><ErrorView title="需要登录" message="登录后即可查看广场内容。" /></Screen>
  }

  const boardItems = [{ key: 'all', label: '全部' }, ...boards.map((board) => ({ key: board.slug, label: board.name }))]
  const listHeader = <>
    {likeError ? <Text accessibilityRole="alert" style={[styles.likeError, { color: theme.colors.danger }]}>{likeError}</Text> : null}
    <>
      <CategoryTabs testID="plaza-board-tabs" items={boardItems} selectedKey={selectedBoard} onSelect={selectBoard} />
      <Divider />
    </>
    {primaryMode !== 'friends' && trendingTopics.length ? <View style={styles.trendingRow}>
      <Text style={[styles.trendingLabel, { color: theme.colors.textMuted }]}>话题</Text>
      <ScrollView horizontal style={styles.topicScroll} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topicRow}>
        {trendingTopics.map((topic) => <Pressable key={topic.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/topic/[topicId]', params: { topicId: topic.id } })}>
          <Text numberOfLines={1} style={[styles.topic, { color: theme.colors.textMuted }]}>#{topic.name}</Text>
        </Pressable>)}
        <Pressable accessibilityRole="button" onPress={() => router.push('/topic/index')}>
          <Text style={[styles.allTopics, { color: theme.colors.accent }]}>全部</Text>
        </Pressable>
      </ScrollView>
    </View> : null}
  </>
  const listEmpty = primaryMode === 'friends'
    ? <View testID="plaza-friends-feed-gap" style={styles.feedState}><EmptyView message="好友动态暂不可用，当前没有可复用的好友帖子数据源。" /></View>
    : initialLoading
    ? <View style={styles.feedState}><ActivityIndicator color={theme.colors.accent} /></View>
    : errorMessage
      ? <View style={styles.feedState}><ErrorView message={errorMessage} onRetry={onRetry} /></View>
      : <View style={styles.feedState}><EmptyView message="还没有公开帖子" /></View>

  return <Screen edges={['top']}>
    <View style={styles.page}>
      <PlazaPrimaryHeader mode={primaryMode} onModeChange={selectPrimaryMode} onScrollToTop={scrollToTop} />
      <Divider />
      <GestureDetector gesture={primarySwipe}>
        <View style={styles.feedGestureArea} testID="plaza-horizontal-swipe-area">
          <PlazaMasonryFeed
            ref={feedRef}
            posts={posts}
            refreshing={refreshing}
            onRefresh={onRefresh}
            onLoadMore={onLoadMore}
            hasMore={hasMore}
            loadingMore={loadingMore}
            feedKey={`${primaryMode}:${mode}:${selectedBoard}`}
            restoreScrollOffset={restoreScrollOffset}
            onScrollPositionChange={onFeedScrollPositionChange}
            onOpenPost={onOpenPost}
            onLikePost={onLikePost}
            likePendingIds={likePendingIds}
            listHeaderComponent={listHeader}
            listEmptyComponent={listEmpty}
          />
        </View>
      </GestureDetector>
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  feedGestureArea: { flex: 1, minHeight: 0 },
  trendingRow: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingRight: 12 },
  topicScroll: { flexGrow: 0, flexShrink: 1 },
  trendingLabel: { fontSize: 11, fontWeight: '600' },
  topicRow: { alignItems: 'center', gap: 16, paddingRight: 8 },
  topic: { maxWidth: 128, fontSize: 11 },
  allTopics: { fontSize: 11, fontWeight: '600' },
  feedState: { alignItems: 'center', paddingHorizontal: 16, paddingTop: 24, paddingBottom: 18 },
  likeError: { paddingHorizontal: 16, paddingVertical: 6, fontSize: 12 },
})
