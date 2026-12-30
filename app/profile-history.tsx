import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, BackHandler, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { profileApi, type ProfileHistoryEntityType, type ProfileHistoryItem } from '@/src/api/profile'
import { ScopedPostCoverImage } from '@/src/components/ScopedPostCoverImage'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { subscribePostMutations } from '@/src/lib/post-mutation-events'
import { useAppTheme } from '@/src/theme'
import { useAuth } from '@/src/auth/AuthProvider'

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

type HistoryProps = {
  originOverride?: HistoryOrigin
  onClose?: () => void
  fullScreenOverlay?: boolean
}

export function ProfileHistoryContent(props: HistoryProps) {
  const { user, sessionGeneration } = useAuth()
  // Never keep another account's old list or pending search results in this overlay.
  return <AccountHistoryContent key={(user?.id ?? '') + ':' + sessionGeneration} {...props} />
}

function AccountHistoryContent({ onClose, fullScreenOverlay = false }: HistoryProps) {
  const theme = useAppTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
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
  const pendingStudioId = useRef<string | null>(null)

  const finishClose = useCallback(() => {
    const studioId = pendingStudioId.current
    pendingStudioId.current = null
    if (studioId) { const route = { pathname: "/beethoven/project/[projectId]", params: { projectId: studioId } } as never; if (onClose) { onClose(); router.push(route) } else router.replace(route); return }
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
  const close = useCallback(() => {
    if (closing.current) return
    closing.current = true
    requestId.current += 1
    finishClose()
  }, [finishClose])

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
      const response = await profileApi.viewHistory({ entityType: category === 'ALL' ? undefined : category, query, page: nextPage, includeUnavailable: true })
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
    void fetchPage(1, false)
    return () => { requestId.current += 1 }
  }, [fetchPage])

  useEffect(() => subscribePostMutations((event) => {
    if (event.type === 'deleted') {
      setItems((current) => current.flatMap((item) => {
        if (item.entityType !== 'POST' || item.entityId !== event.postId) return [item]
        return query ? [] : [{ id: item.id, entityType: item.entityType, entityId: null, viewedAt: item.viewedAt, title: '原帖已不可查看', previewUrl: null, unavailable: true }]
      }))
      // Reconcile in-flight pages so a formerly visible title cannot reappear.
      void fetchPage(1, false)
    }
  }), [fetchPage, query])

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      close()
      return true
    })
    return () => subscription.remove()
  }, [close])

  const renderItem = useCallback(({ item }: { item: ProfileHistoryItem }) => {
    const canOpen = Boolean(item.entityId && !item.unavailable && (item.entityType === 'POST' || item.entityType === 'BEETHOVEN'))
    const open = () => {
      if (!canOpen || !item.entityId) return
      if (item.entityType === 'BEETHOVEN') { pendingStudioId.current = item.entityId; close() } else if (item.entityType === 'POST') {
        pendingPostId.current = item.entityId
        close()
      }
    }
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`打开${historyTypeLabel(item.entityType)}：${item.title}`} disabled={!canOpen} accessibilityState={{ disabled: !canOpen }} onPress={open} style={{ flex: 1, margin: 4, minWidth: 0 }}>
        <View style={{ aspectRatio: 0.88, overflow: 'hidden', borderRadius: 5, backgroundColor: theme.colors.surfaceMuted }}>
          {!item.unavailable && item.previewUrl ? <ScopedPostCoverImage uri={item.previewUrl} resizeMode="cover" resizeMethod="resize" style={{ width: '100%', height: '100%' }} /> : <View style={{ flex: 1, justifyContent: 'center', padding: 12 }}><Text numberOfLines={5} style={{ color: theme.colors.text, fontSize: 13, lineHeight: 19 }}>{item.title}</Text></View>}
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
    <View
      accessibilityViewIsModal
      collapsable={false}
      pointerEvents="auto"
      style={[fullScreenOverlay ? StyleSheet.absoluteFill : { flex: 1 }, { backgroundColor: theme.colors.background }]}
      testID="profile-history-screen"
    >
      <View style={[StyleSheet.absoluteFill, { paddingTop: fullScreenOverlay ? insets.top : 0, paddingBottom: fullScreenOverlay ? insets.bottom : 0 }]} testID="profile-history-content">
        <View style={{ height: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 }} testID="profile-history-header">
          <Pressable accessibilityRole="button" accessibilityLabel="返回个人主页" hitSlop={8} onPress={close} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} testID="profile-history-back"><HistoryHeaderIcon kind="back" color={theme.colors.text} /></Pressable>
          {searching ? <TextInput autoFocus accessibilityLabel="搜索浏览历史" onChangeText={setSearchInput} placeholder="搜索浏览历史" placeholderTextColor={theme.colors.textMuted} returnKeyType="search" value={searchInput} style={{ flex: 1, height: 44, color: theme.colors.text, fontSize: 15, textAlign: 'center' }} /> : <Text style={{ flex: 1, color: theme.colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>浏览历史</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel={searching ? '关闭搜索' : '搜索浏览历史'} hitSlop={6} onPress={() => { setSearching((current) => !current); setSearchInput(''); setQuery('') }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} testID="profile-history-search"><HistoryHeaderIcon kind={searching ? 'close' : 'search'} color={theme.colors.text} /></Pressable>
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border }} testID="profile-history-header-divider" />
        </View>
        <View accessibilityLabel="浏览历史分类" style={{ height: 44, flexDirection: 'row' }}>
          {CATEGORIES.map((item) => {
            const selected = category === item.id
            return <Pressable key={item.id} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected }} onPress={() => setCategory(item.id)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 1 }}><Text numberOfLines={1} style={{ color: selected ? theme.colors.accent : theme.colors.textMuted, fontSize: 11, fontWeight: selected ? '700' : '500' }}>{item.label}</Text></Pressable>
          })}
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border }} testID="profile-history-category-divider" />
        </View>
        {error ? <View style={{ padding: 16 }}><Text style={{ color: theme.colors.textMuted }}>{error}</Text><Pressable onPress={() => void fetchPage(1, false)}><Text style={{ color: theme.colors.accent, marginTop: 8 }}>重试</Text></Pressable></View> : null}
        {loading && !items.length ? <View style={{ minHeight: 80, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={theme.colors.accent} size="small" /></View> : null}
        {!loading && !error && !items.length ? <View style={{ minHeight: 112, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: theme.colors.textMuted, fontSize: 13 }}>{category !== 'ALL' && supportedTypes && !supportedTypes.includes(category) ? '该类型的浏览历史暂未开放' : query ? '没有匹配的浏览记录' : '还没有浏览记录'}</Text></View> : null}
        {(!loading || items.length > 0) ? <FlatList
          contentContainerStyle={{ paddingHorizontal: 4, paddingTop: 4, paddingBottom: 24 }}
          data={items}
          keyExtractor={(item) => item.id}
          numColumns={2}
          onEndReached={() => { if (hasMore && !loadingMore && !loading) void fetchPage(page + 1, true) }}
          onEndReachedThreshold={0.4}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={theme.colors.accent} size="small" style={{ padding: 16 }} /> : null}
        /> : null}
      </View>
    </View>
  )
}

export default function ProfileHistoryScreen() {
  return <ProfileHistoryContent />
}
