import { useCallback, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import { useFocusEffect, useRouter } from 'expo-router'
import { badgesApi } from '@/src/api/badges'
import { badgeSeriesProgressLabel, badgeSeriesProgressUi } from '@/src/lib/badge-series-progress'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { BadgeGalleryCard, OwnedBadgeViewer } from '@/src/components/angel-gift/BadgeMaterial'
import { useAngelGiftMotion } from '@/src/components/angel-gift/useAngelGiftMotion'
import { BadgeImage } from '@/src/components/BadgeImage'
import { ErrorView } from '@/src/components/ErrorView'
import { LoadingView } from '@/src/components/LoadingView'
import { Screen } from '@/src/components/Screen'
import { badgeGalleryDisplay, canEquipBadge, filterBadges, sortBadgesByObtainedTime, seriesPreviewBadge, swapBadgeIds, type BadgeFilter } from '@/src/lib/badges'
import { getBadgeRarityLabel } from '@/src/lib/angel-gift-material'
import type { Badge, BadgeCollection, EquippedBadge } from '@/src/types/badges'
import { useAppTheme } from '@/src/theme'

const filters: { key: BadgeFilter; label: string }[] = [
  { key: 'ALL', label: '全部' },
  { key: 'OWNED', label: '已获得' },
  { key: 'UNOWNED', label: '未获得' },
]

function EquipmentRow({ badge, index, total, pending, onMove }: { badge: EquippedBadge; index: number; total: number; pending: boolean; onMove: (from: number, to: number) => void }) {
  const theme = useAppTheme()
  return (
    <View style={[styles.equipmentRow, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
      <BadgeImage badge={badge} size={42} />
      <Text numberOfLines={1} style={[styles.equipmentName, { color: theme.colors.text }]}>{badge.name}</Text>
      <View style={styles.equipmentActions}>
        <Pressable accessibilityLabel="向前移动" disabled={pending || index === 0} onPress={() => onMove(index, index - 1)} style={[styles.orderButton, { borderColor: theme.colors.border, opacity: pending || index === 0 ? 0.35 : 1 }]}><Text style={{ color: theme.colors.text }}>↑</Text></Pressable>
        <Pressable accessibilityLabel="向后移动" disabled={pending || index === total - 1} onPress={() => onMove(index, index + 1)} style={[styles.orderButton, { borderColor: theme.colors.border, opacity: pending || index === total - 1 ? 0.35 : 1 }]}><Text style={{ color: theme.colors.text }}>↓</Text></Pressable>
      </View>
    </View>
  )
}

export default function BadgeCenterScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { width: windowWidth, fontScale } = useWindowDimensions()
  const reduced = useReducedMotion()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showOrder, setShowOrder] = useState(false)
  const [showSeries, setShowSeries] = useState(false)
  const [detailsVisible, setDetailsVisible] = useState(false)
  const [detail, setDetail] = useState<Badge | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const detailRequest = useRef(0)
  const motion = useAngelGiftMotion(false, Boolean(reduced), Boolean(selectedId), Boolean(selectedId))
  const [collection, setCollection] = useState<BadgeCollection | null>(null)
  const [filter, setFilter] = useState<BadgeFilter>('ALL')
  const [sortByObtained, setSortByObtained] = useState(false)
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
      setErrorMessage(getUserFacingErrorMessage(error, '勋章暂时无法加载'))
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
      setMutationError(getUserFacingErrorMessage(error, '勋章状态更新失败，请稍后重试'))
    } finally {
      mutationLock.current = false
      setPending(false)
    }
  }, [load])

  const toggleEquip = (badge: Badge) => {
    if (badge.isEquipped && !pending) void runMutation(() => badgesApi.unequip(badge.id))
    else if (!badge.isEquipped && canEquipBadge(badge) && !pending) void runMutation(() => badgesApi.equip(badge.id))
  }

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

  const filtered = filterBadges(collection.items, filter)
  const items = sortByObtained ? sortBadgesByObtainedTime(filtered) : filtered
  const selected = collection.items.find((badge) => badge.id === selectedId) ?? null
  const selectedDisplay = selected ? badgeGalleryDisplay(selected) : null
  const galleryWidth = Math.min(windowWidth, 680)
  const columns = galleryWidth >= 360 && fontScale < 1.2 ? 3 : 2
  const cardWidth = Math.max(1, (galleryWidth - 28 - (columns - 1) * 8) / columns)
  const closeViewer = () => { detailRequest.current += 1; setSelectedId(null); setDetailsVisible(false); setDetail(null); setDetailError(null) }
  const openDetails = async () => {
    if (!selected) return
    if (selectedDisplay?.badge.isHidden && !selectedDisplay.badge.isOwned) { detailRequest.current += 1; setDetailsVisible(true); setDetail(null); setDetailLoading(false); setDetailError('该勋章尚未揭晓'); return }
    const request = ++detailRequest.current
    setDetailsVisible(true); setDetail(null); setDetailError(null); setDetailLoading(true)
    try { const response = await badgesApi.detail(selected.id); if (detailRequest.current === request) setDetail(response.badge) }
    catch (error) { if (detailRequest.current === request) setDetailError(getUserFacingErrorMessage(error, '勋章详情暂时无法加载')) }
    finally { if (detailRequest.current === request) setDetailLoading(false) }
  }
  const backFromDetails = () => { detailRequest.current += 1; setDetailsVisible(false); setDetailLoading(false) }
  const stats = [{ value: collection.obtainedCount, label: '已获得' }, { value: collection.visibleTotal, label: '可见总数' }, ...(collection.completionPercentage !== undefined ? [{ value: collection.completionPercentage + '%', label: '公开完成度' }] : [])]
  const header = (
    <View>
      <View style={styles.topBar}><Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.topTitle, { color: theme.colors.text }]}>我的勋章</Text><View style={styles.topSpacer} /></View>

      <View style={[styles.summary, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <View style={styles.stats}>{stats.map((stat, index) => <View key={stat.label} style={[styles.statCell, index > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.colors.border }]}>
          <Text style={[styles.statValue, { color: theme.colors.text }]}>{stat.value}</Text><Text style={[styles.statLabel, { color: theme.colors.textMuted }]}>{stat.label}</Text>
        </View>)}</View>
      </View>
      {collection.equippedBadges.length > 1 ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: showOrder }} onPress={() => setShowOrder((value) => !value)} style={styles.manageOrder}><Text style={[styles.linkLabel, { color: theme.colors.accent }]}>{showOrder ? '收起佩戴顺序' : '管理佩戴顺序'} {showOrder ? '⌃' : '›'}</Text></Pressable> : null}
      {showOrder ? <View style={styles.equipmentList}>{collection.equippedBadges.map((badge, index) => <EquipmentRow key={badge.id} badge={badge} index={index} total={collection.equippedBadges.length} pending={pending} onMove={moveEquipped} />)}</View> : null}
      {collection.seriesCompletions?.length ? <>
        <View style={styles.sectionHeader}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>勋章系列</Text><Pressable accessibilityRole="button" accessibilityLabel={showSeries ? '收起勋章系列' : '展开勋章系列'} accessibilityState={{ expanded: showSeries }} onPress={() => setShowSeries(value => !value)} hitSlop={8}><Text style={[styles.sectionHint, { color: theme.colors.accent }]}>{collection.seriesCompletions.length} 个系列 · {showSeries ? '收起' : '展开'}</Text></Pressable></View>
        {showSeries ? <View style={[styles.seriesList, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
          {collection.seriesCompletions.map((entry, index) => {
            const progress = badgeSeriesProgressUi(entry)
            const thumbnail = seriesPreviewBadge(collection.items, entry.series.id)
            return <Pressable key={entry.series.id} accessibilityRole="button" accessibilityLabel={entry.series.name + '，' + badgeSeriesProgressLabel(entry)} onPress={() => router.push({ pathname: '/badge-series/[seriesId]', params: { seriesId: entry.series.id } })} style={({ pressed }) => [styles.seriesRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border }, pressed && { backgroundColor: theme.colors.surfaceMuted }]}>
              <View style={[styles.seriesThumb, { backgroundColor: theme.colors.surfaceMuted }]}>{thumbnail ? <BadgeImage badge={thumbnail} size={29} /> : <Text style={{ color: theme.colors.textMuted, fontSize: 18 }}>◆</Text>}</View>
              <View style={styles.seriesText}><Text numberOfLines={1} style={[styles.seriesName, { color: theme.colors.text }]}>{entry.series.name}</Text>{entry.series.description ? <Text numberOfLines={1} style={[styles.seriesDescription, { color: theme.colors.textMuted }]}>{entry.series.description}</Text> : null}</View>
              <View style={styles.seriesStatus}><Text numberOfLines={1} style={[styles.seriesProgress, { color: progress.complete ? theme.colors.success : theme.colors.accent }]}>{progress.percentage === null ? progress.summary : badgeSeriesProgressLabel(entry)}</Text>{progress.percentage === null && progress.status ? <Text style={[styles.seriesSecondary, { color: theme.colors.textMuted }]}>{progress.status}</Text> : null}
                {progress.percentage !== null ? <View style={[styles.seriesTrack, { backgroundColor: theme.colors.surfaceMuted }]}><View style={[styles.seriesFill, { backgroundColor: progress.complete ? theme.colors.success : theme.colors.accent, width: (progress.percentage + '%') as `${number}%` }]} /></View> : null}
              </View><Text style={[styles.seriesChevron, { color: theme.colors.textMuted }]}>›</Text>
            </Pressable>
          })}
        </View> : null}
      </> : null}
      <View style={styles.sectionHeader}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>勋章列表</Text><Pressable accessibilityRole="button" accessibilityState={{ selected: sortByObtained }} accessibilityLabel="切换获取时间排序" onPress={() => setSortByObtained(value => !value)} hitSlop={8}><Text style={[styles.sectionHint, { color: theme.colors.accent }]}>{sortByObtained ? '获取时间 ↓' : '默认排序'} · {items.length} 枚</Text></Pressable></View>
      <View style={styles.filterRow}>{filters.map((option) => <Pressable key={option.key} accessibilityRole="button" accessibilityState={{ selected: filter === option.key }} onPress={() => setFilter(option.key)} style={[styles.filter, { borderColor: filter === option.key ? theme.colors.accent : theme.colors.border, backgroundColor: filter === option.key ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: filter === option.key ? theme.colors.accent : theme.colors.textMuted, fontSize: 13, fontWeight: '600' }}>{option.label}</Text></Pressable>)}</View>
      {mutationError ? <Text style={[styles.inlineError, { color: theme.colors.danger }]}>{mutationError}</Text> : null}
      {errorMessage ? <Text style={[styles.inlineError, { color: theme.colors.danger }]}>{errorMessage}</Text> : null}
    </View>
  )

  return (
    <Screen edges={['top']}>
      <FlatList
        contentContainerStyle={styles.list}
        data={items}
        key={'gallery-' + columns}
        numColumns={columns}
        style={styles.galleryList}
        columnWrapperStyle={styles.badgeRow}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.emptyList} /> : <Text style={[styles.noItems, { color: theme.colors.textMuted }]}>当前筛选下没有勋章</Text>}
        ListFooterComponent={pending ? <ActivityIndicator color={theme.colors.accent} style={styles.footer} /> : null}
        onRefresh={() => void load(true)}
        refreshing={refreshing}
        renderItem={({ item }) => { const display = badgeGalleryDisplay(item); return <BadgeGalleryCard badge={display.badge} width={cardWidth} compact={columns === 3} active={false} quality={2} clock={motion.clock} reduced={Boolean(reduced)} allowUnownedPress={!display.badge.isOwned && display.canOpenDetails} allowHiddenPress statusLabel={display.statusLabel} description={columns === 2 ? display.description : undefined} onPress={() => { setSelectedId(item.id); setDetailsVisible(false); setMutationError(null) }} /> }}
        ItemSeparatorComponent={() => <View style={{ height: 6 }} />}
      />
      {selected && selectedDisplay ? <OwnedBadgeViewer
        badge={selectedDisplay.badge} reduced={Boolean(reduced)} enabled={motion.sensorActive} clock={motion.clock} onClose={closeViewer}
        statusLabel={selectedDisplay.statusLabel} description={selectedDisplay.description}
        detailsVisible={detailsVisible} onDetailsBack={backFromDetails}
        controls={<>
          {selected.status === 'OBTAINED' && (selected.isEquipped || canEquipBadge(selected)) ? <Pressable accessibilityRole="button" disabled={pending} onPress={() => toggleEquip(selected)} style={[styles.viewerButton, { backgroundColor: theme.colors.accent, opacity: pending ? 0.5 : 1 }]}><Text style={styles.viewerButtonText}>{pending ? '处理中…' : selected.isEquipped ? '取消佩戴' : '佩戴'}</Text></Pressable> : null}
          <Pressable accessibilityRole="button" onPress={() => void openDetails()} style={styles.viewerDetailButton}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>获取条件 · 详情</Text></Pressable>
          {mutationError || errorMessage ? <Text style={[styles.viewerError, { color: theme.colors.danger }]}>{mutationError || errorMessage}</Text> : null}
        </>}
        details={<>
          <View style={styles.detailsHeader}><Pressable accessibilityRole="button" onPress={backFromDetails} style={styles.detailAction}><Text style={{ color: theme.colors.accent }}>‹ 返回卡片</Text></Pressable><Pressable accessibilityRole="button" onPress={closeViewer} style={styles.detailAction}><Text style={{ color: theme.colors.accent }}>关闭</Text></Pressable></View>
          {detailLoading ? <ActivityIndicator color={theme.colors.accent} /> : detailError ? <><Text style={{ color: theme.colors.danger }}>{detailError}</Text>{selectedDisplay.badge.isHidden && !selectedDisplay.badge.isOwned ? null : <Pressable accessibilityRole="button" onPress={() => void openDetails()} style={styles.detailAction}><Text style={{ color: theme.colors.accent }}>重试</Text></Pressable>}</> : detail ? <ScrollView><Text style={[styles.detailsTitle, { color: theme.colors.text }]}>{detail.name}</Text>{[
            ['稀有度', getBadgeRarityLabel(detail.rarity)],
            ['获得状态', badgeGalleryDisplay(detail).statusLabel],
            ['描述', detail.description],
            ['获取条件', detail.acquisitionDescription],
            ['获取方式', detail.grantType === 'AUTO' ? '自动' : detail.grantType === 'MANUAL' ? '手动' : '活动'],
            ['所属系列', detail.series?.name],
            ['获得时间', detail.obtainedAt],
            ['有效期', detail.expiresAt || (detail.validityType === 'PERMANENT' ? '永久' : detail.validityDays ? String(detail.validityDays) + ' 天' : null)],
          ].filter((entry) => Boolean(entry[1])).map(([label, value]) => <View key={label} style={styles.detailRow}><Text style={{ color: theme.colors.textMuted }}>{label}</Text><Text style={[styles.detailValue, { color: theme.colors.text }]}>{value}</Text></View>)}</ScrollView> : null}
        </>}
      /> : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  galleryList: { maxWidth: 680, width: '100%', alignSelf: 'center' },
  list: { paddingHorizontal: 14, paddingBottom: 28 },
  badgeRow: { gap: 8 },
  manageOrder: { minHeight: 36, justifyContent: 'center', alignItems: 'flex-end' },
  linkLabel: { fontSize: 12, fontWeight: '600' },
  viewerButton: { minHeight: 44, minWidth: 120, alignItems: 'center', justifyContent: 'center', borderRadius: 6, paddingHorizontal: 16 },
  viewerButtonText: { color: '#FFFFFF', fontWeight: '700' },
  viewerDetailButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  viewerError: { fontSize: 12, textAlign: 'center' },
  detailsHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  detailAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  detailsTitle: { fontSize: 19, fontWeight: '800', marginBottom: 8 },
  detailRow: { paddingVertical: 8, gap: 4 },
  detailValue: { fontSize: 14 },
  topBar: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  topTitle: { fontSize: 17, fontWeight: '800' },
  topSpacer: { width: 48 },
  summary: { paddingVertical: 11, borderWidth: 1, borderRadius: 8 },
  stats: { flexDirection: 'row' },
  statCell: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 21, fontWeight: '800' },
  statLabel: { fontSize: 11, fontWeight: '500' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, marginBottom: 7 },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  sectionHint: { fontSize: 11 },
  equipmentList: { gap: 7, marginTop: 9 },
  equipmentRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderWidth: 1, borderRadius: 4 },
  equipmentName: { flex: 1, fontSize: 13, fontWeight: '700' },
  equipmentActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  orderButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 3 },
  unequipButton: { paddingHorizontal: 7, paddingVertical: 7, borderWidth: 1, borderRadius: 3 },
  emptyEquipment: { marginTop: 8, fontSize: 13 },
  seriesList: { borderWidth: 1, borderRadius: 8, overflow: 'hidden' },
  seriesRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 8, paddingVertical: 6 },
  seriesThumb: { width: 34, height: 34, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  seriesText: { flex: 1, minWidth: 0, gap: 2 },
  seriesName: { fontSize: 13, fontWeight: '700' },
  seriesDescription: { fontSize: 10 },
  seriesStatus: { maxWidth: '47%', minWidth: 72, gap: 4, alignItems: 'flex-end' },
  seriesProgress: { fontSize: 11, fontWeight: '700' },
  seriesSecondary: { fontSize: 10, textAlign: 'right' },
  seriesTrack: { width: '100%', maxWidth: 88, height: 3, borderRadius: 2, overflow: 'hidden' },
  seriesFill: { height: '100%', borderRadius: 2 },
  seriesChevron: { fontSize: 17 },
  filterRow: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  filter: { flex: 1, alignItems: 'center', minHeight: 34, justifyContent: 'center', paddingHorizontal: 6, borderWidth: 1, borderRadius: 6 },
  inlineError: { marginTop: 8, fontSize: 13 },
  noItems: { paddingVertical: 24, textAlign: 'center', fontSize: 13 },
  emptyList: { paddingVertical: 30 },
  footer: { paddingVertical: 16 },
})
