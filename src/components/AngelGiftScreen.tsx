import { randomUUID } from 'expo-crypto'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg'
import { DeviceMotion } from 'expo-sensors'
import Animated, { cancelAnimation, Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated'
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

function stableHash(value: string) {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function SoftGlow({ color, size, id }: { color: string; size: number; id: string }) {
  const gradientId = id.replace(/[^a-zA-Z0-9_-]/gu, '_')
  return <Svg pointerEvents="none" width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ position: 'absolute', left: 0, top: 0 }}><Defs><RadialGradient id={gradientId} cx="50%" cy="50%" r="50%"><Stop offset="0%" stopColor={color} stopOpacity="0.46" /><Stop offset="62%" stopColor={color} stopOpacity="0.16" /><Stop offset="100%" stopColor={color} stopOpacity="0" /></RadialGradient></Defs><Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${gradientId})`} /></Svg>
}

function MetalShimmer({ id, rarity, size, reduced }: { id: string; rarity: string; size: number; reduced: boolean }) {
  const travel = useSharedValue(-1)
  const opacity = rarity === 'LEGENDARY' ? 0.22 : rarity === 'EPIC' ? 0.15 : 0.11
  useEffect(() => {
    cancelAnimation(travel)
    travel.value = -1
    const sweep = withSequence(
      withTiming(1, { duration: reduced ? 800 : 1100, easing: Easing.inOut(Easing.quad) }),
      withTiming(-1, { duration: 0 }),
      withTiming(-1, { duration: reduced ? 0 : 9200 + (stableHash(id) % 5000) }),
    )
    travel.value = reduced ? sweep : withDelay(stableHash(id) % 6500, withRepeat(sweep, -1, false))
    return () => cancelAnimation(travel)
  }, [id, reduced, travel])
  const style = useAnimatedStyle(() => ({ opacity: travel.value > 0.6 ? opacity : opacity * 0.8, transform: [{ translateX: travel.value * size }] }))
  return <Animated.View pointerEvents="none" accessibilityElementsHidden style={[styles.metalShimmer, { width: Math.max(12, size * 0.22), height: size * 1.45 }, style]} />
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
    <Pressable accessibilityRole={badge.isOwned ? 'button' : undefined} accessibilityState={{ disabled: !badge.isOwned }} accessibilityLabel={`${badge.isOwned ? '已拥有' : '尚未收集'} ${label}，${badge.rarity}`} disabled={!badge.isOwned} onPress={onPress} style={styles.badgePressable}>
      <Animated.View style={[styles.badgeTile, animatedStyle, { borderColor: `${glow}55`, backgroundColor: badge.isOwned ? '#152538' : '#0D1724' }]}>
        <View style={styles.badgeArtwork}>
          <SoftGlow color={glow} size={92} id={`gallery-glow-${badge.id}`} />
          {badge.imageUrl && !hiddenUnowned
            ? <Image source={{ uri: badge.imageUrl }} resizeMode="contain" style={[styles.badgeImage, !badge.isOwned && styles.unownedBadgeImage]} accessibilityLabel={badge.isOwned ? badge.name : '未收集勋章剪影'} />
            : <View style={[styles.badgeImage, styles.badgePlaceholder]}><Text style={styles.badgePlaceholderGlyph}>✦</Text></View>}
          {badge.isOwned ? <MetalShimmer id={badge.id} rarity={badge.rarity} size={82} reduced={Boolean(reduceMotion)} /> : null}
        </View>
        <Text style={[styles.badgeName, { color: badge.isOwned ? '#F2F2EC' : '#9AA6B4' }]} numberOfLines={1}>{label}</Text>
        <Text style={[styles.badgeRarity, { color: glow }]}>{badge.rarity}</Text>
      </Animated.View>
    </Pressable>
  )
}

const STARDUST_OFFSETS = [[-78, -22], [-62, 52], [-18, 76], [54, 62], [78, -16], [48, -62], [6, -78], [-46, -58], [-84, 26], [30, 84], [85, 40], [-26, 18]] as const

function StardustParticle({ offset, progress, reduced }: { offset: readonly [number, number]; progress: SharedValue<number>; reduced: boolean }) {
  const style = useAnimatedStyle(() => ({
    opacity: reduced ? 0 : interpolate(progress.value, [0, 0.55, 1], [0.75, 0.9, 0]),
    transform: [
      { translateX: interpolate(progress.value, [0, 1], [offset[0], 0]) },
      { translateY: interpolate(progress.value, [0, 1], [offset[1], 0]) },
      { scale: interpolate(progress.value, [0, 1], [0.7, 1.5]) },
    ],
  }))
  if (reduced) return null
  return <Animated.View pointerEvents="none" style={[styles.stardustParticle, style]} />
}

function GalaxyPool({ revealing, reduced, rotation, innerRotation, dustProgress, coreScale, revealDraw }: { revealing: boolean; reduced: boolean; rotation: SharedValue<number>; innerRotation: SharedValue<number>; dustProgress: SharedValue<number>; coreScale: SharedValue<number>; revealDraw: AngelGiftDraw | null }) {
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
  const innerOrbitStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${innerRotation.value}deg` }] }))
  const counterOrbitStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-rotation.value * 0.62}deg` }, { scale: 0.78 }] }))
  const coreStyle = useAnimatedStyle(() => ({ transform: [{ scale: coreScale.value }] }))
  const coreGlowStyle = useAnimatedStyle(() => ({ opacity: interpolate(coreScale.value, [1, 1.08], [0.16, 0.58]), transform: [{ scale: coreScale.value }] }))
  const badgeRevealStyle = useAnimatedStyle(() => ({ opacity: badgeOpacity.value, transform: [{ perspective: 680 }, { rotateY: badgeRotation.value + 'deg' }, { scale: badgeScale.value }] }))
  return (
    <View style={styles.galaxyPool} accessibilityLabel="天使的礼物银河奖池">
      <View pointerEvents="none" style={styles.galaxyGlow}><SoftGlow color={theme.colors.accent} size={204} id="pool-core-glow" /></View>
      <Animated.View pointerEvents="none" style={[styles.galaxyOrbit, orbitStyle, { borderColor: `${theme.colors.accent}66` }]}>
        <View style={[styles.orbitStar, styles.orbitStarTop, { backgroundColor: theme.colors.accent }]} />
        <View style={[styles.orbitStar, styles.orbitStarSide, { backgroundColor: '#B6A4E7' }]} />
        <View style={[styles.orbitStar, styles.orbitStarBottom, { backgroundColor: '#8AB7C5' }]} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.galaxyOrbitInner, innerOrbitStyle, { borderColor: '#B6A4E755' }]}><View style={[styles.orbitStar, styles.orbitStarSide, { backgroundColor: '#B6A4E7' }]} /></Animated.View>
      <Animated.View pointerEvents="none" style={[styles.galaxyOrbitCounter, counterOrbitStyle, { borderColor: '#8AB7C555' }]}><View style={[styles.orbitStar, styles.orbitStarTop, { backgroundColor: '#8AB7C5' }]} /></Animated.View>
      {revealing ? STARDUST_OFFSETS.map((offset, index) => <StardustParticle key={index} offset={offset} progress={dustProgress} reduced={reduced} />) : null}
      <Animated.View pointerEvents="none" style={[styles.coreGlow, coreGlowStyle]}><SoftGlow color={theme.colors.accent} size={132} id="pool-pulse-glow" /></Animated.View>
      <Animated.View style={[styles.galaxyCore, coreStyle, { borderColor: `${theme.colors.accent}88` }]}>
        <View style={[styles.coreInner, { backgroundColor: revealing ? '#645338' : '#182A42' }]}>
          <Text style={[styles.coreGlyph, { color: theme.colors.accent }]}>{revealing ? '✧' : '✦'}</Text>
          <Text style={styles.coreLabel}>{revealing ? '揭晓中' : '礼物核心'}</Text>
        </View>
      </Animated.View>
      {revealDraw ? (
        <Animated.View pointerEvents="none" style={[styles.poolBadgeReveal, badgeRevealStyle]}>
          <SoftGlow color={rarityColor(revealDraw.badge?.rarity || '', theme.colors.accent)} size={128} id={`draw-glow-${revealDraw.id}`} />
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

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function OwnedBadgeViewer({ badge, reduced, onClose }: { badge: AngelGiftVisibleBadge; reduced: boolean; onClose: () => void }) {
  const theme = useAppTheme()
  const rotateX = useSharedValue(0)
  const rotateY = useSharedValue(0)
  const shineOffset = useSharedValue(0)

  useEffect(() => {
    let active = true
    let subscription: ReturnType<typeof DeviceMotion.addListener> | null = null
    cancelAnimation(rotateX)
    cancelAnimation(rotateY)
    cancelAnimation(shineOffset)
    if (reduced) {
      rotateX.value = 0
      rotateY.value = 0
      shineOffset.value = withTiming(18, { duration: 700, easing: Easing.inOut(Easing.quad) })
    } else {
      const idleFallback = () => {
        if (!active) return
        rotateX.value = withRepeat(withSequence(withTiming(2, { duration: 3600, easing: Easing.inOut(Easing.quad) }), withTiming(-2, { duration: 3600, easing: Easing.inOut(Easing.quad) })), -1, true)
        rotateY.value = withRepeat(withSequence(withTiming(-2, { duration: 4300, easing: Easing.inOut(Easing.quad) }), withTiming(2, { duration: 4300, easing: Easing.inOut(Easing.quad) })), -1, true)
        shineOffset.value = withRepeat(withSequence(withTiming(5, { duration: 3600 }), withTiming(-5, { duration: 3600 })), -1, true)
      }
      void DeviceMotion.isAvailableAsync().then((available) => {
        if (!active) return
        if (!available) { idleFallback(); return }
        DeviceMotion.setUpdateInterval(60)
        subscription = DeviceMotion.addListener(({ rotation }) => {
          const betaDegrees = rotation.beta * 180 / Math.PI
          const gammaDegrees = rotation.gamma * 180 / Math.PI
          const x = clamp((betaDegrees / 30) * 8, -8, 8)
          const y = clamp((gammaDegrees / 30) * 10, -10, 10)
          rotateX.value = withSpring(x, { damping: 17, stiffness: 105, mass: 0.7 })
          rotateY.value = withSpring(y, { damping: 17, stiffness: 105, mass: 0.7 })
          shineOffset.value = withSpring(y * 5, { damping: 18, stiffness: 90 })
        })
      }).catch(idleFallback)
    }
    return () => {
      active = false
      subscription?.remove()
      cancelAnimation(rotateX)
      cancelAnimation(rotateY)
      cancelAnimation(shineOffset)
    }
  }, [badge.id, reduced, rotateX, rotateY, shineOffset])

  const tiltStyle = useAnimatedStyle(() => ({ transform: [{ perspective: 900 }, { rotateX: `${rotateX.value}deg` }, { rotateY: `${rotateY.value}deg` }] }))
  const shineStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shineOffset.value }, { rotate: '-24deg' }] }))
  const color = rarityColor(badge.rarity, theme.colors.accent)

  return <Modal visible transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onClose}>
    <Pressable accessibilityRole="button" accessibilityLabel="关闭勋章详情" onPress={onClose} style={styles.badgeModalBackdrop}>
      <Pressable onPress={() => undefined} style={styles.badgeViewerPressable}>
        <Animated.View style={[styles.badgeModal, tiltStyle, { borderColor: `${theme.colors.accent}77` }]}>
          <View style={styles.badgeModalArtwork}>
            <SoftGlow color={color} size={280} id={`viewer-glow-${badge.id}`} />
            {badge.imageUrl ? <Image source={{ uri: badge.imageUrl }} resizeMode="contain" style={styles.badgeModalImage} accessibilityLabel={badge.name} /> : <View style={[styles.badgeModalImage, styles.badgePlaceholder]}><Text style={styles.badgePlaceholderGlyph}>✦</Text></View>}
            <MetalShimmer id={badge.id} rarity={badge.rarity} size={230} reduced={reduced} />
            {!reduced ? <Animated.View pointerEvents="none" style={[styles.tiltSpecular, shineStyle]} /> : null}
          </View>
          <Text style={styles.badgeModalTitle}>{badge.name}</Text>
          <Text style={styles.badgeModalMeta}>{badge.rarity} · 已拥有</Text>
          {badge.isReward ? <Text style={styles.badgeModalMeta}>系列奖励</Text> : null}
          {badge.obtainedAt ? <Text style={styles.badgeModalMeta}>获得时间：{formatDate(badge.obtainedAt)}</Text> : null}
          <Text style={styles.badgeModalClose}>关闭</Text>
        </Animated.View>
      </Pressable>
    </Pressable>
  </Modal>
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
  const innerOrbitRotation = useSharedValue(0)
  const dustProgress = useSharedValue(0)
  const coreScale = useSharedValue(1)

  useEffect(() => {
    if (reducedMotion) {
      orbitRotation.value = 0
      innerOrbitRotation.value = 0
      dustProgress.value = 0
      coreScale.value = 1
      return
    }
    if (revealing) {
      dustProgress.value = 0
      orbitRotation.value = withRepeat(withTiming(360, { duration: 6800, easing: Easing.linear }), -1, false)
      innerOrbitRotation.value = withRepeat(withTiming(-360, { duration: 4900, easing: Easing.linear }), -1, false)
      coreScale.value = withRepeat(withSequence(withTiming(1.08, { duration: 620, easing: Easing.out(Easing.cubic) }), withTiming(1, { duration: 820, easing: Easing.inOut(Easing.quad) })), -1, true)
      if (drawResult) dustProgress.value = withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) })
    } else {
      orbitRotation.value = 0
      innerOrbitRotation.value = 0
      dustProgress.value = 0
      coreScale.value = 1
    }
    return () => { cancelAnimation(orbitRotation); cancelAnimation(innerOrbitRotation); cancelAnimation(coreScale) }
  }, [coreScale, drawResult, dustProgress, innerOrbitRotation, orbitRotation, reducedMotion, revealing])

  useEffect(() => () => {
    if (revealTimer.current) clearTimeout(revealTimer.current)
    if (poolTimer.current) clearTimeout(poolTimer.current)
    cancelAnimation(orbitRotation)
    cancelAnimation(innerOrbitRotation)
    cancelAnimation(dustProgress)
    cancelAnimation(coreScale)
  }, [coreScale, dustProgress, innerOrbitRotation, orbitRotation])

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

              <GalaxyPool revealing={revealing} reduced={reducedMotion} rotation={orbitRotation} innerRotation={innerOrbitRotation} dustProgress={dustProgress} coreScale={coreScale} revealDraw={drawResult} />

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
                <View style={styles.revealArtwork}>
                  <SoftGlow color={rarityColor(drawResult.badge?.rarity || '', theme.colors.accent)} size={216} id={`reveal-modal-glow-${drawResult.id}`} />
                  {drawResult.badge?.imageUrl
                    ? <Image source={{ uri: drawResult.badge.imageUrl }} resizeMode="contain" style={styles.revealImage} accessibilityLabel={drawResult.badge.name} />
                    : <View style={styles.revealPlaceholder}><Text style={styles.poolBadgeGlyph}>✦</Text></View>}
                  <MetalShimmer key={drawResult.id} id={drawResult.id} rarity={drawResult.badge?.rarity || 'COMMON'} size={190} reduced={Boolean(reducedMotion)} />
                </View>
                <Text accessibilityRole="header" style={styles.revealTitle}>{angelGiftRevealHeading(drawResult.isNewBadge, drawResult.isDuplicate)}</Text>
                <Text style={styles.revealName}>{drawResult.badge?.name || drawResult.prizeName}</Text>
                {drawResult.badge?.rarity ? <Text style={styles.revealMeta}>{drawResult.badge.rarity}</Text> : null}
                {drawResult.isDuplicate ? <Text style={styles.revealMeta}>已收入余药架</Text> : null}
                {drawResult.rewardAmount ? <Text style={styles.revealMeta}>服务器记账 +{drawResult.rewardAmount} 挂号费</Text> : null}
                <Pressable accessibilityRole="button" onPress={dismissReveal} style={styles.revealAccept}><Text style={styles.revealAcceptText}>收下</Text></Pressable>
              </View>
            </View>
          ) : null}
        </Modal>
        {selectedBadge?.isOwned ? <OwnedBadgeViewer badge={selectedBadge} reduced={Boolean(reducedMotion)} onClose={() => setSelectedBadge(null)} /> : null}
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
  galaxyGlow: { position: 'absolute', width: 204, height: 204, alignItems: 'center', justifyContent: 'center', opacity: 0.8 },
  galaxyOrbit: { position: 'absolute', width: 178, height: 178, borderRadius: 89, borderWidth: 1 },
  galaxyOrbitInner: { position: 'absolute', width: 144, height: 144, borderRadius: 72, borderWidth: 1, borderStyle: 'dashed' },
  galaxyOrbitCounter: { position: 'absolute', width: 112, height: 112, borderRadius: 56, borderWidth: 1, borderStyle: 'dotted' },
  galaxyRing: { position: 'absolute', width: 132, height: 132, borderRadius: 66, borderWidth: 1 },
  orbitStar: { position: 'absolute', width: 7, height: 7, borderRadius: 4 },
  orbitStarTop: { top: 4, left: 84 },
  orbitStarSide: { top: 84, right: 1, width: 5, height: 5 },
  orbitStarBottom: { bottom: 8, left: 35, width: 4, height: 4 },
  galaxyCore: { width: 94, height: 94, padding: 5, borderRadius: 47, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#111B29' },
  coreInner: { width: '100%', height: '100%', borderRadius: 42, alignItems: 'center', justifyContent: 'center', gap: 1 },
  coreGlyph: { fontSize: 30, lineHeight: 34 },
  coreLabel: { color: '#D7DDE6', fontSize: 10, fontWeight: '600' },
  coreGlow: { position: 'absolute', width: 132, height: 132, alignItems: 'center', justifyContent: 'center' },
  stardustParticle: { position: 'absolute', width: 5, height: 5, borderRadius: 3, backgroundColor: '#F3D68A', shadowColor: '#F3D68A', shadowOpacity: 0.8, shadowRadius: 7, elevation: 3 },
  poolBadgeReveal: { position: 'absolute', zIndex: 4, top: '50%', left: '50%', marginLeft: -56, marginTop: -56, width: 112, height: 112, alignItems: 'center', justifyContent: 'center' },
  poolBadgeImage: { width: 104, height: 104 },
  poolBadgePlaceholder: { width: 82, height: 82, alignItems: 'center', justifyContent: 'center' },
  poolBadgeGlyph: { color: '#E7C86E', fontSize: 48 },
  revealBackdrop: { flex: 1, backgroundColor: 'rgba(198, 211, 227, 0.34)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  revealCard: { width: '100%', maxWidth: 380, alignItems: 'center', overflow: 'hidden', padding: 26, gap: 9, borderWidth: 1, borderRadius: 16, backgroundColor: '#101A29' },
  revealArtwork: { width: 212, height: 212, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  revealImage: { width: 190, height: 190 },
  revealPlaceholder: { width: 160, height: 160, alignItems: 'center', justifyContent: 'center' },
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
  pharmacyEntry: { minHeight: 48, marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  pharmacyTitle: { flex: 1, fontSize: 14, fontWeight: '700' },
  pharmacyCount: { fontSize: 12 },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, paddingTop: 14 },
  badgePressable: { width: '48%', minHeight: 150 },
  badgeTile: { flex: 1, overflow: 'hidden', position: 'relative', alignItems: 'center', justifyContent: 'center', padding: 10, borderWidth: 1, borderRadius: 12 },
  badgeArtwork: { width: 92, height: 92, alignItems: 'center', justifyContent: 'center' },
  badgeImage: { width: 82, height: 82 },
  unownedBadgeImage: { opacity: 0.42, tintColor: '#6F7C8D' },
  badgePlaceholder: { alignItems: 'center', justifyContent: 'center' },
  badgePlaceholderGlyph: { color: '#929FB1', fontSize: 34 },
  badgeName: { width: '100%', marginTop: 5, textAlign: 'center', fontSize: 13, fontWeight: '600' },
  badgeRarity: { marginTop: 3, fontSize: 10, letterSpacing: 0.6 },
  badgeModalBackdrop: { flex: 1, backgroundColor: 'rgba(198, 211, 227, 0.34)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  badgeViewerPressable: { width: '100%', maxWidth: 400 },
  badgeModal: { width: '100%', maxWidth: 400, minHeight: 520, alignItems: 'center', justifyContent: 'center', padding: 22, borderWidth: 1, borderRadius: 16, backgroundColor: '#111D2B', gap: 9, overflow: 'hidden' },
  badgeModalArtwork: { width: 280, height: 280, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  badgeModalImage: { width: 230, height: 230 },
  tiltSpecular: { position: 'absolute', top: -25, left: '48%', width: 20, height: 330, backgroundColor: '#FFF7DC', opacity: 0.14 },
  badgeModalTitle: { color: '#F2F2EC', fontSize: 18, fontWeight: '700', textAlign: 'center' },
  badgeModalMeta: { color: '#AEB8C6', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  badgeModalClose: { color: '#E7C86E', fontSize: 14, fontWeight: '700', paddingTop: 8 },
  metalShimmer: { position: 'absolute', left: '48%', top: -15, backgroundColor: '#FFF7DC', opacity: 0.14, transform: [{ rotate: '-24deg' }] },
  historySection: { paddingTop: 18, gap: 3 },
  historyRow: { minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 10 },
  historyCopy: { flex: 1, gap: 2 },
  historyTitle: { fontSize: 13, fontWeight: '600' },
  historyReward: { fontSize: 13, fontWeight: '700' },
  errorBlock: { paddingTop: 28, gap: 10 },
  emptyState: { paddingTop: 28, gap: 10 },
})
