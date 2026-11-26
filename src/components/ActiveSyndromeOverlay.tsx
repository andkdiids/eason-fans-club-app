import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useFocusEffect, useNavigation, useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { SymbolView } from 'expo-symbols'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { apiClient } from '@/src/api/client'
import { growthApi } from '@/src/api/growth'
import { notificationsApi } from '@/src/api/notifications'
import { Screen } from '@/src/components/Screen'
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
  const router = useRouter()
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
  const [activeTab, setActiveTab] = useState<ActiveTabKey>('today')
  const pagerProgress = useSharedValue(activeTabIndex('today'))
  const { width: windowWidth } = useWindowDimensions()
  const [measuredPagerWidth, setMeasuredPagerWidth] = useState(0)
  const width = measuredPagerWidth || windowWidth
  const pagerRef = useRef<ScrollView>(null)

  const reload = useCallback(async () => {
    const serial = ++requestSerial.current
    setLoading(true)
    setError(null)
    const [growthResult, unreadResult] = await Promise.allSettled([
      dataSource.getOverview(),
      notificationsApi.unreadCount(),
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

  const onPagerScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      pagerProgress.value = Math.max(0, Math.min(ACTIVE_TAB_COUNT - 1, event.contentOffset.x / Math.max(1, width)))
    },
  }, [width])

  const onPagerSettled = useCallback((event: { nativeEvent: { contentOffset: { x: number } } }) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / Math.max(1, width))
    setActiveTab(activeTabKeyAt(index))
  }, [width])

  const onTabChange = useCallback((nextTab: ActiveTabKey) => {
    if (nextTab === activeTab) return
    pagerRef.current?.scrollTo({ x: width * activeTabIndex(nextTab), y: 0, animated: !reduceMotion })
    if (reduceMotion) setActiveTab(nextTab)
  }, [activeTab, reduceMotion, width])

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      pagerProgress.value = activeTabIndex(activeTab)
      pagerRef.current?.scrollTo({ x: width * activeTabIndex(activeTab), y: 0, animated: false })
    })
    return () => cancelAnimationFrame(frame)
  }, [activeTab, pagerProgress, width])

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
      <ActiveTabsHeader activeTab={activeTab} onTabChange={onTabChange} pagerProgress={pagerProgress} />
      {error && overview ? <View style={styles.inlineError}><Text style={[styles.inlineErrorText, { color: colors.danger }]}>刷新失败，当前显示上次加载的数据</Text><Text style={{ color: colors.accent }} onPress={() => void reload()}>重试</Text></View> : null}
      <HorizontalPager
        ref={pagerRef}
        testID="active-syndrome-pager"
        horizontal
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
        <View style={{ width, flex: 1 }}>
          <ActiveMessagesPanel active={activeTab === 'chat'} />
        </View>
        <View style={{ width, flex: 1 }}>
          <ActiveContactsPanel active={activeTab === 'friends'} />
        </View>
        <View style={{ width, flex: 1 }}>
          <ActiveTodayPanel overview={overview} loading={loading} error={error} loadErrorCopy={loadErrorCopy} onReload={() => void reload()} onTaskPress={goToTask} />
        </View>
        <View style={{ width, flex: 1 }}>
          <ActiveNewLifePanel overview={overview} dataSource={dataSource} reload={reload} setError={setError} onTaskPress={goToTask} />
        </View>
      </HorizontalPager>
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
