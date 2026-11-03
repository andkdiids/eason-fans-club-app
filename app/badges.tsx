import { useCallback, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useReducedMotion, useSharedValue } from 'react-native-reanimated'
import { useFocusEffect, useRouter } from 'expo-router'
import { badgesApi } from '@/src/api/badges'
import { ApiError } from '@/src/api/client'
import { BadgeImage } from '@/src/components/BadgeImage'
import { BadgeGalleryCard } from '@/src/components/angel-gift/BadgeMaterial'
import { ErrorView } from '@/src/components/ErrorView'
import { LoadingView } from '@/src/components/LoadingView'
import { Screen } from '@/src/components/Screen'
import { badgeGalleryDisplay, filterBadges, swapBadgeIds, type BadgeFilter } from '@/src/lib/badges'
import type { BadgeCollection, EquippedBadge } from '@/src/types/badges'
import { useAppTheme } from '@/src/theme'

const filters: { key: BadgeFilter; label: string }[] = [
  { key: 'ALL', label: '全部' },
  { key: 'OWNED', label: '已获得' },
  { key: 'UNOWNED', label: '未获得' },
]

function EquipmentRow({ badge, index, total, pending, onMove, onUnequip }: { badge: EquippedBadge; index: number; total: number; pending: boolean; onMove: (from: number, to: number) => void; onUnequip: () => void }) {
  const theme = useAppTheme()
  return (
    <View style={[styles.equipmentRow, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
      <BadgeImage badge={badge} size={42} />
      <Text numberOfLines={1} style={[styles.equipmentName, { color: theme.colors.text }]}>{badge.name}</Text>
      <View style={styles.equipmentActions}>
        <Pressable accessibilityLabel="向前移动" disabled={pending || index === 0} onPress={() => onMove(index, index - 1)} style={[styles.orderButton, { borderColor: theme.colors.border, opacity: pending || index === 0 ? 0.35 : 1 }]}><Text style={{ color: theme.colors.text }}>↑</Text></Pressable>
        <Pressable accessibilityLabel="向后移动" disabled={pending || index === total - 1} onPress={() => onMove(index, index + 1)} style={[styles.orderButton, { borderColor: theme.colors.border, opacity: pending || index === total - 1 ? 0.35 : 1 }]}><Text style={{ color: theme.colors.text }}>↓</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={pending} onPress={onUnequip} style={[styles.unequipButton, { borderColor: theme.colors.danger, opacity: pending ? 0.5 : 1 }]}><Text style={{ color: theme.colors.danger, fontSize: 12 }}>取消</Text></Pressable>
      </View>
    </View>
  )
}

export default function BadgeCenterScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { width: windowWidth } = useWindowDimensions()
  const reducedMotion = useReducedMotion()
  const badgeMotionClock = useSharedValue(0)
  const [collection, setCollection] = useState<BadgeCollection | null>(null)
  const [filter, setFilter] = useState<BadgeFilter>('ALL')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [pending, setPending] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [mutationError, setMutationError] = useState<string | null>(null)
  const mutationLock = useRef(false)

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setErrorMessage(null)
    try {
      setCollection(await badgesApi.collection())
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : '勋章暂时无法加载')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useFocusEffect(useCallback(() => {
    void load()
  }, [load]))

  const runMutation = useCallback(async (action: () => Promise<unknown>) => {
    if (mutationLock.current) return
    mutationLock.current = true
    setPending(true)
    setMutationError(null)
    try {
      await action()
      await load(true)
    } catch (error) {
      // Always reload after a failed mutation so the UI returns to server state.
      await load(true)
      setMutationError(error instanceof ApiError ? error.message : '勋章状态更新失败，请稍后重试')
    } finally {
      mutationLock.current = false
      setPending(false)
    }
  }, [load])

  const moveEquipped = (from: number, to: number) => {
    if (!collection || pending) return
    const ids = collection.equippedBadges.map((badge) => badge.id)
    const nextIds = swapBadgeIds(ids, from, to)
    if (nextIds === ids || nextIds.every((id, index) => id === ids[index])) return
    void runMutation(() => badgesApi.reorder(nextIds))
  }

  if (loading && !collection) return <LoadingView label="正在加载我的勋章…" />
  if (errorMessage && !collection) return <Screen><ErrorView message={errorMessage} onRetry={() => void load()} /></Screen>
  if (!collection) return <Screen><ErrorView message="勋章暂时无法加载" onRetry={() => void load()} /></Screen>

  const items = filterBadges(collection.items, filter)
  const badgeCardWidth = Math.max(1, (windowWidth - 32 - 10) / 2)
  const header = (
    <View>
      <View style={styles.topBar}><Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.topTitle, { color: theme.colors.text }]}>我的勋章</Text><View style={styles.topSpacer} /></View>
      <View style={[styles.summary, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <Text style={[styles.title, { color: theme.colors.text }]}>我的勋章</Text>
        <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>服务端返回的公开收藏与获得状态</Text>
        <View style={styles.stats}><Text style={[styles.stat, { color: theme.colors.text }]}>{collection.obtainedCount} <Text style={{ color: theme.colors.textMuted }}>已获得</Text></Text><Text style={[styles.stat, { color: theme.colors.text }]}>{collection.visibleTotal} <Text style={{ color: theme.colors.textMuted }}>可见总数</Text></Text>{collection.completionPercentage !== undefined ? <Text style={[styles.stat, { color: theme.colors.text }]}>{collection.completionPercentage}% <Text style={{ color: theme.colors.textMuted }}>公开完成度</Text></Text> : null}</View>
      </View>
      <View style={styles.sectionHeader}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>当前佩戴 · {collection.equippedBadges.length} 枚</Text><Text style={[styles.sectionHint, { color: theme.colors.textMuted }]}>不限数量</Text></View>
      {collection.equippedBadges.length ? <View style={styles.equipmentList}>{collection.equippedBadges.map((badge, index) => <EquipmentRow key={badge.id} badge={badge} index={index} total={collection.equippedBadges.length} pending={pending} onMove={moveEquipped} onUnequip={() => void runMutation(() => badgesApi.unequip(badge.id))} />)}</View> : <Text style={[styles.emptyEquipment, { color: theme.colors.textMuted }]}>还没有佩戴勋章</Text>}
      {collection.seriesCompletions?.length ? <><Text style={[styles.sectionTitle, { color: theme.colors.text, marginTop: 20 }]}>勋章系列</Text><View style={styles.seriesList}>{collection.seriesCompletions.map((entry) => <Pressable key={entry.series.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/badge-series/[seriesId]', params: { seriesId: entry.series.id } })} style={[styles.seriesRow, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}><View style={styles.seriesText}><Text style={[styles.seriesName, { color: theme.colors.text }]}>{entry.series.name}</Text><Text numberOfLines={2} style={[styles.sectionHint, { color: theme.colors.textMuted }]}>{entry.series.description || '查看系列勋章'}</Text></View><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>{entry.collected}/{entry.total} · {entry.percentage}% ›</Text></Pressable>)}</View></> : null}
      <View style={styles.sectionHeader}><Text style={[styles.sectionTitle, { color: theme.colors.text, marginTop: 20 }]}>勋章列表</Text></View>
      <View style={styles.filterRow}>{filters.map((option) => <Pressable key={option.key} accessibilityRole="button" onPress={() => setFilter(option.key)} style={[styles.filter, { borderColor: filter === option.key ? theme.colors.accent : theme.colors.border, backgroundColor: filter === option.key ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: filter === option.key ? theme.colors.accent : theme.colors.textMuted, fontSize: 13, fontWeight: '600' }}>{option.label}</Text></Pressable>)}</View>
      {mutationError ? <Text style={[styles.inlineError, { color: theme.colors.danger }]}>{mutationError}</Text> : null}
      {errorMessage ? <Text style={[styles.inlineError, { color: theme.colors.danger }]}>{errorMessage}</Text> : null}
    </View>
  )

  return (
    <Screen edges={['top']}>
      <FlatList
        contentContainerStyle={styles.list}
        data={items}
        numColumns={2}
        columnWrapperStyle={styles.badgeRow}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.emptyList} /> : <Text style={[styles.noItems, { color: theme.colors.textMuted }]}>当前筛选下没有勋章</Text>}
        ListFooterComponent={pending ? <ActivityIndicator color={theme.colors.accent} style={styles.footer} /> : null}
        onRefresh={() => void load(true)}
        refreshing={refreshing}
        renderItem={({ item }) => {
          const display = badgeGalleryDisplay(item)
          return <BadgeGalleryCard
            badge={display.badge}
            width={badgeCardWidth}
            active={false}
            quality={2}
            clock={badgeMotionClock}
            reduced={Boolean(reducedMotion)}
            allowUnownedPress={!display.badge.isOwned && display.canOpenDetails}
            statusLabel={display.statusLabel}
            description={display.description}
            onPress={() => router.push({ pathname: '/badges/[badgeId]', params: { badgeId: item.id } })}
          />
        }}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingBottom: 28 },
  badgeRow: { gap: 10 },
  topBar: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  topTitle: { fontSize: 17, fontWeight: '800' },
  topSpacer: { width: 48 },
  summary: { padding: 18, borderWidth: 1, borderRadius: 4 },
  title: { fontSize: 24, fontWeight: '800' },
  subtitle: { marginTop: 5, fontSize: 13 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 16 },
  stat: { fontSize: 13, fontWeight: '800' },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 17, fontWeight: '800', marginTop: 16 },
  sectionHint: { fontSize: 12 },
  equipmentList: { gap: 7, marginTop: 9 },
  equipmentRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderWidth: 1, borderRadius: 4 },
  equipmentName: { flex: 1, fontSize: 13, fontWeight: '700' },
  equipmentActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  orderButton: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 3 },
  unequipButton: { paddingHorizontal: 7, paddingVertical: 7, borderWidth: 1, borderRadius: 3 },
  emptyEquipment: { marginTop: 8, fontSize: 13 },
  seriesList: { gap: 7, marginTop: 9 },
  seriesRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderWidth: 1, borderRadius: 4 },
  seriesText: { flex: 1, minWidth: 0 },
  seriesName: { fontSize: 14, fontWeight: '800' },
  filterRow: { flexDirection: 'row', gap: 8, marginTop: 9, marginBottom: 10 },
  filter: { paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderRadius: 3 },
  inlineError: { marginTop: 8, fontSize: 13 },
  noItems: { paddingVertical: 24, textAlign: 'center', fontSize: 13 },
  emptyList: { paddingVertical: 30 },
  footer: { paddingVertical: 16 },
})
