import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { SymbolView } from 'expo-symbols'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { scrollTo, useAnimatedRef, useAnimatedScrollHandler, useSharedValue, runOnJS } from 'react-native-reanimated'
import { apiClient } from '@/src/api/client'
import { adminReviewsApi } from '@/src/api/admin-reviews'
import { subscribeAdminReviewDecision } from '@/src/lib/admin-review-events'
import { growthApi } from '@/src/api/growth'
import { notificationsApi } from '@/src/api/notifications'
import { PostReviewDeck } from '@/src/components/PostReviewDeck'
import { usePostReviewAccess } from '@/src/components/usePostReviewAccess'
import { Screen } from '@/src/components/Screen'
import { useTabInteraction } from '@/src/components/TabInteractionContext'
import { ErrorView } from '@/src/components/ErrorView'
import { useAuth } from '@/src/auth/AuthProvider'
import { ActiveContactsPanel } from '@/src/components/active/ActiveContactsPanel'
import { ActiveMessagesPanel } from '@/src/components/active/ActiveMessagesPanel'
import { ActiveNewLifePanel } from '@/src/components/active/ActiveNewLifePanel'
import { ActiveTabsHeader } from '@/src/components/active/ActiveTabsHeader'
import { ActiveTodayPanel } from '@/src/components/active/ActiveTodayPanel'
import { getActiveLoadErrorCopy, dispatchTaskNavigation, resolveTaskNavigation } from '@/src/lib/active-ui'
import { activeTabIndex, activeTabKeyAt, type ActiveTabKey } from '@/src/lib/active-pager-swipe'
import { useReduceMotion } from '@/src/lib/use-reduce-motion'
import type { ActiveSyndromeDataSource, ActiveSyndromeOverview, ActiveSyndromeTask } from '@/src/types/activeSyndrome'
import { useAppTheme } from '@/src/theme'

type ActiveSyndromeScreenProps = {
  dataSource?: ActiveSyndromeDataSource
  onTaskPress?: (task: ActiveSyndromeTask) => void
}

const HorizontalPager = Animated.createAnimatedComponent(ScrollView)
const ACTIVE_TAB_COUNT = 4

export function ActiveSyndromeScreen({ dataSource = growthApi, onTaskPress }: ActiveSyndromeScreenProps) {
  const { colors } = useAppTheme()
  const { status: authStatus } = useAuth()
  const review = usePostReviewAccess()
  const { scope: reviewScope, revoke: revokeReview } = review
  const hasReviews = review.layoutHasReviews
  const [reviewCount, setReviewCount] = useState<{ scope: string; count: number } | null>(null)
  const router = useRouter()
  const { voiceRecovery } = useLocalSearchParams<{ voiceRecovery?: string }>()
  const handledVoiceRecovery = useRef<string | undefined>(undefined)
  const reduceMotion = useReduceMotion()
  // Resolve the Tabs layout explicitly. The implicit navigation object can be
  // the enclosing stack in nested Expo Router contexts; navigating to `index`
  // on that object can fall through to the app's not-found route on Android.
  const tabsNavigation = useNavigation('/(tabs)') as { jumpTo: (name: string) => void }
  const [overview, setOverview] = useState<ActiveSyndromeOverview | null>(null)
  const [unreadCount, setUnreadCount] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<unknown | null>(null)
  const requestSerial = useRef(0)
  const [selectedTab, setActiveTab] = useState<ActiveTabKey>('today')
  const activeTab = selectedTab === 'reviews' && !hasReviews ? 'today' : selectedTab
  const { register } = useTabInteraction()
  const [friendsScrollTop, setFriendsScrollTop] = useState(0)
  const tabHandlers = useMemo(() => ({ doublePress: () => { if (activeTab === 'friends') setFriendsScrollTop(value => value + 1) } }), [activeTab])
  useEffect(() => register('active-syndrome', tabHandlers), [register, tabHandlers])
  const pagerProgress = useSharedValue(activeTabIndex('today'))
  const { width: windowWidth } = useWindowDimensions()
  const [measuredPagerWidth, setMeasuredPagerWidth] = useState(0)
  const width = measuredPagerWidth || windowWidth
  const pagerRef = useAnimatedRef<ScrollView>()

  const reload = useCallback(async () => {
    const serial = ++requestSerial.current
    setLoading(true)
    setError(null)
    const [growthResult, unreadResult] = await Promise.allSettled([
      dataSource.getOverview(),
      notificationsApi.unreadCount('inbox'),
    ])
    if (serial !== requestSerial.current) return
    if (growthResult.status === 'fulfilled') setOverview(growthResult.value)
    else setError(growthResult.reason)
    if (unreadResult.status === 'fulfilled') setUnreadCount(Math.max(0, Number(unreadResult.value.count) || 0))
    setLoading(false)
  }, [dataSource])

  useFocusEffect(useCallback(() => {
    void reload()
  }, [reload]))

  useFocusEffect(useCallback(() => {
    if (!reviewScope) return
    const scope = reviewScope
    let sequence = 0
    let active = true
    const refresh = async () => {
      const request = ++sequence
      try {
        const result = await adminReviewsApi.list('PENDING')
        if (active && request === sequence) setReviewCount({ scope, count: result.counts.pending })
      } catch (error) {
        if (active && request === sequence && typeof error === 'object' && error && 'status' in error && (error.status === 401 || error.status === 403)) revokeReview()
      }
    }
    void refresh()
    const unsubscribe = subscribeAdminReviewDecision(() => { void refresh() })
    const appState = AppState.addEventListener('change', value => { if (value === 'active') void refresh() })
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refresh() }, 30000)
    return () => { active = false; unsubscribe(); appState.remove(); clearInterval(timer) }
  }, [reviewScope, revokeReview]))

  const onPagerScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      pagerProgress.value = Math.max(0, Math.min(ACTIVE_TAB_COUNT - 1 + Number(hasReviews), event.contentOffset.x / Math.max(1, width)))
    },
  }, [width, hasReviews])

  const onPagerSettled = useCallback((event: { nativeEvent: { contentOffset: { x: number } } }) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / Math.max(1, width))
    setActiveTab(activeTabKeyAt(index, hasReviews))
  }, [width, hasReviews])

  useFocusEffect(useCallback(() => {
    if (!voiceRecovery || handledVoiceRecovery.current === voiceRecovery) return
    handledVoiceRecovery.current = voiceRecovery
    setActiveTab('today')
  }, [voiceRecovery]))

  const onTabChange = useCallback((nextTab: ActiveTabKey) => {
    if (nextTab === activeTab) return
    pagerRef.current?.scrollTo({ x: width * activeTabIndex(nextTab, hasReviews), y: 0, animated: !reduceMotion })
    if (reduceMotion) setActiveTab(nextTab)
  }, [activeTab, hasReviews, pagerRef, reduceMotion, width])

  useEffect(() => {
    if (selectedTab === 'reviews' && !hasReviews) setActiveTab('today')
    const frame = requestAnimationFrame(() => {
      pagerProgress.value = activeTabIndex(activeTab, hasReviews)
      pagerRef.current?.scrollTo({ x: width * activeTabIndex(activeTab, hasReviews), y: 0, animated: false })
    })
    return () => cancelAnimationFrame(frame)
  }, [activeTab, hasReviews, pagerProgress, pagerRef, selectedTab, width, review.layoutReady])

  const headerGesture = useMemo(() => Gesture.Pan().enabled(hasReviews).activeOffsetX([-18, 18]).failOffsetY([-12, 12])
    // The gesture callback reads the animated ref on the UI thread after the touch ends.
    // eslint-disable-next-line react-hooks/refs
    .onEnd(event => {
      if (Math.abs(event.translationX) < 42) return
      const direction = event.translationX < 0 ? 1 : -1
      const next = activeTabKeyAt(activeTabIndex(activeTab, hasReviews) + direction, hasReviews)
      scrollTo(pagerRef, width * activeTabIndex(next, hasReviews), 0, !reduceMotion)
      if (reduceMotion) runOnJS(setActiveTab)(next)
    }), [activeTab, hasReviews, pagerRef, reduceMotion, width])

  // On Android the native ScrollView can intercept the pointer stream before
  // the card wins. Use a coordinated pager pan while the review page is active.
  const reviewPagerGesture = useMemo(() => Gesture.Pan().enabled(activeTab === 'reviews')
    .activeOffsetX([-20, 20]).failOffsetY([-12, 12]).maxPointers(1)
    // Reads the Pager ref only after the handler runs, via onTabChange.
    // eslint-disable-next-line react-hooks/refs
    .onEnd(event => {
      if (event.translationX < -45 && Math.abs(event.translationX) > 1.6 * Math.abs(event.translationY)) {
        runOnJS(onTabChange)('chat')
      }
    }), [activeTab, onTabChange])

  const goToTask = useCallback((task: ActiveSyndromeTask) => {
    const navigation = resolveTaskNavigation(task)
    if (navigation.type === 'none') {
      if (__DEV__) console.warn('[ActiveSyndrome] No safe destination for task', task.code, task.actionHref)
      return
    }
    if (onTaskPress) {
      onTaskPress(task)
      return
    }
    const dispatched = dispatchTaskNavigation(task, {
      push: (href) => router.push(href as never),
      // Use the Tabs navigator's tab-selection action directly. A route push
      // for a grouped screen can resolve to +not-found on Android even though
      // the tab itself is registered.
      selectTab: (name) => tabsNavigation.jumpTo(name),
      openExternal: (url) => {
        void WebBrowser.openBrowserAsync(url).catch((caught) => {
          if (__DEV__) console.warn('[ActiveSyndrome] Unable to open task destination in browser', caught)
        })
      },
    })
    if (!dispatched) {
      if (__DEV__) console.warn('[ActiveSyndrome] Rejected unsafe task destination', task.code, task.actionHref)
    }
  }, [onTaskPress, router, tabsNavigation])

  const loadErrorCopy = getActiveLoadErrorCopy(error, authStatus, Boolean(apiClient.getAccessToken()))

  return <Screen edges={['top']}>
    <View style={[styles.page, { backgroundColor: colors.background }]} testID="active-syndrome-screen">
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View>
          <Text style={[styles.pageTitle, { color: colors.text }]}>活跃症</Text>
          <Text style={[styles.pageSubtitle, { color: colors.textMuted }]}>每天一点点，慢慢变好</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="通知中心" onPress={() => router.push('/(tabs)/notifications')} style={styles.notificationButton}>
          <SymbolView name={{ ios: 'bell', android: 'notifications', web: 'notifications' }} tintColor={colors.accent} size={20} />
          {unreadCount !== null && unreadCount > 0 ? <Text style={[styles.notificationBadge, { backgroundColor: colors.accent }]}>{unreadCount > 99 ? '99+' : unreadCount}</Text> : null}
        </Pressable>
      </View>
      {review.layoutReady ? <><GestureDetector gesture={headerGesture}><View collapsable={false}><ActiveTabsHeader activeTab={activeTab} onTabChange={onTabChange} pagerProgress={pagerProgress} hasReviews={hasReviews}
        pendingReviews={reviewCount?.scope === review.scope ? reviewCount?.count : undefined} /></View></GestureDetector>
      {error && overview ? <ErrorView message="请稍后再试" onRetry={() => void reload()} /> : null}
      <GestureDetector gesture={reviewPagerGesture}><HorizontalPager
        ref={pagerRef}
        testID="active-syndrome-pager"
        horizontal
        scrollEnabled={activeTab !== 'reviews'}
        pagingEnabled
        bounces={false}
        directionalLockEnabled
        nestedScrollEnabled
        decelerationRate="fast"
        scrollEventThrottle={16}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        onScroll={onPagerScroll}
        onMomentumScrollEnd={onPagerSettled}
        onLayout={(event) => {
          const nextWidth = event.nativeEvent.layout.width
          if (nextWidth > 0) setMeasuredPagerWidth((current) => current === nextWidth ? current : nextWidth)
        }}
        style={styles.pager}
        contentContainerStyle={styles.pagerContent}
      >
        {hasReviews ? <View key="reviews" style={{ width, flex: 1 }}>
          {activeTab === 'reviews' ? review.scope ? <PostReviewDeck key={review.scope} scope={review.scope} onDenied={review.revoke} pagerGesture={reviewPagerGesture} /> : <ActivityIndicator color={colors.accent} /> : null}
        </View> : null}
        <View key="chat" style={{ width, flex: 1 }}>
          <ActiveMessagesPanel active={activeTab === 'chat'} />
        </View>
        <View key="friends" style={{ width, flex: 1 }}>
          <ActiveContactsPanel active={activeTab === 'friends'} scrollTopRequest={friendsScrollTop} />
        </View>
        <View key="today" style={{ width, flex: 1 }}>
          <ActiveTodayPanel active={activeTab === 'today'} overview={overview} loading={loading} error={error} loadErrorCopy={loadErrorCopy} onReload={() => void reload()} onTaskPress={goToTask} />
        </View>
        <View key="new-life" style={{ width, flex: 1 }}>
          <ActiveNewLifePanel overview={overview} dataSource={dataSource} reload={reload} setError={setError} onTaskPress={goToTask} />
        </View>
      </HorizontalPager></GestureDetector></> : <View style={{flex:1,justifyContent:'center',alignItems:'center'}}><ActivityIndicator color={colors.accent} /></View>}
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  page: { flex: 1, minHeight: 0 },
  header: { minHeight: 58, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  pageTitle: { fontSize: 20, lineHeight: 25, fontWeight: '800' },
  pageSubtitle: { fontSize: 11, lineHeight: 16, marginTop: 1 },
  notificationButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  notificationBadge: { position: 'absolute', top: 3, right: 1, minWidth: 17, paddingHorizontal: 4, overflow: 'hidden', borderRadius: 10, color: '#fff', fontSize: 9, lineHeight: 16, fontWeight: '800', textAlign: 'center' },
  inlineError: { minHeight: 36, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  inlineErrorText: { flex: 1, fontSize: 11, lineHeight: 16 },
  pager: { flex: 1, minHeight: 0 },
  pagerContent: { flexGrow: 1 },
})
