import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ActivityIndicator, BackHandler, FlatList, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import Animated, { cancelAnimation, Easing, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { profileApi, type ProfileHistoryEntityType, type ProfileHistoryItem } from '@/src/api/profile'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { useAppTheme } from '@/src/theme'

const CATEGORIES: readonly { id: 'ALL' | ProfileHistoryEntityType; label: string }[] = [
  { id: 'ALL', label: '全部' },
  { id: 'POST', label: '帖子' },
  { id: 'SALON', label: '沙龙' },
  { id: 'ASPIRIN', label: '阿士匹灵' },
  { id: 'BEETHOVEN', label: '贝多芬与我' },
]

function historyTypeLabel(type: ProfileHistoryEntityType) {
  return CATEGORIES.find((item) => item.id === type)?.label || ''
}

function HistoryHeaderIcon({ kind, color }: { kind: 'back' | 'search' | 'close'; color: string }) {
  return (
    <Svg accessibilityElementsHidden width={24} height={24} viewBox="0 0 24 24">
      {kind === 'back' ? <Path d="m15 18-6-6 6-6" fill="none" stroke={color} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" /> : null}
      {kind === 'search' ? <><Circle cx={10.8} cy={10.8} r={6.7} fill="none" stroke={color} strokeWidth={2.1} /><Path d="m16 16 4.1 4.1" fill="none" stroke={color} strokeWidth={2.1} strokeLinecap="round" /></> : null}
      {kind === 'close' ? <Path d="m6 6 12 12M18 6 6 18" fill="none" stroke={color} strokeWidth={2.1} strokeLinecap="round" /> : null}
    </Svg>
  )
}

type HistoryOrigin = { x: number; y: number; width: number; height: number }

export function ProfileHistoryContent({ originOverride, onClose, fullScreenOverlay = false }: {
  originOverride?: HistoryOrigin
  onClose?: () => void
  fullScreenOverlay?: boolean
}) {
  const theme = useAppTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const progress = useSharedValue(0)
  const rootRef = useRef<View>(null)
  const rootFrameMeasured = useRef(false)
  const [rootFrame, setRootFrame] = useState<{ x: number; y: number; width: number; height: number } | null>(null)
  const [animationReady, setAnimationReady] = useState(false)
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]['id']>('ALL')
  const [searching, setSearching] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<ProfileHistoryItem[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [supportedTypes, setSupportedTypes] = useState<ProfileHistoryEntityType[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const requestId = useRef(0)
  const closing = useRef(false)
  const pendingPostId = useRef<string | null>(null)

  const measureRootOnce = useCallback(() => {
    if (rootFrameMeasured.current) return
    rootFrameMeasured.current = true
    rootRef.current?.measureInWindow((x, y, width, height) => {
      if ([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0) {
        setRootFrame((current) => current || { x, y, width, height })
      }
    })
  }, [])

  const localOrigin = rootFrame && originOverride ? {
    x: originOverride.x - rootFrame.x,
    y: originOverride.y - rootFrame.y,
    width: originOverride.width,
    height: originOverride.height,
  } : null
  const sourceIsValid = Boolean(localOrigin && rootFrame && [localOrigin.x, localOrigin.y, localOrigin.width, localOrigin.height].every(Number.isFinite)
    && localOrigin.width > 0 && localOrigin.height > 0 && localOrigin.x >= 0 && localOrigin.y >= 0
    && localOrigin.x + localOrigin.width <= rootFrame.width && localOrigin.y + localOrigin.height <= rootFrame.height)
  const startScaleX = sourceIsValid && localOrigin && rootFrame ? localOrigin.width / rootFrame.width : 1
  const startScaleY = sourceIsValid && localOrigin && rootFrame ? localOrigin.height / rootFrame.height : 1
  const startOffsetX = sourceIsValid && localOrigin && rootFrame ? localOrigin.x + localOrigin.width / 2 - rootFrame.width / 2 : 0
  const startOffsetY = sourceIsValid && localOrigin && rootFrame ? localOrigin.y + localOrigin.height / 2 - rootFrame.height / 2 : 0
  const initialCornerRadius = rootFrame ? Math.min(rootFrame.width, rootFrame.height) / 2 : 0

  const finishClose = useCallback(() => {
    const postId = pendingPostId.current
    pendingPostId.current = null
    if (postId) {
      const route = postDetailRoute(postId)
      if (onClose) {
        onClose()
        router.push(route)
      } else {
        router.replace(route)
      }
      return
    }
    if (onClose) onClose()
    else router.back()
  }, [onClose, router])
  const resetClosing = useCallback(() => { closing.current = false }, [])
  const close = useCallback(() => {
    if (closing.current) return
    closing.current = true
    // Ignore an in-flight history response while the overlay is collapsing.
    requestId.current += 1
    if (!rootFrame) {
      finishClose()
      return
    }
    // Reanimated SharedValue mutation is intentional; the animation runs on the UI thread.
    // eslint-disable-next-line react-hooks/immutability
    progress.value = withTiming(0, { duration: sourceIsValid ? 310 : 220, easing: Easing.inOut(Easing.cubic) }, (finished) => {
      if (finished) runOnJS(finishClose)()
      else runOnJS(resetClosing)()
    })
  }, [finishClose, progress, resetClosing, rootFrame, sourceIsValid])

  const markAnimationReady = useCallback(() => setAnimationReady(true), [])

  useLayoutEffect(() => {
    if (!rootFrame) return
    // The entry rect and overlay bounds are measured once. Only GPU transforms
    // run during the expansion. Network-backed content waits until the shell
    // has opened, so its first render cannot hitch the reveal.
    // eslint-disable-next-line react-hooks/immutability
    progress.value = 0
    progress.value = withTiming(1, { duration: sourceIsValid ? 410 : 250, easing: Easing.bezier(0.2, 0.1, 0.55, 1) }, (finished) => {
      if (finished) runOnJS(markAnimationReady)()
    })
    return () => {
      cancelAnimation(progress)
    }
  }, [markAnimationReady, progress, rootFrame, sourceIsValid])

  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchInput.trim()), 260)
    return () => clearTimeout(timer)
  }, [searchInput])

  const fetchPage = useCallback(async (nextPage: number, append: boolean) => {
    const currentRequest = ++requestId.current
    if (append) setLoadingMore(true)
    else {
      setLoading(true)
      setItems([])
      setError(null)
    }
    try {
      const response = await profileApi.viewHistory({ entityType: category === 'ALL' ? undefined : category, query, page: nextPage })
      if (currentRequest !== requestId.current) return
      setSupportedTypes(response.supportedTypes || ['POST'])
      setItems((current) => append ? [...current, ...response.items.filter((item) => !current.some((loaded) => loaded.id === item.id))] : response.items)
      setPage(response.pagination.page)
      setHasMore(response.pagination.hasMore)
    } catch {
      if (currentRequest !== requestId.current) return
      setError('浏览历史暂时无法加载，请重试。')
    } finally {
      if (currentRequest === requestId.current) {
        setLoading(false)
        setLoadingMore(false)
      }
    }
  }, [category, query])

  useEffect(() => {
    if (animationReady) void fetchPage(1, false)
  }, [animationReady, fetchPage])

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      close()
      return true
    })
    return () => subscription.remove()
  }, [close])

  const surfacePositionStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: startOffsetX * (1 - progress.value) },
      { translateY: startOffsetY * (1 - progress.value) },
    ],
  }), [startOffsetX, startOffsetY])
  const surfaceShapeStyle = useAnimatedStyle(() => ({
    borderRadius: interpolate(progress.value, [0, 1], [initialCornerRadius, 0]),
    transform: [
      { scaleX: interpolate(progress.value, [0, 1], [startScaleX, 1]) },
      { scaleY: interpolate(progress.value, [0, 1], [startScaleY, 1]) },
    ],
  }), [initialCornerRadius, startScaleX, startScaleY])
  const contentStyle = useAnimatedStyle(() => sourceIsValid ? ({
    opacity: interpolate(progress.value, [0, 0.82, 0.96, 1], [0, 0, 1, 1]),
  }) : ({
    opacity: progress.value,
    transform: [{ translateY: 8 * (1 - progress.value) }],
  }), [sourceIsValid])
  const headerRevealStyle = useAnimatedStyle(() => ({
    opacity: sourceIsValid ? interpolate(progress.value, [0, 0.88, 0.98, 1], [0, 0, 1, 1]) : progress.value,
  }), [sourceIsValid])
  const categoryRevealStyle = useAnimatedStyle(() => ({
    opacity: sourceIsValid ? interpolate(progress.value, [0, 0.86, 0.96, 1], [0, 0, 1, 1]) : progress.value,
  }), [sourceIsValid])
  const dividerRevealStyle = useAnimatedStyle(() => ({
    opacity: sourceIsValid ? interpolate(progress.value, [0, 0.93, 1], [0, 0, 1]) : progress.value,
  }), [sourceIsValid])

  const renderItem = useCallback(({ item }: { item: ProfileHistoryItem }) => {
    const open = () => {
      if (item.entityType === 'POST') {
        pendingPostId.current = item.entityId
        close()
      }
    }
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`打开${historyTypeLabel(item.entityType)}：${item.title}`} disabled={item.entityType !== 'POST'} onPress={open} style={{ flex: 1, margin: 4, minWidth: 0 }}>
        <View style={{ aspectRatio: 0.88, overflow: 'hidden', borderRadius: 5, backgroundColor: theme.colors.surfaceMuted }}>
          {item.previewUrl ? <Image source={{ uri: resolveMediaUrl(item.previewUrl) || item.previewUrl }} resizeMode="cover" resizeMethod="resize" style={{ width: '100%', height: '100%' }} /> : <View style={{ flex: 1, justifyContent: 'center', padding: 12 }}><Text numberOfLines={5} style={{ color: theme.colors.text, fontSize: 13, lineHeight: 19 }}>{item.title}</Text></View>}
        </View>
        <View style={{ paddingHorizontal: 3, paddingTop: 5 }}>
          {item.entityType !== 'POST' ? <Text numberOfLines={1} style={{ color: theme.colors.accent, fontSize: 10, marginBottom: 2 }}>{historyTypeLabel(item.entityType)}</Text> : null}
          <Text numberOfLines={2} style={{ color: theme.colors.text, fontSize: 12, lineHeight: 17 }}>{item.title}</Text>
          <Text style={{ color: theme.colors.textMuted, fontSize: 10, marginTop: 2 }}>{new Date(item.viewedAt).toLocaleDateString('zh-CN')}</Text>
        </View>
      </Pressable>
    )
  }, [close, theme.colors.accent, theme.colors.surfaceMuted, theme.colors.text, theme.colors.textMuted])

  return (
    <View ref={rootRef} collapsable={false} onLayout={measureRootOnce} style={{ flex: 1, backgroundColor: 'transparent' }} testID="profile-history-route">
      {rootFrame && sourceIsValid ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, surfacePositionStyle]} testID="profile-history-expansion-position">
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.background }, surfaceShapeStyle]} testID="profile-history-expansion-surface" />
      </Animated.View> : null}
      <Animated.View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { opacity: 0, backgroundColor: sourceIsValid ? 'transparent' : theme.colors.background, paddingTop: fullScreenOverlay ? insets.top : 0, paddingBottom: fullScreenOverlay ? insets.bottom : 0 }, contentStyle]} testID="profile-history-content">
        <Animated.View style={[{ height: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 }, headerRevealStyle]} testID="profile-history-header">
          <Pressable accessibilityRole="button" accessibilityLabel="返回个人主页" hitSlop={8} onPress={close} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} testID="profile-history-back"><HistoryHeaderIcon kind="back" color={theme.colors.text} /></Pressable>
          {searching ? <TextInput autoFocus accessibilityLabel="搜索浏览历史" onChangeText={setSearchInput} placeholder="搜索浏览历史" placeholderTextColor={theme.colors.textMuted} returnKeyType="search" value={searchInput} style={{ flex: 1, height: 44, color: theme.colors.text, fontSize: 15, textAlign: 'center' }} /> : <Text style={{ flex: 1, color: theme.colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>浏览历史</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel={searching ? '关闭搜索' : '搜索浏览历史'} hitSlop={6} onPress={() => { setSearching((current) => !current); setSearchInput(''); setQuery('') }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} testID="profile-history-search"><HistoryHeaderIcon kind={searching ? 'close' : 'search'} color={theme.colors.text} /></Pressable>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border }, dividerRevealStyle]} testID="profile-history-header-divider" />
        </Animated.View>
        <Animated.View accessibilityLabel="浏览历史分类" style={[{ height: 44, flexDirection: 'row' }, categoryRevealStyle]}>
          {CATEGORIES.map((item) => {
            const selected = category === item.id
            return <Pressable key={item.id} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected }} onPress={() => setCategory(item.id)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 1 }}><Text numberOfLines={1} style={{ color: selected ? theme.colors.accent : theme.colors.textMuted, fontSize: 11, fontWeight: selected ? '700' : '500' }}>{item.label}</Text></Pressable>
          })}
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border }, dividerRevealStyle]} testID="profile-history-category-divider" />
        </Animated.View>
        {error ? <View style={{ padding: 16 }}><Text style={{ color: theme.colors.textMuted }}>{error}</Text><Pressable onPress={() => void fetchPage(1, false)}><Text style={{ color: theme.colors.accent, marginTop: 8 }}>重试</Text></Pressable></View> : null}
        {loading && !items.length ? <View style={{ minHeight: 80, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={theme.colors.accent} size="small" /></View> : null}
        {!loading && !error && !items.length ? <View style={{ minHeight: 112, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: theme.colors.textMuted, fontSize: 13 }}>{category !== 'ALL' && supportedTypes && !supportedTypes.includes(category) ? '该类型的浏览历史暂未开放' : query ? '没有匹配的浏览记录' : '还没有浏览记录'}</Text></View> : null}
        <FlatList
          contentContainerStyle={{ paddingHorizontal: 4, paddingTop: 4, paddingBottom: 24 }}
          data={items}
          keyExtractor={(item) => item.id}
          numColumns={2}
          onEndReached={() => { if (hasMore && !loadingMore && !loading) void fetchPage(page + 1, true) }}
          onEndReachedThreshold={0.4}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={theme.colors.accent} size="small" style={{ padding: 16 }} /> : null}
        />
      </Animated.View>
    </View>
  )
}

export default function ProfileHistoryScreen() {
  return <ProfileHistoryContent />
}
