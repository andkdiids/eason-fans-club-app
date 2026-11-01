import { getUserFacingErrorMessage } from '@/src/api/client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { stickersApi, type StickerStorePack, type StickerStoreSort } from '@/src/api/stickers'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { RemoteImage } from '@/src/components/RemoteImage'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

const SORTS: readonly [StickerStoreSort, string][] = [['hot', '热门'], ['new', '最新'], ['official', '官方']]

export default function StickerStoreScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status } = useAuth()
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

  const load = useCallback(async (refresh = false, nextPage = 1) => {
    const version = ++requestVersion.current
    if (refresh) setRefreshing(true)
    else if (nextPage > 1) setLoadingMore(true)
    else setLoading(true)
    setError(null)
    try {
      const response = await stickersApi.list({ sort, category, page: nextPage })
      if (version !== requestVersion.current) return
      setPacks((current) => nextPage === 1 ? response.packs : [...current, ...response.packs.filter((item) => !current.some((existing) => existing.id === item.id))])
      setCategories(response.categories)
      setPage(response.page)
      setTotal(response.total)
    } catch (cause) {
      if (version === requestVersion.current) setError(getUserFacingErrorMessage(cause, '表情包商店暂时无法读取'))
    } finally {
      if (version === requestVersion.current) { setLoading(false); setRefreshing(false); setLoadingMore(false) }
    }
  }, [category, sort])

  useEffect(() => { void load() }, [load])
  useEffect(() => () => { requestVersion.current += 1 }, [])

  const addPack = async (pack: StickerStorePack) => {
    if (busyPack) return
    setBusyPack(pack.id)
    try {
      await stickersApi.add(pack.id)
      setPacks((current) => current.map((item) => item.id === pack.id ? { ...item, added: true } : item))
    } catch (cause) {
      setError(getUserFacingErrorMessage(cause, '添加失败，请稍后重试'))
    } finally { setBusyPack(null) }
  }

  if (status === 'unauthenticated') return <Screen edges={['top']}><View style={styles.center}><Text style={[styles.title, { color: theme.colors.text }]}>表情包商店</Text><Text style={{ color: theme.colors.textMuted }}>登录后查看并添加表情包</Text><Pressable accessibilityRole="button" onPress={() => router.push('/(auth)/login')} style={[styles.primaryButton, { backgroundColor: theme.colors.accent }]}><Text style={[styles.primaryText, { color: theme.colors.surface }]}>去登录</Text></Pressable></View></Screen>

  const header = <View>
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.headerAction}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable>
      <Text style={[styles.headerTitle, { color: theme.colors.text }]}>表情包商店</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push('/stickers/library' as never)} style={styles.headerAction}><Text style={{ color: theme.colors.accent }}>我的表情库</Text></Pressable>
    </View>
    <Text style={[styles.intro, { color: theme.colors.textMuted }]}>浏览真实上架的表情包，添加后可在表情库中使用。</Text>
    <View style={styles.sortRow}>{SORTS.map(([value, label]) => <Pressable accessibilityRole="tab" accessibilityState={{ selected: sort === value }} key={value} onPress={() => setSort(value)} style={[styles.pill, { borderColor: theme.colors.border, backgroundColor: sort === value ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: sort === value ? theme.colors.accent : theme.colors.textMuted, fontWeight: '600' }}>{label}</Text></Pressable>)}</View>
    {categories.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}><Pressable accessibilityRole="button" accessibilityState={{ selected: category === null }} onPress={() => setCategory(null)} style={[styles.category, { borderBottomColor: category === null ? theme.colors.accent : 'transparent' }]}><Text style={{ color: category === null ? theme.colors.accent : theme.colors.textMuted }}>全部</Text></Pressable>{categories.map((item) => <Pressable accessibilityRole="button" accessibilityState={{ selected: category === item }} key={item} onPress={() => setCategory(item)} style={[styles.category, { borderBottomColor: category === item ? theme.colors.accent : 'transparent' }]}><Text style={{ color: category === item ? theme.colors.accent : theme.colors.textMuted }}>{item}</Text></Pressable>)}</ScrollView> : null}
    {error && packs.length ? <Text accessibilityRole="alert" style={[styles.inlineError, { color: theme.colors.danger }]}>{error}</Text> : null}
  </View>

  return <Screen edges={['top']}>
    {loading && !packs.length ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在读取上架表情包…</Text></View> : error && !packs.length ? <><View style={[styles.header, { borderBottomColor: theme.colors.border }]}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.headerAction}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable><Text style={[styles.headerTitle, { color: theme.colors.text }]}>表情包商店</Text><View style={styles.headerAction} /></View><ErrorView message={error} onRetry={() => void load()} /></> : <FlatList
      data={packs}
      keyExtractor={(item) => item.id}
      numColumns={2}
      columnWrapperStyle={styles.row}
      contentContainerStyle={styles.list}
      ListHeaderComponent={header}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
      onEndReached={() => { if (!loadingMore && page * 24 < total) void load(false, page + 1) }}
      onEndReachedThreshold={0.45}
      ListEmptyComponent={<View style={styles.empty}><Text style={{ color: theme.colors.textMuted }}>目前没有已上架的表情包</Text></View>}
      ListFooterComponent={loadingMore ? <ActivityIndicator color={theme.colors.accent} style={{ padding: 16 }} /> : <View style={{ height: 24 }} />}
      renderItem={({ item }) => <View style={[styles.pack, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`查看表情包：${item.name}`} onPress={() => router.push({ pathname: '/stickers/[packId]', params: { packId: item.id } })}>
          <RemoteImage uri={item.coverUrl || item.iconUrl} label={item.name} style={styles.cover} />
          <View style={styles.packCopy}><Text numberOfLines={1} style={[styles.packName, { color: theme.colors.text }]}>{item.name}</Text><Text numberOfLines={2} style={[styles.description, { color: theme.colors.textMuted }]}>{item.description || '查看合集中的表情预览'}</Text><Text style={[styles.stats, { color: theme.colors.textMuted }]}>{item.stickerCount} 张 · {item.isOfficial ? '官方' : '创作者'}</Text></View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: item.added || busyPack === item.id }} disabled={item.added || busyPack === item.id} onPress={() => void addPack(item)} style={[styles.addButton, { borderColor: theme.colors.border, backgroundColor: item.added ? theme.colors.surfaceMuted : theme.colors.accentSoft }]}>
          {busyPack === item.id ? <ActivityIndicator size="small" color={theme.colors.accent} /> : <Text style={{ color: theme.colors.accent, fontWeight: '700' }}>{item.added ? '已添加' : '添加到表情库'}</Text>}
        </Pressable>
      </View>}
    />}
  </Screen>
}

const styles = StyleSheet.create({
  header: { minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  headerAction: { minWidth: 76, minHeight: 44, justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  intro: { paddingHorizontal: 18, paddingTop: 16, fontSize: 13, lineHeight: 20 },
  sortRow: { flexDirection: 'row', gap: 9, paddingHorizontal: 18, paddingVertical: 14 },
  pill: { minHeight: 36, paddingHorizontal: 15, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  categories: { paddingHorizontal: 18, gap: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5E7EB' },
  category: { minHeight: 42, justifyContent: 'center', borderBottomWidth: 2 },
  list: { paddingBottom: 16 },
  row: { gap: 12, paddingHorizontal: 14, paddingTop: 12 },
  pack: { flex: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, overflow: 'hidden' },
  cover: { width: '100%', aspectRatio: 1, borderRadius: 0 },
  packCopy: { paddingHorizontal: 10, paddingTop: 9, gap: 4 },
  packName: { fontSize: 14, fontWeight: '700' },
  description: { minHeight: 34, fontSize: 11, lineHeight: 16 },
  stats: { fontSize: 10, marginTop: 2 },
  addButton: { minHeight: 40, margin: 9, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  inlineError: { paddingHorizontal: 18, paddingBottom: 8, fontSize: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  title: { fontSize: 20, fontWeight: '700' },
  primaryButton: { minHeight: 44, paddingHorizontal: 20, borderRadius: 8, justifyContent: 'center' },
  primaryText: { fontWeight: '700' },
  empty: { padding: 32, alignItems: 'center' },
})
