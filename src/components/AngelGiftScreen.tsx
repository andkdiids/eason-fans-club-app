import { randomUUID } from 'expo-crypto'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated'
import { useRouter } from 'expo-router'
import { angelGiftApi } from '@/src/api/angel-gift'
import { angelGiftErrorPresentation } from '@/src/lib/angel-gift-error'
import { angelGiftRevealHeading, isAngelGiftDrawLocked, transitionAngelGiftReveal, type AngelGiftRevealPhase } from '@/src/lib/angel-gift-reveal'
import type { AngelGiftDraw, AngelGiftHistoryItem, AngelGiftPageData, AngelGiftVisibleBadge } from '@/src/types/angel-gift'
import { Screen } from '@/src/components/Screen'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'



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

function rarityColor(rarity: string, accent: string) {
  if (rarity === 'LEGENDARY') return '#D8B75A'
  if (rarity === 'EPIC') return '#A88BE0'
  if (rarity === 'RARE') return '#78AFC0'
  return accent
}

function GalaxyBadge({ badge, index, onPress }: { badge: AngelGiftVisibleBadge; index: number; onPress: () => void }) {
  const theme = useAppTheme()
  const reduceMotion = useReducedMotion()
  const float = useSharedValue(0)
  const turn = useSharedValue(0)
  const animate = !reduceMotion && index < 12
  useEffect(() => {
    if (!animate) {
      float.value = 0
      turn.value = 0
      return
    }
    const duration = 5200 + (index % 5) * 680
    float.value = withRepeat(withSequence(withTiming(-3 - (index % 3), { duration, easing: Easing.inOut(Easing.quad) }), withTiming(3 + (index % 3), { duration, easing: Easing.inOut(Easing.quad) })), -1, true)
    turn.value = withRepeat(withSequence(withTiming(-8 - (index % 4), { duration: duration + 1700, easing: Easing.inOut(Easing.quad) }), withTiming(8 + (index % 4), { duration: duration + 1700, easing: Easing.inOut(Easing.quad) })), -1, true)
    return () => { cancelAnimation(float); cancelAnimation(turn) }
  }, [animate, float, index, turn])
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ perspective: 680 }, { translateY: float.value }, { rotateY: `${turn.value}deg` }] }))
  const hiddenUnowned = badge.isHidden && !badge.isOwned
  const label = hiddenUnowned ? '未揭晓收藏款' : badge.name
  const glow = rarityColor(badge.rarity, theme.colors.accent)
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${badge.isOwned ? '已拥有' : '尚未收集'} ${label}，${badge.rarity}`} onPress={onPress} style={styles.badgePressable}>
      <Animated.View style={[styles.badgeTile, animatedStyle, { borderColor: `${glow}55`, backgroundColor: badge.isOwned ? '#152538' : '#0D1724' }]}>
        <View style={[styles.badgeHalo, { backgroundColor: glow, opacity: badge.isOwned ? (badge.rarity === 'LEGENDARY' ? 0.18 : 0.12) : 0.045 }]} />
        {badge.imageUrl && !hiddenUnowned
          ? <Image source={{ uri: badge.imageUrl }} resizeMode="contain" style={[styles.badgeImage, !badge.isOwned && styles.unownedBadgeImage]} accessibilityLabel={badge.isOwned ? badge.name : '未收集勋章剪影'} />
          : <View style={[styles.badgeImage, styles.badgePlaceholder]}><Text style={styles.badgePlaceholderGlyph}>✦</Text></View>}
        {!badge.isOwned ? <View pointerEvents="none" style={styles.badgeSilhouetteOverlay} /> : null}
        <Text style={[styles.badgeName, { color: badge.isOwned ? '#F2F2EC' : '#9AA6B4' }]} numberOfLines={1}>{label}</Text>
        <Text style={[styles.badgeRarity, { color: glow }]}>{badge.rarity}</Text>
      </Animated.View>
    </Pressable>
  )
}

function GalaxyPool({ revealing, reduced, rotation, coreScale, revealDraw }: { revealing: boolean; reduced: boolean; rotation: SharedValue<number>; coreScale: SharedValue<number>; revealDraw: AngelGiftDraw | null }) {
  const theme = useAppTheme()
  const badgeScale = useSharedValue(0.1)
  const badgeOpacity = useSharedValue(0)
  const badgeRotation = useSharedValue(-70)
  useEffect(() => {
    cancelAnimation(badgeScale)
    cancelAnimation(badgeOpacity)
    cancelAnimation(badgeRotation)
    if (!revealDraw) {
      badgeScale.value = 0.1
      badgeOpacity.value = 0
      badgeRotation.value = -70
      return
    }
    if (reduced) {
      badgeScale.value = 1
      badgeOpacity.value = 1
      badgeRotation.value = 0
      return
    }
    badgeScale.value = withSequence(
      withTiming(0.1, { duration: 0 }),
      withTiming(0.4, { duration: 170, easing: Easing.out(Easing.cubic) }),
      withTiming(1.15, { duration: 280, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 180, easing: Easing.inOut(Easing.quad) }),
    )
    badgeOpacity.value = withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: 200 }))
    badgeRotation.value = withSequence(
      withTiming(-70, { duration: 0 }),
      withTiming(0.45, { duration: 190, easing: Easing.out(Easing.cubic) }),
      withTiming(-0.25, { duration: 230, easing: Easing.inOut(Easing.quad) }),
      withTiming(0, { duration: 210, easing: Easing.out(Easing.quad) }),
    )
    return () => {
      cancelAnimation(badgeScale)
      cancelAnimation(badgeOpacity)
      cancelAnimation(badgeRotation)
    }
  }, [badgeOpacity, badgeRotation, badgeScale, reduced, revealDraw])
  const orbitStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }))
  const coreStyle = useAnimatedStyle(() => ({ transform: [{ scale: coreScale.value }] }))
  const badgeRevealStyle = useAnimatedStyle(() => ({ opacity: badgeOpacity.value, transform: [{ perspective: 680 }, { rotateY: badgeRotation.value + 'deg' }, { scale: badgeScale.value }] }))
  return (
    <View style={styles.galaxyPool} accessibilityLabel="天使的礼物银河奖池">
      <View pointerEvents="none" style={styles.galaxyGlow} />
      <Animated.View pointerEvents="none" style={[styles.galaxyOrbit, orbitStyle, { borderColor: `${theme.colors.accent}66` }]}>
        <View style={[styles.orbitStar, styles.orbitStarTop, { backgroundColor: theme.colors.accent }]} />
        <View style={[styles.orbitStar, styles.orbitStarSide, { backgroundColor: '#B6A4E7' }]} />
        <View style={[styles.orbitStar, styles.orbitStarBottom, { backgroundColor: '#8AB7C5' }]} />
      </Animated.View>
      <View pointerEvents="none" style={[styles.galaxyRing, { borderColor: '#52617A66' }]} />
      <Animated.View style={[styles.galaxyCore, coreStyle, { borderColor: `${theme.colors.accent}88` }]}>
        <View style={[styles.coreInner, { backgroundColor: revealing ? '#645338' : '#182A42' }]}>
          <Text style={[styles.coreGlyph, { color: theme.colors.accent }]}>{revealing ? '✧' : '✦'}</Text>
          <Text style={styles.coreLabel}>{revealing ? '揭晓中' : '礼物核心'}</Text>
        </View>
      </Animated.View>
      {revealDraw ? (
        <Animated.View pointerEvents="none" style={[styles.poolBadgeReveal, badgeRevealStyle]}>
          {revealDraw.badge?.imageUrl
            ? <Image source={{ uri: revealDraw.badge.imageUrl }} resizeMode="contain" style={styles.poolBadgeImage} accessibilityLabel={revealDraw.badge.name} />
            : <View style={styles.poolBadgePlaceholder}><Text style={styles.poolBadgeGlyph}>✦</Text></View>}
        </Animated.View>
      ) : null}
      <Text style={[styles.poolCaption, { color: '#B9C1CC' }]}>{revealing ? '星光正在汇聚' : reduced ? '奖池结果由服务器揭晓' : '收藏一枚属于你的星光'}</Text>
    </View>
  )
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
  const [revealing, setRevealing] = useState(false)
  const [revealPhase, setRevealPhase] = useState<AngelGiftRevealPhase>('IDLE')
  const [selectedBadge, setSelectedBadge] = useState<AngelGiftVisibleBadge | null>(null)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [loadError, setLoadError] = useState<ReturnType<typeof angelGiftErrorPresentation> | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const drawLock = useRef(false)
  const revealTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const poolTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const orbitRotation = useSharedValue(0)
  const coreScale = useSharedValue(1)

  useEffect(() => {
    if (reducedMotion) {
      orbitRotation.value = 0
      coreScale.value = 1
      return
    }
    if (revealing) {
      orbitRotation.value = withTiming(720, { duration: 1800, easing: Easing.inOut(Easing.cubic) })
      coreScale.value = withTiming(1.1, { duration: 900, easing: Easing.out(Easing.cubic) })
    } else {
      orbitRotation.value = withRepeat(withTiming(360, { duration: 36000, easing: Easing.linear }), -1)
      coreScale.value = withRepeat(withSequence(withTiming(1.035, { duration: 2600, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.quad) })), -1)
    }
    return () => { cancelAnimation(orbitRotation); cancelAnimation(coreScale) }
  }, [coreScale, orbitRotation, reducedMotion, revealing])

  useEffect(() => () => {
    if (revealTimer.current) clearTimeout(revealTimer.current)
    if (poolTimer.current) clearTimeout(poolTimer.current)
    cancelAnimation(orbitRotation)
    cancelAnimation(coreScale)
  }, [coreScale, orbitRotation])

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

  const submitDraw = useCallback(async () => {
    if (drawLock.current || !canDraw || !campaign) return
    drawLock.current = true
    setRevealPhase((current) => transitionAngelGiftReveal(current, 'START'))
    setDrawing(true)
    setRevealing(true)
    setActionError(null)
    setDrawResult(null)
    poolTimer.current = setTimeout(() => {
      setRevealPhase((current) => transitionAngelGiftReveal(current, 'POOL_STARTED'))
    }, 360)
    try {
      const result = await angelGiftApi.draw({ campaignId: campaign.id, idempotencyKey: randomUUID() })
      if (poolTimer.current) clearTimeout(poolTimer.current)
      setDrawResult(result.draw)
      setRevealPhase((current) => transitionAngelGiftReveal(current, 'RESULT_RECEIVED'))
      setDrawing(false)
      if (result.page) {
        setPage(result.page)
        setHistory(result.page.history)
        setHistoryPage(1)
        setHistoryHasMore(result.page.historyHasMore)
      } else {
        void load(true)
      }
      if (reducedMotion) {
        setRevealing(false)
        setRevealPhase((current) => transitionAngelGiftReveal(current, 'REVEAL_FINISHED'))
      } else {
        setRevealPhase((current) => transitionAngelGiftReveal(current, 'REVEAL_STARTED'))
        revealTimer.current = setTimeout(() => {
          setRevealing(false)
          setRevealPhase((current) => transitionAngelGiftReveal(current, 'REVEAL_FINISHED'))
        }, 660)
      }
    } catch (error) {
      if (poolTimer.current) clearTimeout(poolTimer.current)
      setRevealing(false)
      setActionError(angelGiftErrorPresentation(error, '本次抽取未能完成，请稍后重试。').message)
      setRevealPhase((current) => transitionAngelGiftReveal(current, 'FAILED'))
      drawLock.current = false
      setDrawing(false)
    }
  }, [campaign, canDraw, load, reducedMotion])

  const dismissReveal = useCallback(() => {
    if (revealPhase !== 'REVEALED') return
    setRevealPhase((current) => transitionAngelGiftReveal(current, 'DISMISS'))
    drawLock.current = false
  }, [revealPhase])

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

        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
        >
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

              <GalaxyPool revealing={revealing} reduced={reducedMotion} rotation={orbitRotation} coreScale={coreScale} revealDraw={drawResult} />

              <View style={[styles.statsRow, { borderTopColor: theme.colors.border, borderBottomColor: theme.colors.border }]}>
                <Stat label="挂号费" value={page.user ? String(page.user.balance) : '—'} />
                <Stat label="今日抽取" value={page.user ? String(page.user.todayCount) : '—'} />
                <Stat label="累计抽取" value={page.user ? String(page.user.totalCount) : '—'} />
              </View>

              <View style={styles.drawSection}>
                <Text style={[styles.body, { color: theme.colors.textMuted }]}>消耗 {page.campaign.drawCost} 挂号费{page.user ? ` · 当前余额 ${page.user.balance}` : ''}。结果由服务器结算。</Text>
                <ActionButton title={revealing ? '星光揭晓中…' : drawing ? '正在连接奖池…' : '抽取一次'} onPress={() => void submitDraw()} disabled={!canDraw || drawing || isAngelGiftDrawLocked(revealPhase)} loading={drawing} testID="angel-gift-draw" />
                {!page.campaign.prizePoolValid ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>本期奖品暂不可用。</Text> : null}
                {page.campaign.status !== 'ACTIVE' ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>当前主题未开放抽取。</Text> : null}
                {page.user && page.campaign.dailyDrawLimit !== null && page.user.todayCount >= page.campaign.dailyDrawLimit
                  ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>今日抽取次数已达上限。</Text> : null}
                {page.user && page.campaign.totalDrawLimit !== null && page.user.totalCount >= page.campaign.totalDrawLimit
                  ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>本期抽取次数已达上限。</Text> : null}
                {actionError ? <InlineNotice message={actionError} tone="danger" /> : null}
              </View>

              {drawResult && revealPhase === 'DISMISSED' ? (
                <View style={[styles.resultSection, { borderTopColor: theme.colors.border, borderBottomColor: theme.colors.border }]} accessibilityLiveRegion="polite">
                  <SectionHeading>本次结果</SectionHeading>
                  {drawResult.badge?.imageUrl ? <Image source={{ uri: drawResult.badge.imageUrl }} resizeMode="contain" style={styles.revealedBadgeImage} accessibilityLabel={drawResult.badge.name} /> : null}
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
                {page.campaign.collection.hiddenRevealedCount > 0
                  ? <Text style={[styles.meta, { color: theme.colors.accent }]}>已揭晓隐藏款 {page.campaign.collection.hiddenRevealedCount} 枚</Text> : null}
                {page.campaign.collection.collectionRewardRevealed
                  ? <Text style={[styles.meta, { color: theme.colors.accent }]}>系列奖励已揭晓</Text> : null}
                {page.campaign.collection.collectionComplete
                  ? <Text style={[styles.meta, { color: theme.colors.success }]}>本期收藏已完成</Text> : null}
                <View style={styles.badgeGrid}>
                  {page.campaign.collection.visibleBadges.map((badge, index) => <GalaxyBadge key={badge.id} badge={badge} index={index} onPress={() => setSelectedBadge(badge)} />)}
                </View>
                {page.campaign.collection.visibleBadges.length === 0
                  ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>暂无可展示的收藏项目。</Text> : null}
              </View>

              <View style={styles.historySection}>
                <SectionHeading>最近记录</SectionHeading>
                {history.length ? history.map((item) => <HistoryRow key={item.id} item={item} />)
                  : <Text style={[styles.meta, { color: theme.colors.textMuted }]}>暂无记录。</Text>}
                {historyError ? <InlineNotice message={historyError} tone="danger" /> : null}
                {historyHasMore ? <ActionButton title={loadingHistory ? '正在加载…' : '查看更多记录'} onPress={() => void loadMoreHistory()} disabled={loadingHistory} /> : null}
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
        </ScrollView>
        <Modal visible={revealPhase === 'REVEALED' && Boolean(drawResult)} transparent animationType={reducedMotion ? 'none' : 'fade'} onRequestClose={dismissReveal}>
          {drawResult ? (
            <View style={styles.revealBackdrop}>
              <View style={[styles.revealCard, { borderColor: theme.colors.accent + '88' }]}>
                <View style={[styles.revealHalo, { backgroundColor: rarityColor(drawResult.badge?.rarity || '', theme.colors.accent) }]} />
                {drawResult.badge?.imageUrl
                  ? <Image source={{ uri: drawResult.badge.imageUrl }} resizeMode="contain" style={styles.revealImage} accessibilityLabel={drawResult.badge.name} />
                  : <View style={styles.revealPlaceholder}><Text style={styles.poolBadgeGlyph}>✦</Text></View>}
                <Text accessibilityRole="header" style={styles.revealTitle}>{angelGiftRevealHeading(drawResult.isNewBadge, drawResult.isDuplicate)}</Text>
                <Text style={styles.revealName}>{drawResult.badge?.name || drawResult.prizeName}</Text>
                {drawResult.badge?.rarity ? <Text style={styles.revealMeta}>{drawResult.badge.rarity}</Text> : null}
                {drawResult.rewardAmount ? <Text style={styles.revealMeta}>服务器记账 +{drawResult.rewardAmount} 挂号费</Text> : null}
                <Pressable accessibilityRole="button" onPress={dismissReveal} style={styles.revealAccept}><Text style={styles.revealAcceptText}>收下</Text></Pressable>
              </View>
            </View>
          ) : null}
        </Modal>
        <Modal visible={Boolean(selectedBadge)} transparent animationType={reducedMotion ? 'none' : 'fade'} onRequestClose={() => setSelectedBadge(null)}>
          <Pressable accessibilityRole="button" accessibilityLabel="关闭勋章详情" onPress={() => setSelectedBadge(null)} style={styles.badgeModalBackdrop}>
            <Pressable onPress={() => undefined} style={[styles.badgeModal, { borderColor: `${theme.colors.accent}66` }]}>
              {selectedBadge?.imageUrl && (selectedBadge.isOwned || !selectedBadge.isHidden)
                ? <Image source={{ uri: selectedBadge.imageUrl }} resizeMode="contain" style={styles.badgeModalImage} accessibilityLabel={selectedBadge.name} />
                : <View style={[styles.badgeModalImage, styles.badgePlaceholder]}><Text style={styles.badgePlaceholderGlyph}>✦</Text></View>}
              <Text style={styles.badgeModalTitle}>{selectedBadge?.isHidden && !selectedBadge.isOwned ? '未揭晓收藏款' : selectedBadge?.name}</Text>
              {selectedBadge ? <Text style={styles.badgeModalMeta}>{selectedBadge.rarity} · {selectedBadge.isOwned ? '已拥有' : '尚未收集'}</Text> : null}
              {selectedBadge?.isReward ? <Text style={styles.badgeModalMeta}>系列奖励</Text> : null}
              {selectedBadge?.obtainedAt ? <Text style={styles.badgeModalMeta}>获得时间：{formatDate(selectedBadge.obtainedAt)}</Text> : null}
              <Text style={styles.badgeModalClose}>关闭</Text>
            </Pressable>
          </Pressable>
        </Modal>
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
  galaxyPool: { height: 250, marginVertical: 4, overflow: 'hidden', borderRadius: 16, backgroundColor: '#081321', alignItems: 'center', justifyContent: 'center' },
  galaxyGlow: { position: 'absolute', width: 190, height: 190, borderRadius: 95, backgroundColor: '#435B82', opacity: 0.22 },
  galaxyOrbit: { position: 'absolute', width: 178, height: 178, borderRadius: 89, borderWidth: 1 },
  galaxyRing: { position: 'absolute', width: 132, height: 132, borderRadius: 66, borderWidth: 1 },
  orbitStar: { position: 'absolute', width: 7, height: 7, borderRadius: 4 },
  orbitStarTop: { top: 4, left: 84 },
  orbitStarSide: { top: 84, right: 1, width: 5, height: 5 },
  orbitStarBottom: { bottom: 8, left: 35, width: 4, height: 4 },
  galaxyCore: { width: 94, height: 94, padding: 5, borderRadius: 47, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#111B29' },
  coreInner: { width: '100%', height: '100%', borderRadius: 42, alignItems: 'center', justifyContent: 'center', gap: 1 },
  coreGlyph: { fontSize: 30, lineHeight: 34 },
  coreLabel: { color: '#D7DDE6', fontSize: 10, fontWeight: '600' },
  poolBadgeReveal: { position: 'absolute', zIndex: 4, top: '50%', left: '50%', marginLeft: -56, marginTop: -56, width: 112, height: 112, alignItems: 'center', justifyContent: 'center' },
  poolBadgeImage: { width: 104, height: 104 },
  poolBadgePlaceholder: { width: 82, height: 82, borderRadius: 41, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1D2A3B' },
  poolBadgeGlyph: { color: '#E7C86E', fontSize: 48 },
  revealBackdrop: { flex: 1, backgroundColor: 'rgba(3, 8, 16, 0.82)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  revealCard: { width: '100%', maxWidth: 380, alignItems: 'center', overflow: 'hidden', padding: 26, gap: 9, borderWidth: 1, borderRadius: 16, backgroundColor: '#101A29' },
  revealHalo: { position: 'absolute', top: 60, width: 150, height: 150, borderRadius: 75, opacity: 0.15 },
  revealImage: { width: 190, height: 190 },
  revealPlaceholder: { width: 160, height: 160, borderRadius: 80, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1D2A3B' },
  revealTitle: { color: '#F2F2EC', fontSize: 20, fontWeight: '700', textAlign: 'center', marginTop: 4 },
  revealName: { color: '#F2F2EC', fontSize: 18, fontWeight: '600', textAlign: 'center' },
  revealMeta: { color: '#BBC4D0', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  revealAccept: { width: '100%', minHeight: 48, marginTop: 13, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D5B761' },
  revealAcceptText: { color: '#16202E', fontSize: 15, fontWeight: '700' },
  poolCaption: { position: 'absolute', bottom: 17, fontSize: 12, letterSpacing: 0.4 },
  body: { fontSize: 14, lineHeight: 21 },
  meta: { fontSize: 12, lineHeight: 18 },
  statsRow: { flexDirection: 'row', paddingVertical: 13, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  stat: { flex: 1, gap: 3 },
  statValue: { fontSize: 18, fontWeight: '700' },
  drawSection: { paddingVertical: 18, gap: 12 },
  actionButton: { minHeight: 48, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  actionText: { fontSize: 15, fontWeight: '700' },
  resultSection: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 18, gap: 8 },
  revealedBadgeImage: { alignSelf: 'center', width: 92, height: 92, marginVertical: 4 },
  sectionHeading: { fontSize: 17, fontWeight: '700', marginBottom: 5 },
  resultTitle: { fontSize: 15, fontWeight: '700' },
  notice: { fontSize: 13, lineHeight: 19, marginTop: 3 },
  collectionSection: { paddingTop: 20, paddingBottom: 18 },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, paddingTop: 14 },
  badgePressable: { width: '48%', minHeight: 150 },
  badgeTile: { flex: 1, overflow: 'hidden', position: 'relative', alignItems: 'center', justifyContent: 'center', padding: 10, borderWidth: 1, borderRadius: 12 },
  badgeHalo: { position: 'absolute', width: 84, height: 84, borderRadius: 42, top: 14 },
  badgeImage: { width: 82, height: 82 },
  unownedBadgeImage: { opacity: 0.42, tintColor: '#6F7C8D' },
  badgeSilhouetteOverlay: { position: 'absolute', top: 13, width: 84, height: 84, borderRadius: 42, backgroundColor: '#09111D', opacity: 0.32 },
  badgePlaceholder: { alignItems: 'center', justifyContent: 'center', borderRadius: 44, backgroundColor: '#182434' },
  badgePlaceholderGlyph: { color: '#929FB1', fontSize: 34 },
  badgeName: { width: '100%', marginTop: 5, textAlign: 'center', fontSize: 13, fontWeight: '600' },
  badgeRarity: { marginTop: 3, fontSize: 10, letterSpacing: 0.6 },
  badgeModalBackdrop: { flex: 1, backgroundColor: 'rgba(2, 8, 16, 0.72)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  badgeModal: { width: '100%', maxWidth: 360, alignItems: 'center', padding: 22, borderWidth: 1, borderRadius: 14, backgroundColor: '#111D2B', gap: 8 },
  badgeModalImage: { width: 126, height: 126 },
  badgeModalTitle: { color: '#F2F2EC', fontSize: 18, fontWeight: '700', textAlign: 'center' },
  badgeModalMeta: { color: '#AEB8C6', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  badgeModalClose: { color: '#E7C86E', fontSize: 14, fontWeight: '700', paddingTop: 8 },
  historySection: { paddingTop: 18, gap: 3 },
  historyRow: { minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 10 },
  historyCopy: { flex: 1, gap: 2 },
  historyTitle: { fontSize: 13, fontWeight: '600' },
  historyReward: { fontSize: 13, fontWeight: '700' },
  errorBlock: { paddingTop: 28, gap: 10 },
  emptyState: { paddingTop: 28, gap: 10 },
})
