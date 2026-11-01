import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useRouter } from 'expo-router'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { ApiError, apiClient } from '@/src/api/client'
import { repliesApi } from '@/src/api/replies'
import { useAuth } from '@/src/auth/AuthProvider'
import { PlazaPrimaryFeedPage, type PlazaPrimaryFeedPageHandle } from '@/src/components/PlazaPrimaryFeedPage'
import type { PlazaDisplayPost } from '@/src/components/PlazaMasonryCard'
import { PlazaPrimaryHeader, type PlazaPrimaryMode } from '@/src/components/PlazaPrimaryHeader'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { useTabInteraction } from '@/src/components/TabInteractionContext'
import { confirmPostLikeSnapshot, PostLikeMutationGuard, publishPostLikeSnapshot, togglePostLikeSnapshot } from '@/src/lib/post-like-state'
import { postLikeErrorMessage } from '@/src/lib/post-like-error'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { plazaPrimaryModeAtIndex, plazaPrimaryPageIndex } from '@/src/lib/plaza-primary-swipe'
import { useReduceMotion } from '@/src/lib/use-reduce-motion'
import { useAppTheme } from '@/src/theme'

const primaryModes: PlazaPrimaryMode[] = ['friends', 'recommend', 'latest']
const HorizontalPager = Animated.createAnimatedComponent(ScrollView)

export default function SquareScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, signOut } = useAuth()
  const { register } = useTabInteraction()
  const reduceMotion = useReduceMotion()
  const { width: windowWidth } = useWindowDimensions()
  const [measuredPagerWidth, setMeasuredPagerWidth] = useState(0)
  const width = measuredPagerWidth || windowWidth
  const pagerRef = useRef<ScrollView>(null)
  const pageRefs = useRef<Partial<Record<PlazaPrimaryMode, PlazaPrimaryFeedPageHandle>>>({})
  const likeMutationGuard = useRef(new PostLikeMutationGuard())
  const pagerProgress = useSharedValue(1)
  const [primaryMode, setPrimaryMode] = useState<PlazaPrimaryMode>('recommend')
  const [likePendingIds, setLikePendingIds] = useState<Set<string>>(() => new Set())
  const [likeError, setLikeError] = useState<string | null>(null)

  const onPagerScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      pagerProgress.value = Math.max(0, Math.min(primaryModes.length - 1, event.contentOffset.x / Math.max(1, width)))
    },
  }, [width])

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      pagerProgress.value = plazaPrimaryPageIndex(primaryMode)
      pagerRef.current?.scrollTo({ x: width * plazaPrimaryPageIndex(primaryMode), y: 0, animated: false })
    })
    return () => cancelAnimationFrame(frame)
  }, [pagerProgress, primaryMode, width])

  const onPagerSettled = useCallback((event: { nativeEvent: { contentOffset: { x: number } } }) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / Math.max(1, width))
    setPrimaryMode(plazaPrimaryModeAtIndex(index))
  }, [width])

  const scrollToTop = useCallback(() => {
    pageRefs.current[primaryMode]?.scrollToTop(!reduceMotion)
  }, [primaryMode, reduceMotion])

  const onModeChange = useCallback((nextMode: PlazaPrimaryMode) => {
    const index = plazaPrimaryPageIndex(nextMode)
    if (nextMode === primaryMode) {
      pageRefs.current[nextMode]?.scrollToTop(!reduceMotion)
      return
    }
    pagerRef.current?.scrollTo({ x: width * index, y: 0, animated: !reduceMotion })
    if (reduceMotion) {
      setPrimaryMode(nextMode)
    }
  }, [primaryMode, reduceMotion, width])

  const onOpenPost = useCallback((post: PlazaDisplayPost) => {
    router.push(postDetailRoute(post.id, post.author.uid))
  }, [router])

  const onLikePost = useCallback(async (post: PlazaDisplayPost) => {
    if (!likeMutationGuard.current.begin(post.id)) return
    const before = { likedByMe: Boolean(post.likedByMe), likeCount: post.likeCount }
    const optimistic = togglePostLikeSnapshot(before)
    setLikePendingIds((current) => new Set(current).add(post.id))
    setLikeError(null)
    publishPostLikeSnapshot(post.id, optimistic)
    try {
      const response = optimistic.likedByMe ? await repliesApi.likePost(post.id) : await repliesApi.unlikePost(post.id)
      publishPostLikeSnapshot(post.id, confirmPostLikeSnapshot(response))
    } catch (error) {
      publishPostLikeSnapshot(post.id, before)
      if (error instanceof ApiError && error.status === 401) await signOut()
      else setLikeError(postLikeErrorMessage(error, status === 'authenticated', Boolean(apiClient.getAccessToken())))
    } finally {
      likeMutationGuard.current.end(post.id)
      setLikePendingIds((current) => {
        const next = new Set(current)
        next.delete(post.id)
        return next
      })
    }
  }, [signOut, status])

  const refreshAndScroll = useCallback(() => {
    pageRefs.current[primaryMode]?.scrollToTop(!reduceMotion)
    pageRefs.current[primaryMode]?.refresh()
  }, [primaryMode, reduceMotion])
  const tabHandlers = useMemo(() => ({ reselect: scrollToTop, doublePress: refreshAndScroll }), [refreshAndScroll, scrollToTop])
  useEffect(() => register('index', tabHandlers), [register, tabHandlers])

  if (status !== 'authenticated') {
    return <Screen><ErrorView title="需要登录" message="登录后即可查看广场内容。" /></Screen>
  }

  return <Screen edges={['top']}>
    <View style={[styles.page, { backgroundColor: theme.colors.background }]}>
      <PlazaPrimaryHeader mode={primaryMode} onModeChange={onModeChange} onScrollToTop={scrollToTop} pagerProgress={pagerProgress} />
      <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
      <HorizontalPager
        ref={pagerRef}
        testID="plaza-primary-pager"
        horizontal
        pagingEnabled
        bounces={false}
        directionalLockEnabled
        nestedScrollEnabled
        decelerationRate="fast"
        scrollEventThrottle={16}
        showsHorizontalScrollIndicator={false}
        overScrollMode="never"
        onScroll={onPagerScroll}
        onMomentumScrollEnd={onPagerSettled}
        onLayout={(event) => {
          const nextWidth = event.nativeEvent.layout.width
          if (nextWidth > 0) setMeasuredPagerWidth((current) => current === nextWidth ? current : nextWidth)
        }}
        style={styles.pager}
        contentContainerStyle={styles.pagerContent}
      >
        {primaryModes.map((mode) => <View key={mode} style={{ width, flex: 1 }}>
          <PlazaPrimaryFeedPage
            ref={(handle) => { pageRefs.current[mode] = handle ?? undefined }}
            mode={mode}
            active={mode === primaryMode}
            onOpenPost={onOpenPost}
            onLikePost={onLikePost}
            likePendingIds={likePendingIds}
            likeError={likeError}
          />
        </View>)}
      </HorizontalPager>
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  page: { flex: 1, minHeight: 0 },
  divider: { height: StyleSheet.hairlineWidth, width: '100%' },
  pager: { flex: 1, minHeight: 0 },
  pagerContent: { flexGrow: 1 },
})
