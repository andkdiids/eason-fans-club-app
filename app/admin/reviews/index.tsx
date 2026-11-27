import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { adminReviewsApi } from '@/src/api/admin-reviews'
import { getUserFacingErrorMessage,  ApiError  } from '@/src/api/client'
import { Screen } from '@/src/components/Screen'
import { useAuth } from '@/src/auth/AuthProvider'
import type { PostManagementStatus } from '@/src/lib/admin-review'
import { useNativeAdminAccess } from '@/src/components/useNativeAdminAccess'
import { type AdminReviewItem, type AdminReviewPage, type ReviewSourceType, type ReviewStatus, reviewPageAfterDecision } from '@/src/lib/admin-review'
import { subscribeAdminReviewDecision } from '@/src/lib/admin-review-events'
import { useAppTheme } from '@/src/theme'

const TABS: { status: ReviewStatus; label: string; empty: string }[] = [
  { status: 'PENDING', label: '待审核', empty: '暂无待审核内容' },
  { status: 'APPROVED', label: '已通过', empty: '暂无已通过记录' },
  { status: 'REJECTED', label: '已拒绝', empty: '暂无已拒绝记录' },
]
const SOURCES: { type: ReviewSourceType | 'ALL'; label: string }[] = [
  { type: 'ALL', label: '全部类型' }, { type: 'POST', label: '帖子' }, { type: 'SALON', label: '沙龙' },
  { type: 'CREATION', label: '创作' }, { type: 'STICKER', label: '表情包' }, { type: 'CONCERT', label: '演唱会' }, { type: 'TODAY', label: '今日内容' },
]

function formatTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export default function AdminReviewsScreen() {
  const { user, status } = useAuth()
  const { mode } = useLocalSearchParams<{ mode?: string }>()
  if (status !== 'authenticated' || !user?.id) return <Screen>{null}</Screen>
  return <ReviewWorkbench key={JSON.stringify([user.id, mode])} postsOnly={mode === 'posts'} />
}

function ReviewWorkbench({ postsOnly }: { postsOnly: boolean }) {
  const router = useRouter()
  const theme = useAppTheme()
  const access = useNativeAdminAccess()
  const [tab, setTab] = useState<PostManagementStatus>(postsOnly ? 'ALL' : 'PENDING')
  const [contentType, setContentType] = useState('')
  const [salonCategory, setSalonCategory] = useState('')
  const tabs = postsOnly ? [
    { status: 'ALL' as const, label: '全部', empty: '暂无帖子' }, ...TABS,
    { status: 'VIOLATION' as const, label: '违规', empty: '暂无违规帖子' },
  ] : TABS
  const [sourceType, setSourceType] = useState<ReviewSourceType | 'ALL'>('ALL')
  const [page, setPage] = useState<AdminReviewPage | null>(null)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [keyword, setKeyword] = useState('')
  const requestId = useRef(0)
  const busy = useRef(false)

  const load = useCallback(async (status: PostManagementStatus, nextPage: number, mode: 'initial' | 'refresh' | 'more', type = sourceType) => {
    if (busy.current && mode === 'more') return
    const id = ++requestId.current
    busy.current = true
    if (mode === 'initial') setLoading(true)
    if (mode === 'refresh') setRefreshing(true)
    if (mode === 'more') setLoadingMore(true)
    try {
      const result = postsOnly
        ? await adminReviewsApi.posts(status, nextPage, keyword, contentType)
        : await adminReviewsApi.list(status === 'VIOLATION' ? 'ALL' : status, nextPage, type, undefined, keyword, salonCategory)
      if (id !== requestId.current) return
      setPage((current) => mode === 'more' && current ? {
        ...result,
        items: [...new Map([...current.items, ...result.items].map(item => [`${item.sourceType}:${item.id}`, item])).values()],
      } : result)
      setError(null)
    } catch (cause) {
      if (id !== requestId.current) return
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) setPage(null)
      setError(cause instanceof ApiError && cause.status === 403 ? '当前账号没有帖子审核权限' : getUserFacingErrorMessage(cause, '审核列表加载失败'))
    } finally {
      if (id === requestId.current) {
        busy.current = false
        setLoading(false)
        setRefreshing(false)
        setLoadingMore(false)
      }
    }
  }, [sourceType, keyword, postsOnly, contentType, salonCategory])

  useEffect(() => {
    if (access !== 'allowed') return
    setPage(null)
    void load(tab, 1, 'initial')
    return () => { requestId.current += 1; busy.current = false }
  }, [access, load, tab])

  useEffect(() => subscribeAdminReviewDecision(({ sourceId, sourceType: decidedType, decision }) => {
    setPage((current) => current ? reviewPageAfterDecision(current, sourceId, decision, decidedType) : current)
  }), [])

  const refresh = useCallback(() => { if (access === 'allowed') void load(tab, 1, 'refresh') }, [access, load, tab])
  const loadMore = useCallback(() => {
    if (access === 'allowed' && page?.hasMore && !loading && !refreshing && !loadingMore && !busy.current) void load(tab, page.page + 1, 'more')
  }, [access, load, loading, loadingMore, page, refreshing, tab])
  const selectTab = (next: PostManagementStatus) => {
    if (next === tab) return
    requestId.current += 1
    busy.current = false
    setPage(null)
    setError(null)
    setTab(next)
  }
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/admin')

  const renderItem = ({ item }: { item: AdminReviewItem }) => <Pressable accessibilityRole="button" accessibilityLabel={`查看审核内容 ${item.title || '无标题内容'}`} onPress={() => router.push({ pathname: '/admin/reviews/[id]', params: { id: item.id, sourceType: item.sourceType, ...(postsOnly ? { mode: "posts" } : {}) } })} style={[styles.item, { borderBottomColor: theme.colors.border }]}>
    {item.author.avatarUrl ? <Image source={{ uri: item.author.avatarUrl }} style={styles.avatar} /> : <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: theme.colors.surfaceMuted }]}><Text style={{ color: theme.colors.textMuted }}>{item.author.name.slice(0, 1)}</Text></View>}
    <View style={styles.itemBody}>
      <Text numberOfLines={1} style={[styles.meta, { color: theme.colors.textMuted }]}>{item.author.name} · {formatTime(item.createdAt)}</Text>
      {item.title ? <Text numberOfLines={2} style={[styles.itemTitle, { color: theme.colors.text }]}>{item.title}</Text> : null}
      <Text numberOfLines={2} style={[styles.summary, { color: theme.colors.textMuted }]}>{item.summary || '无正文'}</Text>
      <Text numberOfLines={1} style={[styles.category, { color: theme.colors.textMuted }]}>{item.category || '未分类'}{item.status === 'REJECTED' && item.rejectReason ? ` · ${item.rejectReason}` : ''}</Text>
    </View>
    {item.media[0] ? <Image source={{ uri: item.media[0].src }} style={styles.thumbnail} /> : null}
  </Pressable>

  return <Screen>
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回后台管理" onPress={goBack} style={styles.back}><Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text></Pressable>
        <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>{postsOnly ? '帖子管理' : '审核中心'}</Text>
        <View style={styles.back} />
      </View>
      {access === 'allowed' ? <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8 }}>
          <TextInput accessibilityLabel="搜索审核内容" placeholder="标题、正文、作者或 UID" placeholderTextColor={theme.colors.textMuted}
            value={query} onChangeText={setQuery} onSubmitEditing={() => setKeyword(query.trim())} maxLength={80} returnKeyType="search"
            style={{ flex: 1, borderWidth: 1, borderRadius: 8, borderColor: theme.colors.border, padding: 8, color: theme.colors.text }} />
          <Pressable accessibilityRole="button" onPress={() => setKeyword(query.trim())} style={{ padding: 8 }}>
            <Text style={{ color: theme.colors.accent }}>搜索</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sourceTabs}>
          {postsOnly ? [['', '全部内容'], ['NORMAL', '普通'], ['IMAGE', '图片'], ['VIDEO', '视频'], ['POLL', '投票'], ['ARTICLE', '文章']].map(([value,label]) =>
            <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: contentType === value }} onPress={() => setContentType(value)} style={styles.sourceTab}><Text style={{ color: contentType === value ? theme.colors.accent : theme.colors.textMuted }}>{label}</Text></Pressable>
          ) : SOURCES.map((entry) => <Pressable key={entry.type} accessibilityRole="tab" accessibilityState={{ selected: sourceType === entry.type }} onPress={() => { if (entry.type === sourceType) return; requestId.current += 1; busy.current = false; setPage(null); setError(null); setSourceType(entry.type) }} style={[styles.sourceTab, { borderColor: theme.colors.border, backgroundColor: sourceType === entry.type ? theme.colors.surfaceMuted : 'transparent' }]}><Text style={{ color: sourceType === entry.type ? theme.colors.text : theme.colors.textMuted }}>{entry.label}</Text></Pressable>)}
        </ScrollView>
        <View style={[styles.tabs, { borderBottomColor: theme.colors.border }]}>
          {tabs.map((entry) => <Pressable key={entry.status} accessibilityRole="tab" accessibilityState={{ selected: tab === entry.status }} onPress={() => selectTab(entry.status)} style={[styles.tab, tab === entry.status && { borderBottomColor: theme.colors.accent }]}><Text style={[styles.tabLabel, { color: tab === entry.status ? theme.colors.accent : theme.colors.textMuted }]}>{entry.label}{entry.status === 'PENDING' && page ? ` ${page.counts.pending}` : ''}</Text></Pressable>)}
        </View>
        {!postsOnly && sourceType === 'SALON' ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sourceTabs}>
          {[['', '全部分类'], ['CONCERT', '演唱会记录'], ['MOBILE_WALLPAPER', '手机壁纸'], ['DESKTOP_WALLPAPER', '电脑壁纸'], ['TIME_TRAVEL', '时光倒流二十年']].map(([value, label]) =>
            <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: salonCategory === value }}
              onPress={() => setSalonCategory(value)} style={styles.sourceTab}>
              <Text style={{ color: salonCategory === value ? theme.colors.accent : theme.colors.textMuted }}>{label}</Text>
            </Pressable>)}
        </ScrollView> : null}
        {loading && !page ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /></View> : null}
        {error && !page ? <View style={styles.center}><Text style={[styles.message, { color: theme.colors.textMuted }]}>{error}</Text><Pressable accessibilityRole="button" onPress={refresh} style={styles.retry}><Text style={{ color: theme.colors.accent }}>重试</Text></Pressable></View> : null}
        {page ? <FlatList
          data={page.items}
          keyExtractor={(item) => `${item.sourceType}:${item.id}`}
          renderItem={renderItem}
          onEndReached={loadMore}
          onEndReachedThreshold={0.35}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.accent} />}
          ListHeaderComponent={error ? <Pressable onPress={refresh} style={styles.footer}><Text style={{ color: theme.colors.accent }}>{error} · 点击重试</Text></Pressable> : null}
          ListEmptyComponent={<View style={styles.center}><Text style={[styles.message, { color: theme.colors.textMuted }]}>{tabs.find((entry) => entry.status === tab)?.empty}</Text></View>}
          ListFooterComponent={loadingMore ? <ActivityIndicator style={styles.footer} color={theme.colors.accent} /> : null}
          contentContainerStyle={styles.list}
        /> : null}
      </> : <View style={styles.center}>{access === 'checking' ? <ActivityIndicator color={theme.colors.accent} /> : <Text style={[styles.message, { color: theme.colors.textMuted }]}>{access === 'denied' ? '无权访问审核中心' : '暂时无法验证后台权限，请稍后重试'}</Text>}</View>}
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 32, lineHeight: 34 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  tabs: { height: 48, flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  sourceTabs: { paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  sourceTab: { minHeight: 38, paddingHorizontal: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, justifyContent: 'center' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabLabel: { fontSize: 14, fontWeight: '600' },
  list: { flexGrow: 1, paddingHorizontal: 16 },
  item: { minHeight: 112, flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  avatar: { width: 34, height: 34, borderRadius: 17 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  itemBody: { flex: 1, gap: 4 },
  meta: { fontSize: 11 },
  itemTitle: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  summary: { fontSize: 12, lineHeight: 17 },
  category: { fontSize: 11 },
  thumbnail: { width: 54, height: 54, borderRadius: 4 },
  center: { flex: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  message: { fontSize: 13, textAlign: 'center' },
  retry: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  footer: { padding: 16, alignItems: 'center' },
})
