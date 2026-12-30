import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View, type ListRenderItemInfo } from 'react-native'
import { useRouter } from 'expo-router'
import { apiClient, ApiError, getUserFacingErrorMessage } from '@/src/api/client'
import { forumApi } from '@/src/api/forum'
import { getFriendsActivity } from '@/src/api/phase4'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { CategoryTabs } from '@/src/components/CategoryTabs'
import { Divider } from '@/src/components/Divider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { PlazaMasonryFeed, type PlazaMasonryFeedHandle } from '@/src/components/PlazaMasonryFeed'
import type { PlazaDisplayPost } from '@/src/components/PlazaMasonryCard'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { normalizePlazaPost } from '@/src/lib/plaza-card-layout'
import { appendUniquePlazaPosts, mergeRefreshedPlazaPosts } from '@/src/lib/plaza-refresh'
import { appendPlazaPinnedPosts, orderPlazaPinnedPosts, plazaPostPinned, refreshPlazaPinnedPosts } from '@/src/lib/plaza-pinned'
import { profileRouteForUid, formatPublicUid } from '@/src/lib/user-identity'
import { subscribePostLikeSnapshots } from '@/src/lib/post-like-state'
import { subscribePostMutations } from '@/src/lib/post-mutation-events'
import type { DiscoveryMode, ForumBoard, TrendingTopic } from '@/src/types/forum'
import type { PostSummary } from '@/src/types/post'
import { useAppTheme } from '@/src/theme'
import type { PlazaPrimaryMode } from '@/src/components/PlazaPrimaryHeader'

type FriendActivity = {
  id: string
  content: string | null
  type: 'CHECKIN' | 'POST' | 'BADGE'
  moodEmoji: string | null
  moodText: string | null
  targetUrl: string | null
  createdAt: string
  actor: {
    id: string
    uid: number
    nickname: string
    displayName: string
    avatarUrl: string | null
    profile: { avatarUrl: string | null } | null
  }
}

type FriendActivityResponse = {
  activities: FriendActivity[]
  pagination: { page: number; limit: number; total: number; totalPages: number; hasPrevious: boolean; hasNext: boolean }
}

export type PlazaPrimaryFeedPageHandle = {
  scrollToTop: (animated?: boolean) => void
  refresh: () => void
}

type Props = {
  mode: PlazaPrimaryMode
  active: boolean
  onOpenPost: (post: PlazaDisplayPost) => void
  onLikePost: (post: PlazaDisplayPost) => void
  likePendingIds: Set<string>
  likeError: string | null
}

function normalizePost(post: PostSummary): PlazaDisplayPost {
  return normalizePlazaPost(post)
}

function safeFriendActivity(value: unknown): FriendActivityResponse {
  if (!value || typeof value !== 'object') throw new Error('好友动态暂时无法加载')
  const row = value as Record<string, unknown>
  if (!Array.isArray(row.activities) || !row.pagination || typeof row.pagination !== 'object') throw new Error('好友动态暂时无法加载')
  const pagination = row.pagination as Record<string, unknown>
  const activities = row.activities.flatMap((raw): FriendActivity[] => {
    if (!raw || typeof raw !== 'object') return []
    const item = raw as Record<string, unknown>
    const actor = item.actor && typeof item.actor === 'object' ? item.actor as Record<string, unknown> : null
    if (!actor || typeof item.id !== 'string' || typeof actor.id !== 'string' || typeof actor.uid !== 'number' || !Number.isSafeInteger(actor.uid)) return []
    const profile = actor.profile && typeof actor.profile === 'object' ? actor.profile as Record<string, unknown> : null
    const type = item.type === 'CHECKIN' || item.type === 'POST' || item.type === 'BADGE' ? item.type : null
    if (!type) return []
    return [{
      id: item.id,
      content: typeof item.content === 'string' ? item.content : null,
      type,
      moodEmoji: typeof item.moodEmoji === 'string' ? item.moodEmoji : null,
      moodText: typeof item.moodText === 'string' ? item.moodText : null,
      targetUrl: typeof item.targetUrl === 'string' ? item.targetUrl : null,
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : '',
      actor: {
        id: actor.id,
        uid: actor.uid,
        nickname: typeof actor.nickname === 'string' ? actor.nickname : '',
        displayName: typeof actor.displayName === 'string' ? actor.displayName : (typeof actor.nickname === 'string' ? actor.nickname : ''),
        avatarUrl: typeof actor.avatarUrl === 'string' ? actor.avatarUrl : null,
        profile: profile ? { avatarUrl: typeof profile.avatarUrl === 'string' ? profile.avatarUrl : null } : null,
      },
    }]
  })
  return {
    activities,
    pagination: {
      page: typeof pagination.page === 'number' ? pagination.page : 1,
      limit: typeof pagination.limit === 'number' ? pagination.limit : 20,
      total: typeof pagination.total === 'number' ? pagination.total : activities.length,
      totalPages: typeof pagination.totalPages === 'number' ? pagination.totalPages : 1,
      hasPrevious: pagination.hasPrevious === true,
      hasNext: pagination.hasNext === true,
    },
  }
}

function safeActivityRoute(targetUrl: string | null, uid: number) {
  const profile = profileRouteForUid(uid)
  if (targetUrl) {
    const postMatch = targetUrl.match(/^\/posts\/([A-Za-z0-9_-]{1,128})\/?(?:\?.*)?$/)
    if (postMatch) return postDetailRoute(postMatch[1], uid)
    const profileMatch = targetUrl.match(/^\/user\/(\d{1,15})\/?(?:\?.*)?$/)
    if (profileMatch) {
      const profileRoute = profileRouteForUid(Number(profileMatch[1]))
      if (profileRoute) return profileRoute
    }
  }
  return profile
}

function FriendActivityRow({ item, onPress }: { item: FriendActivity; onPress: () => void }) {
  const theme = useAppTheme()
  const kind = item.type === 'CHECKIN' ? `${item.moodEmoji || '✚'} ${item.moodText || '今日挂号'}` : item.type === 'BADGE' ? '🎖 获得勋章' : '✎ 最近发帖'
  const createdAt = item.createdAt ? new Date(item.createdAt).toLocaleString('zh-CN') : ''
  return <Pressable accessibilityRole="button" accessibilityLabel={`查看${item.actor.displayName}的动态`} onPress={onPress} style={[styles.friendRow, { borderBottomColor: theme.colors.border }]}>
    <Avatar uid={item.actor.uid} label={item.actor.displayName} uri={item.actor.profile?.avatarUrl || item.actor.avatarUrl} size={42} />
    <View style={styles.friendBody}>
      <View style={styles.friendTitleRow}>
        <Text numberOfLines={1} style={[styles.friendName, { color: theme.colors.text }]}>{item.actor.displayName}</Text>
        <Text style={[styles.friendUid, { color: theme.colors.textMuted }]}>UID {formatPublicUid(item.actor.uid)}</Text>
      </View>
      <Text style={[styles.friendKind, { color: theme.colors.accent }]}>{kind}</Text>
      {item.content ? <Text numberOfLines={3} style={[styles.friendContent, { color: theme.colors.textMuted }]}>{item.content}</Text> : null}
      {createdAt ? <Text style={[styles.friendDate, { color: theme.colors.textMuted }]}>{createdAt}</Text> : null}
    </View>
  </Pressable>
}

export const PlazaPrimaryFeedPage = forwardRef<PlazaPrimaryFeedPageHandle, Props>(function PlazaPrimaryFeedPage({ mode, active, onOpenPost, onLikePost, likePendingIds, likeError }, ref) {
  const theme = useAppTheme()
  const router = useRouter()
  const { status } = useAuth()
  const postFeedRef = useRef<PlazaMasonryFeedHandle>(null)
  const friendFeedRef = useRef<FlatList<FriendActivity>>(null)
  const requestSequence = useRef(0)
  const hasStartedInitialLoad = useRef(false)
  const refreshInFlight = useRef(false)
  const paginationInFlight = useRef(false)
  const [posts, setPosts] = useState<PlazaDisplayPost[]>([])
  const [friends, setFriends] = useState<FriendActivity[]>([])
  const [boards, setBoards] = useState<ForumBoard[]>([])
  const [trendingTopics, setTrendingTopics] = useState<TrendingTopic[]>([])
  const [selectedBoard, setSelectedBoard] = useState('all')
  const [cursor, setCursor] = useState<string | null>(null)
  const [feedSeed, setFeedSeed] = useState<string | null>(null)
  const [seenPostIds, setSeenPostIds] = useState<string[]>([])
  const [seenAuthorIds, setSeenAuthorIds] = useState<string[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [friendPage, setFriendPage] = useState(1)
  const [friendTotalPages, setFriendTotalPages] = useState(1)
  const [initialLoading, setInitialLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const discoveryMode: DiscoveryMode = mode === 'latest' ? 'latest' : 'recommend'
  const hasLoadedPins = posts.some(plazaPostPinned)

  const load = useCallback(async (kind: 'initial' | 'refresh' | 'more') => {
    const reset = kind !== 'more'
    if (kind === 'refresh' && refreshInFlight.current) return
    if (kind === 'more' && (paginationInFlight.current || refreshInFlight.current || (mode === 'friends' ? friendPage >= friendTotalPages : !hasMore))) return
    const sequence = ++requestSequence.current
    if (kind === 'initial') setInitialLoading(true)
    if (kind === 'refresh') { refreshInFlight.current = true; setRefreshing(true); setLoadingMore(false); setInitialLoading(false) }
    if (kind === 'more') { paginationInFlight.current = true; setLoadingMore(true) }
    setErrorMessage(null)
    try {
      if (mode === 'friends') {
        const page = reset ? 1 : friendPage + 1
        const response = safeFriendActivity(await getFriendsActivity(page, 20))
        if (sequence !== requestSequence.current) return
        setFriends((current) => kind === 'refresh' ? mergeRefreshedPlazaPosts(current, response.activities) : appendUniquePlazaPosts(reset ? [] : current, response.activities))
        if (kind !== 'refresh' || friends.length === 0) setFriendPage(response.pagination.page)
        setFriendTotalPages(response.pagination.totalPages)
        return
      }
      const response = await forumApi.discover({
        mode: discoveryMode,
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
      if (posts.length && (kind === 'refresh' || (kind === 'more' && (hasLoadedPins || nextPosts.some(plazaPostPinned))))) postFeedRef.current?.preserveVisiblePosition()
      setPosts((current) => kind === 'refresh' ? refreshPlazaPinnedPosts(current, nextPosts, response.hasMore) : appendPlazaPinnedPosts(reset ? [] : current, nextPosts))
      if (kind !== 'refresh' || posts.length === 0) {
        setCursor(response.nextCursor)
        setFeedSeed(response.feedSeed)
        setHasMore(response.hasMore)
      }
      setSeenPostIds((current) => [...new Set([...(kind === 'initial' ? [] : current), ...nextPosts.map((post) => post.id)])].slice(-500))
      setSeenAuthorIds((current) => [...new Set([...(kind === 'initial' ? [] : current), ...nextPosts.map((post) => post.author.id)])].slice(-500))
    } catch (error) {
      if (sequence !== requestSequence.current) return
      const fallback = mode === 'friends' ? '好友动态暂时无法加载，请稍后重试。' : '广场暂时无法加载，请稍后重试。'
      const requestUnauthorized = error instanceof ApiError
        && error.status === 401
        && status === 'authenticated'
        && Boolean(apiClient.getAccessToken())
      setErrorMessage(requestUnauthorized ? fallback : getUserFacingErrorMessage(error, fallback))
    } finally {
      if (kind === 'refresh') refreshInFlight.current = false
      if (kind === 'more') paginationInFlight.current = false
      if (sequence === requestSequence.current) {
        if (kind === 'initial') setInitialLoading(false)
        if (kind === 'refresh') setRefreshing(false)
        if (kind === 'more') setLoadingMore(false)
      }
    }
  }, [cursor, discoveryMode, feedSeed, friendPage, friendTotalPages, friends.length, hasLoadedPins, hasMore, mode, posts.length, seenAuthorIds, seenPostIds, selectedBoard, status])

  useEffect(() => {
    if (!active || status !== 'authenticated' || hasStartedInitialLoad.current) return
    hasStartedInitialLoad.current = true
    void load('initial')
  }, [active, load, status])

  useEffect(() => subscribePostLikeSnapshots((postId, snapshot) => {
    setPosts((current) => current.map((item) => item.id === postId ? { ...item, ...snapshot } : item))
  }), [])
  useEffect(() => subscribePostMutations((event) => {
    setPosts((current) => event.type === 'deleted'
      ? current.filter((item) => item.id !== event.postId)
      : orderPlazaPinnedPosts(current.map((item) => item.id === event.postId ? { ...item, ...event.patch } : item)))
    if (mode !== 'friends' && event.type === 'updated' && event.patch.isPinned !== undefined) void load('refresh')
  }), [load, mode])

  useImperativeHandle(ref, () => ({
    scrollToTop: (animated = true) => mode === 'friends'
      ? friendFeedRef.current?.scrollToOffset({ offset: 0, animated })
      : postFeedRef.current?.scrollToTop(animated),
    refresh: () => { void load('refresh') },
  }), [load, mode])

  const selectBoard = useCallback((boardKey: string) => {
    if (boardKey === selectedBoard) return
    requestSequence.current += 1
    setSelectedBoard(boardKey)
    setPosts([])
    setCursor(null)
    setFeedSeed(null)
    setSeenPostIds([])
    setSeenAuthorIds([])
    setHasMore(false)
    setInitialLoading(true)
    postFeedRef.current?.scrollToTop(false)
  }, [selectedBoard])
  useEffect(() => {
    if (mode === 'friends' || !active || status !== 'authenticated' || !initialLoading || posts.length) return
    void load('initial')
    // Feed selection resets are intentionally keyed to the selected board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBoard])

  const onRefresh = useCallback(() => { void load('refresh') }, [load])
  const onRetry = useCallback(() => { void load('initial') }, [load])
  const onLoadMore = useCallback(() => { void load('more') }, [load])
  const listHeader = useMemo(() => <>
    {likeError ? <Text accessibilityRole="alert" style={[styles.likeError, { color: theme.colors.danger }]}>{likeError}</Text> : null}
    <CategoryTabs testID={`plaza-board-tabs-${mode}`} items={[{ key: 'all', label: '全部' }, ...boards.map((board) => ({ key: board.slug, label: board.name }))]} selectedKey={selectedBoard} onSelect={selectBoard} />
    <Divider />
    {trendingTopics.length ? <View style={styles.trendingRow}>
      <Text style={[styles.trendingLabel, { color: theme.colors.textMuted }]}>话题</Text>
      <View style={styles.topicWrap}>
        {trendingTopics.slice(0, 6).map((topic) => <Pressable key={topic.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/topic/[topicId]', params: { topicId: topic.id } })}>
          <Text numberOfLines={1} style={[styles.topic, { color: theme.colors.textMuted }]}>#{topic.name}</Text>
        </Pressable>)}
        <Pressable accessibilityRole="button" onPress={() => router.push('/topic/index')}><Text style={[styles.allTopics, { color: theme.colors.accent }]}>全部</Text></Pressable>
      </View>
    </View> : null}
  </>, [boards, likeError, mode, router, selectBoard, selectedBoard, theme.colors.accent, theme.colors.danger, theme.colors.textMuted, trendingTopics])

  const postsEmpty = initialLoading
    ? <View style={styles.feedState}><ActivityIndicator color={theme.colors.accent} /></View>
    : errorMessage
      ? <View style={styles.feedState}><ErrorView message={errorMessage} onRetry={onRetry} /></View>
      : <View style={styles.feedState}><EmptyView message="还没有公开帖子" /></View>
  const friendsEmpty = initialLoading
    ? <View style={styles.feedState}><ActivityIndicator color={theme.colors.accent} /></View>
    : errorMessage
      ? <View style={styles.feedState}><ErrorView message={errorMessage} onRetry={onRetry} /></View>
      : <View style={styles.feedState}><EmptyView message="最近没有好友动态" /></View>
  const renderFriend = useCallback(({ item }: ListRenderItemInfo<FriendActivity>) => <FriendActivityRow item={item} onPress={() => {
    const route = safeActivityRoute(item.targetUrl, item.actor.uid)
    if (route) router.push(route)
  }} />, [router])

  if (mode === 'friends') {
    return <FlatList
      ref={friendFeedRef}
      testID="plaza-friends-feed"
      data={friends}
      renderItem={renderFriend}
      keyExtractor={(item) => item.id}
      refreshing={refreshing}
      onRefresh={onRefresh}
      onEndReached={onLoadMore}
      onEndReachedThreshold={0.6}
      maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
      nestedScrollEnabled
      ListEmptyComponent={friendsEmpty}
      ListFooterComponent={loadingMore ? <View style={styles.footer}><ActivityIndicator color={theme.colors.accent} /></View> : null}
      contentContainerStyle={styles.friendsContent}
      showsVerticalScrollIndicator={false}
    />
  }

  return <PlazaMasonryFeed
    ref={postFeedRef}
    posts={posts}
    refreshing={refreshing}
    onRefresh={onRefresh}
    onLoadMore={onLoadMore}
    hasMore={hasMore}
    loadingMore={loadingMore}
    feedKey={`${mode}:${discoveryMode}:${selectedBoard}`}
    onOpenPost={onOpenPost}
    onLikePost={onLikePost}
    likePendingIds={likePendingIds}
    listHeaderComponent={listHeader}
    listEmptyComponent={postsEmpty}
  />
})

const styles = StyleSheet.create({
  feedState: { alignItems: 'center', paddingHorizontal: 16, paddingTop: 24, paddingBottom: 18 },
  footer: { height: 56, alignItems: 'center', justifyContent: 'center' },
  friendsContent: { paddingBottom: 18 },
  friendRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingVertical: 14 },
  friendBody: { flex: 1, minWidth: 0, gap: 4 },
  friendTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  friendName: { flexShrink: 1, fontSize: 14, fontWeight: '700' },
  friendUid: { fontSize: 11 },
  friendKind: { fontSize: 12, fontWeight: '600' },
  friendContent: { fontSize: 13, lineHeight: 20 },
  friendDate: { fontSize: 11, marginTop: 2 },
  likeError: { paddingHorizontal: 16, paddingVertical: 6, fontSize: 12 },
  trendingRow: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  trendingLabel: { fontSize: 11, fontWeight: '600' },
  topicWrap: { flex: 1, flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', gap: 16, overflow: 'hidden' },
  topic: { maxWidth: 112, fontSize: 11 },
  allTopics: { fontSize: 11, fontWeight: '600' },
})
