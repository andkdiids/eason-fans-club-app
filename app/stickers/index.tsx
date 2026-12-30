import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { stickersApi, type StickerStorePack, type StickerStoreSort } from '@/src/api/stickers'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { RemoteImage } from '@/src/components/RemoteImage'
import { Screen } from '@/src/components/Screen'
import { MarketCategoryTabs, useMarketCategoryChange } from '@/src/components/MarketCategoryTabs'
import { HorizontalTabSwipe } from '@/src/components/HorizontalTabSwipe'
import { useAppTheme } from '@/src/theme'

const SORTS: readonly [StickerStoreSort, string][] = [['hot', '热门'], ['new', '最新'], ['official', '官方']]

export default function StickerStoreScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, sessionGeneration } = useAuth()
  const [sort, setSort] = useState<StickerStoreSort>('hot')
  const [category, setCategory] = useState<string | null>(null)
  const [categories, setCategories] = useState<string[]>([])
  const [packs, setPacks] = useState<StickerStorePack[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busyPack, setBusyPack] = useState<string | null>(null)
  const requestVersion = useRef(0)
  const onMarketChange = useMarketCategoryChange('stickers', !busyPack)
  const loadInFlight = useRef(false)
  const addInFlight = useRef(false)
  const currentGeneration = useRef(sessionGeneration)
  const mounted = useRef(true)

  const load = useCallback(async (refresh = false, nextPage = 1) => {
    if (nextPage > 1 && loadInFlight.current) return
    loadInFlight.current = true
    const version = ++requestVersion.current
    const generation = apiClient.getSessionGeneration()
    if (refresh) setRefreshing(true)
    else if (nextPage > 1) setLoadingMore(true)
    else setLoading(true)
    setError(null)
    try {
      const response = await stickersApi.list({ sort, category, page: nextPage })
      if (version !== requestVersion.current || generation !== apiClient.getSessionGeneration()) return
      setPacks((current) => nextPage === 1 ? response.packs : [...current, ...response.packs.filter((item) => !current.some((existing) => existing.id === item.id))])
      setCategories(response.categories)
      setPage(response.page)
      setTotal(response.total)
    } catch (cause) {
      if (version === requestVersion.current && generation === apiClient.getSessionGeneration()) setError(getUserFacingErrorMessage(cause, '表情包商店暂时无法读取'))
    } finally {
      if (version === requestVersion.current) { loadInFlight.current = false; setLoading(false); setRefreshing(false); setLoadingMore(false) }
    }
  }, [category, sort])

  useEffect(() => {
    if (currentGeneration.current !== sessionGeneration) {
      currentGeneration.current = sessionGeneration
      addInFlight.current = false
      setBusyPack(null)
    }
    setPacks([])
    setPage(1)
    setTotal(0)
    if (status === 'authenticated') void load()
    return () => { requestVersion.current += 1; loadInFlight.current = false }
  }, [load, sessionGeneration, status])
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const addPack = async (pack: StickerStorePack) => {
    if (busyPack || addInFlight.current) return
    addInFlight.current = true
    const generation = apiClient.getSessionGeneration()
    const isCurrent = () => mounted.current && generation === apiClient.getSessionGeneration()
    setBusyPack(pack.id)
    try {
      await stickersApi.add(pack.id)
      if (isCurrent()) setPacks((current) => current.map((item) => item.id === pack.id ? { ...item, added: true } : item))
    } catch (cause) {
      if (isCurrent()) setError(getUserFacingErrorMessage(cause, '添加失败，请稍后重试'))
    } finally { if (isCurrent()) { addInFlight.current = false; setBusyPack(null) } }
  }

  if (status === 'unauthenticated') return <Screen edges={['top']}><View style={styles.center}><Text style={[styles.title, { color: theme.colors.text }]}>跳蚤市场</Text><Text style={{ color: theme.colors.textMuted }}>登录后查看并收藏商品</Text><Pressable accessibilityRole="button" onPress={() => router.push('/(auth)/login')} style={[styles.primaryButton, { backgroundColor: theme.colors.accent }]}><Text style={[styles.primaryText, { color: theme.colors.surface }]}>去登录</Text></Pressable></View></Screen>

  const marketHeader = <View>
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.headerAction}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable>
      <Text style={[styles.headerTitle, { color: theme.colors.text }]}>跳蚤市场</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push('/stickers/library' as never)} style={styles.headerAction}><Text style={{ color: theme.colors.accent }}>我的表情库</Text></Pressable>
    </View>
    <MarketCategoryTabs selected="stickers" enabled={!busyPack} onChange={onMarketChange}/>
  </View>

  const header = <View>
    <View style={styles.sortRow}>{SORTS.map(([value, label]) => <Pressable accessibilityRole="tab" accessibilityState={{ selected: sort === value }} key={value} onPress={() => setSort(value)} style={[styles.pill, { borderColor: theme.colors.border, backgroundColor: sort === value ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: sort === value ? theme.colors.accent : theme.colors.textMuted, fontWeight: '600' }}>{label}</Text></Pressable>)}</View>
    {categories.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}><Pressable accessibilityRole="button" accessibilityState={{ selected: category === null }} onPress={() => setCategory(null)} style={[styles.category, { borderBottomColor: category === null ? theme.colors.accent : 'transparent' }]}><Text style={{ color: category === null ? theme.colors.accent : theme.colors.textMuted }}>全部</Text></Pressable>{categories.map((item) => <Pressable accessibilityRole="button" accessibilityState={{ selected: category === item }} key={item} onPress={() => setCategory(item)} style={[styles.category, { borderBottomColor: category === item ? theme.colors.accent : 'transparent' }]}><Text style={{ color: category === item ? theme.colors.accent : theme.colors.textMuted }}>{item}</Text></Pressable>)}</ScrollView> : null}
    {error && packs.length ? <Text accessibilityRole="alert" style={[styles.inlineError, { color: theme.colors.danger }]}>{error}</Text> : null}
  </View>

  return <Screen edges={['top']}>
    {marketHeader}
    {header}
    <HorizontalTabSwipe index={0} count={2} enabled={!busyPack} onChange={onMarketChange} style={styles.viewport}>
    {loading && !packs.length ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在读取上架表情包…</Text></View> : error && !packs.length ? <ErrorView message={error} onRetry={() => void load()} /> : <FlatList
      key={`${sort}:${category ?? ''}`}
      data={packs}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
      onEndReached={() => { if (!loading && !refreshing && !loadingMore && page * 24 < total) void load(false, page + 1) }}
      onEndReachedThreshold={0.45}
      ListEmptyComponent={<View style={styles.empty}><Text style={{ color: theme.colors.textMuted }}>目前没有已上架的表情包</Text></View>}
      ListFooterComponent={loadingMore ? <ActivityIndicator color={theme.colors.accent} style={{ padding: 16 }} /> : <View style={{ height: 24 }} />}
      renderItem={({ item }) => <View style={[styles.pack, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`查看表情包：${item.name}`} style={styles.packDetails} onPress={() => router.push({ pathname: '/stickers/[packId]', params: { packId: item.id } })}>
          <RemoteImage uri={item.coverUrl || item.iconUrl} label={item.name} resizeMode="contain" style={[styles.cover, { backgroundColor: theme.colors.surfaceMuted }]} />
          <View style={styles.packCopy}><Text numberOfLines={1} style={[styles.packName, { color: theme.colors.text }]}>{item.name}</Text><Text numberOfLines={1} style={[styles.description, { color: theme.colors.textMuted }]}>{item.description || '查看合集中的表情预览'}</Text><Text style={[styles.stats, { color: theme.colors.textMuted }]}>{item.stickerCount} 张 · {item.isOfficial ? '官方' : '创作者'}</Text></View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={item.added ? `${item.name} 已添加` : `添加 ${item.name} 到表情库`} accessibilityState={{ disabled: item.added || Boolean(busyPack), busy: busyPack === item.id }} disabled={item.added || Boolean(busyPack)} onPress={() => void addPack(item)} style={[styles.addButton, { borderColor: theme.colors.border, backgroundColor: item.added ? theme.colors.surfaceMuted : theme.colors.accentSoft }]}>
          {busyPack === item.id ? <ActivityIndicator size="small" color={theme.colors.accent} /> : <Text style={{ color: theme.colors.accent, fontWeight: '700', fontSize: 12 }}>{item.added ? '已添加' : '添加'}</Text>}
        </Pressable>
      </View>}
    />}
    </HorizontalTabSwipe>
  </Screen>
}

const styles = StyleSheet.create({
  header: { minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  headerAction: { minWidth: 76, minHeight: 44, justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  intro: { paddingHorizontal: 18, paddingTop: 16, fontSize: 13, lineHeight: 20 },
  sortRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingVertical: 8 },
  pill: { minHeight: 36, paddingHorizontal: 15, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  categories: { paddingHorizontal: 18, gap: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5E7EB' },
  category: { minHeight: 42, justifyContent: 'center', borderBottomWidth: 2 },
  viewport: { flex: 1 },
  list: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 16, gap: 8 },
  pack: { flexDirection: 'row', alignItems: 'center', padding: 8, gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 },
  packDetails: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9 },
  cover: { width: 62, height: 62, borderRadius: 5 },
  packCopy: { flex: 1, minWidth: 0, gap: 3 },
  packName: { fontSize: 14, fontWeight: '700' },
  description: { fontSize: 12, lineHeight: 16 },
  stats: { fontSize: 11, lineHeight: 15 },
  addButton: { minHeight: 44, minWidth: 66, paddingHorizontal: 7, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  inlineError: { paddingHorizontal: 18, paddingBottom: 8, fontSize: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  title: { fontSize: 20, fontWeight: '700' },
  primaryButton: { minHeight: 44, paddingHorizontal: 20, borderRadius: 8, justifyContent: 'center' },
  primaryText: { fontWeight: '700' },
  empty: { padding: 32, alignItems: 'center' },
})
