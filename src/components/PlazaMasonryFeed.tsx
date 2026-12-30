import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View, type LayoutChangeEvent, type ListRenderItemInfo } from 'react-native'
import Animated, { runOnJS, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useAppTheme } from '@/src/theme'
import { spacing } from '@/src/theme/spacing'
import { createMasonryBands, splitMasonryColumns, type MasonryBand, estimateMasonryTextLines } from '@/src/lib/masonry'
import { findMasonryScrollAnchor, resolveMasonryScrollAnchorOffset, type MasonryScrollAnchor } from '@/src/lib/plaza-refresh'
import { PlazaMasonryCard, type PlazaDisplayPost } from '@/src/components/PlazaMasonryCard'
import { stopLiveMedia } from '@/src/components/LiveMedia'
import { PLAZA_NORMAL_MEDIA_ASPECT_RATIO, plazaPostImageAspectRatio, plazaTextCardCopy } from '@/src/lib/plaza-card-layout'
import { orderPlazaPinnedPosts, plazaPinLabel, plazaPinMasonryGroup } from '@/src/lib/plaza-pinned'
import { advancePlazaSecondaryScrollState, type PlazaSecondaryScrollState } from '@/src/lib/plaza-secondary-visibility'

const BAND_HEIGHT = 720
const COLUMN_GAP = spacing.masonryColumnGap
const OUTER_GAP = spacing.masonryOuter
const CARD_GAP = spacing.masonryRowGap
const AnimatedFlatList = Animated.createAnimatedComponent(FlatList<MasonryBand<PlazaDisplayPost>>)

export type PlazaMasonryFeedHandle = { scrollToTop: (animated?: boolean) => void; preserveVisiblePosition: () => void }

type Props = {
  posts: PlazaDisplayPost[]
  refreshing: boolean
  onRefresh: () => void
  onLoadMore: () => void
  hasMore: boolean
  loadingMore: boolean
  feedKey: string
  restoreScrollOffset?: number
  onScrollPositionChange?: (offset: number) => void
  onOpenPost: (post: PlazaDisplayPost) => void
  onLikePost: (post: PlazaDisplayPost) => void
  likePendingIds: Set<string>
  listHeaderComponent?: React.ReactElement | null
  listEmptyComponent?: React.ReactElement | null
}

function postLayoutKey(post: PlazaDisplayPost) {
  return JSON.stringify([post.id, post.title, plazaPinLabel(post), post.contentPreview || post.content || '', post.board?.name || '', post.cover?.width, post.cover?.height, post.cover?.url, post.media?.map((media) => [media.type, media.width, media.height, media.url]), post.contentImages?.[0], post.sticker?.url, post.stickerUrl, post.activity?.type, post.activity?.endsAt, post.activity?.rewardPoints, post.activity?.rewardBadgeCount])
}

function estimatedCardHeight(post: PlazaDisplayPost, columnWidth: number) {
  const textCopy = plazaTextCardCopy(post)
  const hasImage = Boolean(post.cover?.url || post.contentImages?.[0] || post.media?.some((item) => item.type === 'image') || post.sticker?.url || post.stickerUrl)
  const mediaHeight = columnWidth / (hasImage ? plazaPostImageAspectRatio(post) : PLAZA_NORMAL_MEDIA_ASPECT_RATIO)
  const pinLabel = plazaPinLabel(post)
  const pinWidth = pinLabel ? (pinLabel.length * 9 + 14) : 0
  const titleLines = textCopy.title ? estimateMasonryTextLines(textCopy.title, Math.max(1, columnWidth - 18), 14, 2, pinWidth) : pinLabel ? 1 : 0
  const topicActivityHeight = post.activity?.type === 'TOPIC_ACTIVITY' ? 45 : 0
  return mediaHeight + topicActivityHeight + (titleLines ? 8 + titleLines * 19 : 0) + 47
}

const BandCell = memo(function BandCell({
  band,
  viewportWidth,
  onOpenPost,
  onLikePost,
  likePendingIds,
  onMeasured,
}: {
  band: MasonryBand<PlazaDisplayPost>
  viewportWidth: number
  onOpenPost: (post: PlazaDisplayPost) => void
  onLikePost: (post: PlazaDisplayPost) => void
  likePendingIds: Set<string>
  onMeasured: (postId: string, height: number) => void
}) {
  const columnWidth = Math.max(1, (viewportWidth - OUTER_GAP * 2 - COLUMN_GAP) / 2)
  const renderCard = useCallback((post: PlazaDisplayPost, top: number, column: 0 | 1) => (
    <View
      key={post.id}
      testID={`masonry-post-${post.id}`}
      style={[styles.placement, { top, left: OUTER_GAP + column * (columnWidth + COLUMN_GAP), width: columnWidth }]}
    >
      <PlazaMasonryCard
        post={post}
        columnWidth={columnWidth}
        onPress={() => onOpenPost(post)}
        onLike={() => onLikePost(post)}
        likePending={likePendingIds.has(post.id)}
        onLayoutHeight={(height) => onMeasured(postLayoutKey(post), height)}
      />
    </View>
  ), [columnWidth, likePendingIds, onLikePost, onMeasured, onOpenPost])

  return <View style={{ height: band.height, width: viewportWidth }}>
    {band.placements.map((placement) => renderCard(placement.item, placement.top, placement.column))}
  </View>
})

export const PlazaMasonryFeed = forwardRef<PlazaMasonryFeedHandle, Props>(function PlazaMasonryFeed({
  posts,
  refreshing,
  onRefresh,
  onLoadMore,
  hasMore,
  loadingMore,
  feedKey,
  restoreScrollOffset = 0,
  onScrollPositionChange,
  onOpenPost,
  onLikePost,
  likePendingIds,
  listHeaderComponent,
  listEmptyComponent,
}, ref) {
  const theme = useAppTheme()
  const listRef = useRef<FlatList<MasonryBand<PlazaDisplayPost>>>(null)
  const [viewportWidth, setViewportWidth] = useState(0)
  const [measuredHeights, setMeasuredHeights] = useState<Record<string, number>>({})
  const [secondaryHeaderHeight, setSecondaryHeaderHeight] = useState<number | null>(null)
  const [secondaryCollapsed, setSecondaryCollapsed] = useState(false)
  const secondaryProgress = useSharedValue(1)
  const collapseTarget = useSharedValue(0)
  const scrollOffset = useSharedValue(0)
  const pendingAnchorRef = useRef<MasonryScrollAnchor | null>(null)
  const restoredFeedRef = useRef<string | null>(null)
  useEffect(() => {
    setSecondaryCollapsed(false)
    collapseTarget.value = 0
    secondaryProgress.value = withTiming(1, { duration: 120 })
  }, [collapseTarget, feedKey, secondaryProgress])

  const columnWidth = Math.max(1, (viewportWidth - OUTER_GAP * 2 - COLUMN_GAP) / 2)
  const columns = useMemo(() => splitMasonryColumns(
    orderPlazaPinnedPosts(posts),
    (post) => estimatedCardHeight(post, columnWidth),
    CARD_GAP,
    plazaPinMasonryGroup,
  ), [columnWidth, posts])
  const bands = useMemo(() => createMasonryBands(
    columns,
    (post) => measuredHeights[postLayoutKey(post)] || estimatedCardHeight(post, columnWidth),
    (post) => post.id,
    BAND_HEIGHT,
    CARD_GAP,
    plazaPinMasonryGroup,
  ), [columns, columnWidth, measuredHeights])

  const restoreVisiblePosition = useCallback((_contentWidth: number, _contentHeight: number) => {
    const anchor = pendingAnchorRef.current
    if (!anchor) return
    const offset = resolveMasonryScrollAnchorOffset(bands, anchor, (post) => post.id)
    pendingAnchorRef.current = null
    if (offset === null) return
    scrollOffset.value = offset
    listRef.current?.scrollToOffset({ offset, animated: false })
  }, [bands, scrollOffset])

  useImperativeHandle(ref, () => ({
    scrollToTop: (animated = true) => {
      pendingAnchorRef.current = null
      scrollOffset.value = 0
      listRef.current?.scrollToOffset({ offset: 0, animated })
    },
    preserveVisiblePosition: () => {
      pendingAnchorRef.current = scrollOffset.value > 12 ? findMasonryScrollAnchor(bands, scrollOffset.value, (post) => post.id) : null
    },
  }), [bands, scrollOffset])

  useEffect(() => {
    if (!bands.length || restoredFeedRef.current === feedKey) return
    restoredFeedRef.current = feedKey
    const frame = requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: restoreScrollOffset, animated: false })
    })
    return () => cancelAnimationFrame(frame)
  }, [bands.length, feedKey, restoreScrollOffset])

  const onMeasured = useCallback((postId: string, height: number) => {
    setMeasuredHeights((current) => Math.abs((current[postId] || 0) - height) < 1 ? current : { ...current, [postId]: height })
  }, [])

  const secondaryHeaderHeightStyle = useAnimatedStyle(() => ({
    height: secondaryHeaderHeight === null ? undefined : secondaryHeaderHeight * secondaryProgress.value,
  }), [secondaryHeaderHeight])
  const secondaryHeaderContentStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: secondaryHeaderHeight === null ? 0 : -secondaryHeaderHeight * (1 - secondaryProgress.value) }],
    opacity: secondaryProgress.value,
  }), [secondaryHeaderHeight])

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event, context: { lastY?: number }) => {
      const y = Math.max(0, event.contentOffset.y)
      scrollOffset.value = y
      const previous: PlazaSecondaryScrollState = {
        direction: 0,
        distance: 0,
        collapsed: collapseTarget.value > 0.5,
      }
      const next = advancePlazaSecondaryScrollState(previous, y, 0)
      if (next.collapsed !== previous.collapsed) {
        collapseTarget.value = next.collapsed ? 1 : 0
        secondaryProgress.value = withTiming(next.collapsed ? 0 : 1, { duration: next.collapsed ? 160 : 130 })
        runOnJS(setSecondaryCollapsed)(next.collapsed)
      }
      context.lastY = y
    },
  })

  const onViewportLayout = useCallback((event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width
    if (width > 0) setViewportWidth((current) => current === width ? current : width)
  }, [])

  const onHeaderLayout = useCallback((event: { nativeEvent: { layout: { height: number } } }) => {
    const height = event.nativeEvent.layout.height
    if (height > 0) setSecondaryHeaderHeight((current) => current === null || Math.abs(current - height) > 1 ? height : current)
  }, [])

  const renderItem = useCallback(({ item }: ListRenderItemInfo<MasonryBand<PlazaDisplayPost>>) => (
    <BandCell
      band={item}
      viewportWidth={viewportWidth}
      onOpenPost={onOpenPost}
      onLikePost={onLikePost}
      likePendingIds={likePendingIds}
      onMeasured={onMeasured}
    />
  ), [likePendingIds, onLikePost, onMeasured, onOpenPost, viewportWidth])
  const keyExtractor = useCallback((item: MasonryBand<PlazaDisplayPost>) => item.key, [])
  const listFooter = useMemo(() => loadingMore ? <View style={styles.footer}><ActivityIndicator color={theme.colors.accent} /></View> : null, [loadingMore, theme.colors.accent])

  return <View style={styles.root} onLayout={onViewportLayout}>
    {listHeaderComponent ? <Animated.View
      testID="plaza-secondary-header-collapse"
      pointerEvents={secondaryCollapsed ? 'none' : 'auto'}
      accessibilityElementsHidden={secondaryCollapsed}
      importantForAccessibility={secondaryCollapsed ? 'no-hide-descendants' : 'auto'}
      style={[styles.secondaryHeader, { backgroundColor: theme.colors.background }, secondaryHeaderHeightStyle]}
    >
      <Animated.View onLayout={onHeaderLayout} style={secondaryHeaderContentStyle}>
        {listHeaderComponent}
      </Animated.View>
    </Animated.View> : null}
    <AnimatedFlatList
      ref={listRef}
      testID="plaza-virtualized-masonry-feed"
      data={bands}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      extraData={likePendingIds}
      ListEmptyComponent={listEmptyComponent}
      ListFooterComponent={listFooter}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.accent} colors={[theme.colors.accent]} />}
      onEndReached={() => { if (hasMore) onLoadMore() }}
      onEndReachedThreshold={0.65}
      onContentSizeChange={restoreVisiblePosition}
      onScrollBeginDrag={stopLiveMedia}
      onScrollEndDrag={(event) => onScrollPositionChange?.(event.nativeEvent.contentOffset.y)}
      onMomentumScrollEnd={(event) => onScrollPositionChange?.(event.nativeEvent.contentOffset.y)}
      onScroll={onScroll}
      scrollEventThrottle={16}
      initialNumToRender={2}
      maxToRenderPerBatch={3}
      windowSize={5}
      removeClippedSubviews={false}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    />
  </View>
})

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  content: { paddingBottom: 12 },
  secondaryHeader: { width: '100%', overflow: 'hidden' },
  placement: { position: 'absolute' },
  footer: { height: 48, alignItems: 'center', justifyContent: 'center' },
})
