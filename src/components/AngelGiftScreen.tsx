import { randomUUID } from 'expo-crypto'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent, type ViewToken } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import { useRouter } from 'expo-router'
import { angelGiftApi } from '@/src/api/angel-gift'
import { angelGiftErrorPresentation } from '@/src/lib/angel-gift-error'
import { isAngelGiftDrawLocked, isAngelGiftRevealActive, shouldMountAngelGiftReveal, transitionAngelGiftReveal, type AngelGiftRevealEvent, type AngelGiftRevealPhase } from '@/src/lib/angel-gift-reveal'
import type { AngelGiftDraw, AngelGiftHistoryItem, AngelGiftPageData, AngelGiftVisibleBadge } from '@/src/types/angel-gift'
import { Screen } from '@/src/components/Screen'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'
import { BadgeArtwork, BadgeGalleryCard, OwnedBadgeViewer } from '@/src/components/angel-gift/BadgeMaterial'
import { GalaxyPool } from '@/src/components/angel-gift/GalaxyPool'
import { AngelGiftReveal } from '@/src/components/angel-gift/AngelGiftReveal'
import { useAngelGiftMotion } from '@/src/components/angel-gift/useAngelGiftMotion'



function statusLabel(status: string) {
  if (status === 'ACTIVE') return '进行中'
  if (status === 'PAUSED') return '暂时暂停'
  if (status === 'SCHEDULED') return '即将开始'
  if (status === 'ENDED') return '已结束'
  return '暂不可用'
}

function formatDate(value: string | null) {
  if (!value) return null
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  return date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function resultTitle(draw: AngelGiftDraw) {
  if (draw.isNewBadge) return '新勋章已加入收藏'
  if (draw.isDuplicate) return '获得了重复勋章'
  if (draw.resultType === 'POINTS_REWARD') return '获得挂号费'
  return '抽取完成'
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  const theme = useAppTheme()
  return <Text style={[styles.sectionHeading, { color: theme.colors.text }]}>{children}</Text>
}

function HistoryRow({ item }: { item: AngelGiftHistoryItem }) {
  const theme = useAppTheme()
  const date = formatDate(item.createdAt)
  return (
    <View style={[styles.historyRow, { borderBottomColor: theme.colors.border }]}>
      <View style={styles.historyCopy}>
        <Text style={[styles.historyTitle, { color: theme.colors.text }]} numberOfLines={1}>{item.result || (item.kind === 'DRAW' ? '完成一次抽取' : '完成余药回收')}</Text>
        {date ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{date}</Text> : null}
      </View>
      {item.rewardAmount ? <Text style={[styles.historyReward, { color: theme.colors.success }]}>+{item.rewardAmount}</Text> : null}
    </View>
  )
}

export function AngelGiftScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status: authStatus } = useAuth()
  const reducedMotion = useReducedMotion()
  const [page, setPage] = useState<AngelGiftPageData | null>(null)
  const [drawResult, setDrawResult] = useState<AngelGiftDraw | null>(null)
  const [history, setHistory] = useState<AngelGiftHistoryItem[]>([])
  const [historyPage, setHistoryPage] = useState(1)
  const [historyHasMore, setHistoryHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [drawing, setDrawing] = useState(false)
  const [revealPhase, setRevealPhase] = useState<AngelGiftRevealPhase>('IDLE')
  const [selectedBadge, setSelectedBadge] = useState<AngelGiftVisibleBadge | null>(null)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [loadError, setLoadError] = useState<ReturnType<typeof angelGiftErrorPresentation> | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const drawLock = useRef(false)
  const phaseRef = useRef<AngelGiftRevealPhase>('IDLE')
  const readiness = useRef({ result: false, image: false, charge: false })
  const drawResultRef = useRef<AngelGiftDraw | null>(null)
  const skipRequested = useRef(false)
  const refreshAfterReveal = useRef(false)
  const screenMounted = useRef(true)
  const { width } = useWindowDimensions()
  const [poolVisible, setPoolVisible] = useState(true)
  const poolBounds = useRef({ y: 0, height: 280 })
  const poolVisibility = useRef(true)
  const [visibleIds, setVisibleIds] = useState<ReadonlySet<string>>(new Set())
  const revealing = isAngelGiftRevealActive(revealPhase)
  const revealVisible = shouldMountAngelGiftReveal(revealPhase)
  const overlayVisible = Boolean(selectedBadge) || revealVisible
  const animationVisible = Boolean(selectedBadge) || revealing
  const motion = useAngelGiftMotion(drawing, Boolean(reducedMotion), overlayVisible || (!poolVisible && visibleIds.size === 0), animationVisible)
  const viewabilityConfig = useMemo(() => ({ itemVisiblePercentThreshold: 20, minimumViewTime: 100 }), [])
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken<AngelGiftVisibleBadge>[] }) => {
    const next = new Set(viewableItems.map((item) => item.item.id))
    setVisibleIds((current) => current.size === next.size && [...next].every((id) => current.has(id)) ? current : next)
  }, [])
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement } = event.nativeEvent
    const bounds = poolBounds.current
    const visible = contentOffset.y < bounds.y + bounds.height && contentOffset.y + layoutMeasurement.height > bounds.y
    if (visible !== poolVisibility.current) { poolVisibility.current = visible; setPoolVisible(visible) }
  }, [])
  const onSelectBadge = useCallback((badge: AngelGiftVisibleBadge) => setSelectedBadge(badge), [])
  const renderBadge = useCallback(({ item }: { item: AngelGiftVisibleBadge }) => <BadgeGalleryCard
    badge={item}
    width={(width - 52) / 2}
    active={motion.active && visibleIds.has(item.id)}
    quality={motion.quality}
    clock={motion.clock}
    reduced={Boolean(reducedMotion)}
    onPress={onSelectBadge}
  />, [motion.active, motion.clock, motion.quality, onSelectBadge, reducedMotion, visibleIds, width])
  useEffect(() => {
    screenMounted.current = true
    return () => {
      screenMounted.current = false
    }
  }, [])
  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setLoadError(null)
    try {
      const next = await angelGiftApi.status()
      setPage(next)
      setHistory(next.history)
      setHistoryPage(1)
      setHistoryHasMore(next.historyHasMore)
    } catch (error) {
      setLoadError(angelGiftErrorPresentation(error, '天使的礼物暂时无法加载，请稍后重试。'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    if (authStatus === 'authenticated') void load()
  }, [authStatus, load])

  const campaign = page?.campaign || null
  const canDraw = Boolean(
    campaign
    && page?.user
    && campaign.status === 'ACTIVE'
    && campaign.prizePoolValid
    && (campaign.dailyDrawLimit === null || page.user.todayCount < campaign.dailyDrawLimit)
    && (campaign.totalDrawLimit === null || page.user.totalCount < campaign.totalDrawLimit),
  )
  const revealedHiddenResult = useMemo(() => Boolean(
    drawResult?.badge
    && page?.campaign?.collection.visibleBadges.some((badge) => badge.id === drawResult.badge?.id && badge.isHidden),
  ), [drawResult, page])

  const dispatchReveal = useCallback((event: Parameters<typeof transitionAngelGiftReveal>[1]) => {
    const next = transitionAngelGiftReveal(phaseRef.current, event)
    if (next === phaseRef.current) return
    phaseRef.current = next
    setRevealPhase(next)
  }, [])

  const startRevealWhenReady = useCallback(() => {
    const state = readiness.current
    if (phaseRef.current === 'GALAXY_CHARGE' && state.result && state.image && state.charge) dispatchReveal('READY')
  }, [dispatchReveal])

  const onRequestStarted = useCallback(() => {
    dispatchReveal('REQUEST_STARTED')
    startRevealWhenReady()
  }, [dispatchReveal, startRevealWhenReady])
  const onMinimumChargeElapsed = useCallback(() => {
    readiness.current.charge = true
    startRevealWhenReady()
  }, [startRevealWhenReady])
  const onBadgeReady = useCallback(() => {
    readiness.current.image = true
    startRevealWhenReady()
  }, [startRevealWhenReady])
  const onRevealComplete = useCallback(() => {
    dispatchReveal('REVEAL_COMPLETE')
    setDrawing(false)
    if (refreshAfterReveal.current) {
      refreshAfterReveal.current = false
      void load(true)
    }
  }, [dispatchReveal, load])

  const submitDraw = useCallback(async () => {
    if (drawLock.current || !canDraw || !campaign) return
    drawLock.current = true
    drawResultRef.current = null
    skipRequested.current = false
    readiness.current = { result: false, image: false, charge: false }
    dispatchReveal('START')
    setDrawing(true)
    setActionError(null)
    setDrawResult(null)
    try {
      const result = await angelGiftApi.draw({ campaignId: campaign.id, idempotencyKey: randomUUID() })
      if (!screenMounted.current) return
      drawResultRef.current = result.draw
      setDrawResult(result.draw)
      readiness.current.result = true
      if (!result.draw.badge?.imageUrl) readiness.current.image = true
      if (result.page) {
        setPage(result.page)
        setHistory(result.page.history)
        setHistoryPage(1)
        setHistoryHasMore(result.page.historyHasMore)
      } else {
        refreshAfterReveal.current = true
      }
      if (skipRequested.current) {
        skipRequested.current = false
        dispatchReveal('SKIP')
        setDrawing(false)
        if (refreshAfterReveal.current) {
          refreshAfterReveal.current = false
          void load(true)
        }
      } else startRevealWhenReady()
    } catch (error) {
      if (!screenMounted.current) return
      skipRequested.current = false
      setActionError(angelGiftErrorPresentation(error, '本次抽取未能完成，请稍后重试。').message)
      dispatchReveal('FAILED')
      drawLock.current = false
      setDrawing(false)
    }
  }, [campaign, canDraw, dispatchReveal, load, startRevealWhenReady])

  const skipReveal = useCallback(() => {
    const phase = phaseRef.current
    if (phase === 'IDLE' || phase === 'ERROR' || phase === 'RESULT_IDLE') return
    if (!drawResultRef.current) {
      skipRequested.current = true
      return
    }
    skipRequested.current = false
    dispatchReveal('SKIP')
    setDrawing(false)
    if (refreshAfterReveal.current) {
      refreshAfterReveal.current = false
      void load(true)
    }
  }, [dispatchReveal, load])

  const dismissReveal = useCallback(() => {
    if (revealPhase !== 'RESULT_IDLE' && revealPhase !== 'BADGE_POPUP' && revealPhase !== 'ERROR') return
    dispatchReveal('RESET')
    drawLock.current = false
    skipRequested.current = false
    setDrawing(false)
  }, [dispatchReveal, revealPhase])

  const drawAgain = useCallback(() => {
    if (revealPhase !== 'RESULT_IDLE' && revealPhase !== 'BADGE_POPUP') return
    dispatchReveal('RESET')
    drawLock.current = false
    skipRequested.current = false
    drawResultRef.current = null
    setDrawResult(null)
    requestAnimationFrame(() => { void submitDraw() })
  }, [dispatchReveal, revealPhase, submitDraw])

  const handleRevealEvent = useCallback((event: AngelGiftRevealEvent) => {
    if (event === 'REQUEST_STARTED') onRequestStarted()
    else if (event === 'REVEAL_COMPLETE') onRevealComplete()
    else dispatchReveal(event)
  }, [dispatchReveal, onRequestStarted, onRevealComplete])

  const loadMoreHistory = useCallback(async () => {
    if (!campaign || loadingHistory || !historyHasMore) return
    setLoadingHistory(true)
    setHistoryError(null)
    const nextPage = historyPage + 1
    try {
      const result = await angelGiftApi.history(campaign.id, nextPage)
      setHistory((current) => [...current, ...result.items])
      setHistoryPage(result.page)
      setHistoryHasMore(result.hasMore)
    } catch (error) {
      setHistoryError(angelGiftErrorPresentation(error, '记录暂时无法加载。').message)
    } finally {
      setLoadingHistory(false)
    }
  }, [campaign, historyHasMore, historyPage, loadingHistory])

  if (loading && !page) {
    return <Screen><View style={styles.loading}><ActivityIndicator color={theme.colors.accent} /><Text style={[styles.meta, { color: theme.colors.textMuted }]}>正在读取本期状态…</Text></View></Screen>
  }

  return (
    <Screen>
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="返回E院中心" onPress={() => router.back()} style={styles.backButton} hitSlop={8}>
            <Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text>
          </Pressable>
          <View style={styles.headerCopy}>
            <Text style={[styles.headerTitle, { color: theme.colors.text }]}>天使的礼物</Text>
            <Text style={[styles.meta, { color: theme.colors.textMuted }]}>结果与收藏由服务器记录</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="刷新天使的礼物" onPress={() => void load(true)} style={styles.refreshButton} hitSlop={8}>
            <Text style={[styles.refreshGlyph, { color: theme.colors.accent }]}>↻</Text>
          </Pressable>
        </View>

        <FlatList
          data={page?.campaign?.collection.visibleBadges || []}
          keyExtractor={(badge) => badge.id}
          numColumns={2}
          columnWrapperStyle={{ justifyContent: 'space-between', marginBottom: 12 }}
          renderItem={renderBadge}
          initialNumToRender={6}
          maxToRenderPerBatch={4}
          windowSize={5}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
          ListHeaderComponent={<View>
          {loadError && !page ? (
            <View style={styles.errorBlock}>
              <Text style={[styles.sectionHeading, { color: theme.colors.text }]}>{loadError.title}</Text>
              <Text style={[styles.body, { color: theme.colors.textMuted }]}>{loadError.message}</Text>
              <ActionButton title="重新加载" onPress={() => void load()} disabled={loading} />
            </View>
          ) : null}
          {loadError && page ? <InlineNotice message={loadError.message} tone="danger" /> : null}
          {page?.campaign ? (
            <>
              <View style={styles.campaignHeader}>
                <View style={styles.campaignTitleRow}>
                  <View style={styles.campaignCopy}>
                    <Text style={[styles.eyebrow, { color: theme.colors.textMuted }]}>本期主题</Text>
                    <Text style={[styles.campaignTitle, { color: theme.colors.text }]}>{page.campaign.title}</Text>
                  </View>
                  <View style={[styles.statusTag, { borderColor: theme.colors.border }]}>
                    <Text style={[styles.statusText, { color: theme.colors.textMuted }]}>{statusLabel(page.campaign.status)}</Text>
                  </View>
                </View>
                {page.campaign.subtitle ? <Text style={[styles.body, { color: theme.colors.textMuted }]}>{page.campaign.subtitle}</Text> : null}
                {page.campaign.endsAt ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>本期结束：{formatDate(page.campaign.endsAt) || '以服务器时间为准'}</Text> : null}
              </View>

              <View onLayout={(event) => { poolBounds.current = event.nativeEvent.layout }}>
                <GalaxyPool
                  reduced={Boolean(reducedMotion)}
                  active={motion.active && poolVisible && !revealing}
                  quality={motion.quality}
                  clock={motion.clock}
                  rotation={motion.rotation}
                  charge={motion.charge}
                />
              </View>

              <View style={[styles.statsRow, { borderTopColor: theme.colors.border, borderBottomColor: theme.colors.border }]}>
                <Stat label="挂号费" value={page.user ? String(page.user.balance) : '—'} />
                <Stat label="今日抽取" value={page.user ? String(page.user.todayCount) : '—'} />
                <Stat label="累计抽取" value={page.user ? String(page.user.totalCount) : '—'} />
              </View>

              <View style={styles.drawSection}>
                <Text style={[styles.body, { color: theme.colors.textMuted }]}>消耗 {page.campaign.drawCost} 挂号费{page.user ? ` · 当前余额 ${page.user.balance}` : ''}。结果由服务器结算。</Text>
                <ActionButton title={revealing ? '星光揭晓中…' : drawing ? '正在连接奖池…' : '抽取一次'} onPress={() => void submitDraw()} disabled={!canDraw || drawing || isAngelGiftDrawLocked(revealPhase)} loading={drawing} testID="angel-gift-draw" />
                {__DEV__ ? <Pressable accessibilityRole="button" onPress={() => router.push('/angel-gift/reveal-preview')} style={styles.devPreviewEntry}><Text style={[styles.meta, { color: theme.colors.accent }]}>开发预览：抽卡稀有度</Text></Pressable> : null}
                {!page.campaign.prizePoolValid ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>本期奖品暂不可用。</Text> : null}
                {page.campaign.status !== 'ACTIVE' ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>当前主题未开放抽取。</Text> : null}
                {page.user && page.campaign.dailyDrawLimit !== null && page.user.todayCount >= page.campaign.dailyDrawLimit
                  ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>今日抽取次数已达上限。</Text> : null}
                {page.user && page.campaign.totalDrawLimit !== null && page.user.totalCount >= page.campaign.totalDrawLimit
                  ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>本期抽取次数已达上限。</Text> : null}
                {actionError ? <InlineNotice message={actionError} tone="danger" /> : null}
              </View>

              {drawResult && revealPhase === 'IDLE' ? (
                <View style={[styles.resultSection, { borderTopColor: theme.colors.border, borderBottomColor: theme.colors.border }]} accessibilityLiveRegion="polite">
                  <SectionHeading>本次结果</SectionHeading>
                  {drawResult.badge?.imageUrl ? <BadgeArtwork id={drawResult.badge.id} imageUrl={drawResult.badge.imageUrl} rarity={drawResult.badge.rarity || ''} size={136} mode="gallery" reduced={Boolean(reducedMotion)} active={false} accessibilityLabel={drawResult.badge.name} /> : null}
                  <Text style={[styles.resultTitle, { color: theme.colors.text }]}>{resultTitle(drawResult)}</Text>
                  <Text style={[styles.body, { color: theme.colors.text }]}>{drawResult.prizeName}</Text>
                  {drawResult.rewardAmount ? <Text style={[styles.body, { color: theme.colors.success }]}>服务器记账 +{drawResult.rewardAmount} 挂号费</Text> : null}
                  {revealedHiddenResult ? <InlineNotice message="服务器已揭晓一枚隐藏款，收藏列表已更新。" tone="success" /> : null}
                  <Text style={[styles.meta, { color: theme.colors.textMuted }]}>余额：{drawResult.balanceAfter} 挂号费</Text>
                </View>
              ) : null}

              <View style={styles.collectionSection}>
                <SectionHeading>银河勋章展架</SectionHeading>
                <Text style={[styles.body, { color: theme.colors.textMuted }]}>已拥有 {page.campaign.collection.visibleOwnedCount} / {page.campaign.collection.visibleTotalCount}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="打开余药架" onPress={() => router.push('/angel-gift/pharmacy')} style={[styles.pharmacyEntry, { borderBottomColor: theme.colors.border }]}>
                  <Text style={[styles.pharmacyTitle, { color: theme.colors.text }]}>余药架</Text>
                  <Text style={[styles.pharmacyCount, { color: theme.colors.textMuted }]}>{page.duplicate ? `${page.duplicate.total} 枚 · 可回收 ${page.duplicate.recyclableCount}` : '数量暂不可用'}</Text>
                  <Text style={{ color: theme.colors.accent, fontSize: 20 }}>›</Text>
                </Pressable>
                {page.campaign.collection.hiddenRevealedCount > 0
                  ? <Text style={[styles.meta, { color: theme.colors.accent }]}>已揭晓隐藏款 {page.campaign.collection.hiddenRevealedCount} 枚</Text> : null}
                {page.campaign.collection.collectionRewardRevealed
                  ? <Text style={[styles.meta, { color: theme.colors.accent }]}>系列奖励已揭晓</Text> : null}
                {page.campaign.collection.collectionComplete
                  ? <Text style={[styles.meta, { color: theme.colors.success }]}>本期收藏已完成</Text> : null}
                {page.campaign.collection.visibleBadges.length === 0
                  ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>暂无可展示的收藏项目。</Text> : null}
              </View>

            </>
          ) : null}
          {!loadError && page && !page.campaign ? (
            <View style={styles.emptyState}>
              <Text style={[styles.sectionHeading, { color: theme.colors.text }]}>暂无进行中的主题</Text>
              <Text style={[styles.body, { color: theme.colors.textMuted }]}>{page.upcomingCampaign?.title || '新主题开放后会显示在这里。'}</Text>
              {page.upcomingCampaign?.startsAt
                ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>预计开始：{formatDate(page.upcomingCampaign.startsAt) || '以服务器时间为准'}</Text> : null}
            </View>
          ) : null}
          </View>}
          ListFooterComponent={page?.campaign ? <View style={styles.historySection}>
            <SectionHeading>最近记录</SectionHeading>
            {history.length ? history.map((item) => <HistoryRow key={item.id} item={item} />) : <Text style={[styles.meta, { color: theme.colors.textMuted }]}>暂无记录。</Text>}
            {historyError ? <InlineNotice message={historyError} tone="danger" /> : null}
            {historyHasMore ? <ActionButton title={loadingHistory ? '正在加载…' : '查看更多记录'} onPress={() => void loadMoreHistory()} disabled={loadingHistory} /> : null}
          </View> : null}
        />
        {revealVisible ? <AngelGiftReveal
          phase={revealPhase}
          draw={drawResult}
          error={actionError}
          clock={motion.clock}
          quality={motion.quality}
          reduced={Boolean(reducedMotion)}
          canDrawAgain={canDraw}
          onEvent={handleRevealEvent}
          onMinimumChargeElapsed={onMinimumChargeElapsed}
          onBadgeReady={onBadgeReady}
          onSkip={skipReveal}
          onDismiss={dismissReveal}
          onDrawAgain={drawAgain}
          onViewCollection={() => { dismissReveal(); router.push('/angel-gift/pharmacy') }}
        /> : null}
        {selectedBadge?.isOwned ? <OwnedBadgeViewer badge={selectedBadge} reduced={Boolean(reducedMotion)} enabled={motion.sensorActive} clock={motion.clock} onClose={() => setSelectedBadge(null)} /> : null}
      </View>
    </Screen>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  const theme = useAppTheme()
  return <View style={styles.stat}><Text style={[styles.statValue, { color: theme.colors.text }]}>{value}</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>{label}</Text></View>
}

function ActionButton({ title, onPress, disabled, loading, testID }: { title: string; onPress: () => void; disabled?: boolean; loading?: boolean; testID?: string }) {
  const theme = useAppTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled), busy: Boolean(loading) }}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      style={[styles.actionButton, { backgroundColor: disabled ? theme.colors.surfaceMuted : theme.colors.accent, borderColor: theme.colors.border }]}
    >
      {loading ? <ActivityIndicator size="small" color={theme.colors.text} /> : null}
      <Text style={[styles.actionText, { color: disabled ? theme.colors.textMuted : '#FFFFFF' }]}>{title}</Text>
    </Pressable>
  )
}

function InlineNotice({ message, tone }: { message: string; tone: 'danger' | 'success' }) {
  const theme = useAppTheme()
  return <Text accessibilityLiveRegion="polite" style={[styles.notice, { color: tone === 'danger' ? theme.colors.danger : theme.colors.success }]}>{message}</Text>
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 58, paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  backButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 32, lineHeight: 34 },
  headerCopy: { flex: 1, paddingLeft: 5 },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  refreshButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  refreshGlyph: { fontSize: 25 },
  content: { paddingHorizontal: 20, paddingBottom: 36 },
  campaignHeader: { paddingTop: 20, paddingBottom: 18, gap: 7 },
  campaignTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  campaignCopy: { flex: 1 },
  eyebrow: { fontSize: 12, marginBottom: 4 },
  campaignTitle: { fontSize: 23, fontWeight: '700', lineHeight: 30 },
  statusTag: { paddingHorizontal: 9, paddingVertical: 5, borderWidth: 1, borderRadius: 6, marginTop: 14 },
  statusText: { fontSize: 12, fontWeight: '600' },
  body: { fontSize: 14, lineHeight: 21 },
  meta: { fontSize: 12, lineHeight: 18 },
  statsRow: { flexDirection: 'row', paddingVertical: 13, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  stat: { flex: 1, gap: 3 },
  statValue: { fontSize: 18, fontWeight: '700' },
  drawSection: { paddingVertical: 18, gap: 12 },
  devPreviewEntry: { minHeight: 44, justifyContent: 'center' },
  actionButton: { minHeight: 48, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  actionText: { fontSize: 15, fontWeight: '700' },
  resultSection: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 18, gap: 8 },
  revealedBadgeImage: { alignSelf: 'center', width: 92, height: 92, marginVertical: 4 },
  sectionHeading: { fontSize: 17, fontWeight: '700', marginBottom: 5 },
  resultTitle: { fontSize: 15, fontWeight: '700' },
  notice: { fontSize: 13, lineHeight: 19, marginTop: 3 },
  collectionSection: { paddingTop: 20, paddingBottom: 18 },
  pharmacyEntry: { minHeight: 48, marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  pharmacyTitle: { flex: 1, fontSize: 14, fontWeight: '700' },
  pharmacyCount: { fontSize: 12 },
  historySection: { paddingTop: 18, gap: 3 },
  historyRow: { minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 10 },
  historyCopy: { flex: 1, gap: 2 },
  historyTitle: { fontSize: 13, fontWeight: '600' },
  historyReward: { fontSize: 13, fontWeight: '700' },
  errorBlock: { paddingTop: 28, gap: 10 },
  emptyState: { paddingTop: 28, gap: 10 },
})
