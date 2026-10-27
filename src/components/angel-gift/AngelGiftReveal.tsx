/* eslint-disable react-hooks/immutability -- Reanimated SharedValue mutations are required inside worklets and animation effects. */
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { Canvas, Circle, Group, Line, Points, RadialGradient, vec } from '@shopify/react-native-skia'
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { angelGiftRevealHeading, type AngelGiftRevealEvent, type AngelGiftRevealPhase } from '@/src/lib/angel-gift-reveal'
import { angelGiftRevealStyle, GALAXY_STAR_LAYERS, getRevealPopupWidth } from '@/src/lib/angel-gift-material'
import type { AngelGiftDraw } from '@/src/types/angel-gift'
import { BadgeArtwork } from './BadgeMaterial'

type Props = Readonly<{
  phase: AngelGiftRevealPhase
  draw: AngelGiftDraw | null
  error: string | null
  clock: SharedValue<number>
  quality: number
  reduced: boolean
  canDrawAgain: boolean
  onEvent: (event: AngelGiftRevealEvent) => void
  onMinimumChargeElapsed: () => void
  onBadgeReady: () => void
  onSkip: () => void
  onDismiss: () => void
  onDrawAgain: () => void
  onViewCollection: () => void
}>

export function AngelGiftReveal({ phase, draw, error, clock, quality, reduced, canDrawAgain, onEvent, onMinimumChargeElapsed, onBadgeReady, onSkip, onDismiss, onDrawAgain, onViewCollection }: Props) {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const visible = phase !== 'IDLE'
  const resultReady = phase === 'BADGE_POPUP' || phase === 'RESULT_IDLE'
  const isResult = phase === 'RESULT_IDLE'
  const isFailure = phase === 'ERROR'
  const style = angelGiftRevealStyle(draw?.badge?.rarity)
  const popupWidth = getRevealPopupWidth(width)
  const badgeSize = Math.min(158, Math.max(108, popupWidth * 0.43))
  const chargeProgress = useSharedValue(0)
  const accelerationProgress = useSharedValue(0)
  const burstProgress = useSharedValue(0)
  const rarityProgress = useSharedValue(0)
  const whiteoutOpacity = useSharedValue(0)
  const popupProgress = useSharedValue(0)
  const revealSceneOpacity = useSharedValue(0)
  const badgeReadyId = useRef<string | null>(null)
  const centerX = width / 2
  const centerY = height * 0.48
  const burstMax = Math.hypot(width, height)
  const starScale = Math.min(width / 360, 1.35)
  const starPoints = useMemo(() => GALAXY_STAR_LAYERS.flatMap((layer) => layer.map(({ x, y }) => ({
    x: centerX + (x - 160) * starScale,
    y: centerY + (y - 102) * starScale,
  }))), [centerX, centerY, starScale])
  const activeRayCount = Math.max(4, Math.floor(style.rayCount * (quality === 0 ? 1 : quality === 1 ? 0.7 : 0.45)))
  const activeParticleCount = Math.max(5, Math.floor(style.particleCount * (quality === 0 ? 1 : quality === 1 ? 0.68 : 0.42)))
  const rays = useMemo(() => Array.from({ length: 16 }, (_, index) => {
    const angle = (Math.PI * 2 * index) / 16 + 0.08
    const inner = burstMax * (0.1 + (index % 4) * 0.018)
    const outer = burstMax * (0.76 + (index % 3) * 0.08)
    return {
      index,
      start: vec(centerX + Math.cos(angle) * inner, centerY + Math.sin(angle) * inner),
      end: vec(centerX + Math.cos(angle) * outer, centerY + Math.sin(angle) * outer),
      width: index % 5 === 0 ? 2.2 : index % 2 === 0 ? 1.2 : 0.65,
    }
  }), [burstMax, centerX, centerY])
  const particles = useMemo(() => Array.from({ length: activeParticleCount }, (_, index) => {
    const angle = index * 2.399963229728653 + 0.17
    const startRadius = burstMax * (0.025 + (index % 7) * 0.012)
    const endRadius = startRadius + burstMax * (0.025 + (index % 4) * 0.009)
    return {
      index,
      start: vec(centerX + Math.cos(angle) * startRadius, centerY + Math.sin(angle) * startRadius),
      end: vec(centerX + Math.cos(angle) * endRadius, centerY + Math.sin(angle) * endRadius),
    }
  }), [activeParticleCount, burstMax, centerX, centerY])
  const particleTransform = useDerivedValue(() => [
    { translateX: centerX }, { translateY: centerY },
    { scale: 0.72 + accelerationProgress.value * 0.58 + burstProgress.value * 1.08 },
    { translateX: -centerX }, { translateY: -centerY },
  ])
  const particleOpacity = useDerivedValue(() =>
    Math.max(0, Math.min(1, accelerationProgress.value * 0.58 + burstProgress.value * 0.58)) *
    (1 - rarityProgress.value) * style.intensity * revealSceneOpacity.value,
  )
  const galaxyScale = useDerivedValue(() => 1 - chargeProgress.value * 0.22)
  const galaxyTransform = useDerivedValue(() => [
    { translateX: centerX }, { translateY: centerY }, { rotate: clock.value * 0.035 }, { scale: galaxyScale.value },
    { translateX: -centerX }, { translateY: -centerY },
  ])
  const coreRadius = useDerivedValue(() => 9 + chargeProgress.value * 14 + accelerationProgress.value * Math.min(width, height) * 0.16 + Math.sin(clock.value * 1.8) * 1.2)
  const chargeRingRadius = useDerivedValue(() => 28 + chargeProgress.value * 32)
  const chargeRingOpacity = useDerivedValue(() => 0.24 + chargeProgress.value * 0.42)
  const haloRadius = useDerivedValue(() => 34 + chargeProgress.value * 54 + burstProgress.value * burstMax * 1.3)
  const burstOpacity = useDerivedValue(() => Math.max(0, Math.min(1, burstProgress.value * 1.7)) * style.intensity * revealSceneOpacity.value)
  const rayOpacity = useDerivedValue(() => Math.max(0, Math.min(1, accelerationProgress.value * 0.24 + burstProgress.value * 0.52 + rarityProgress.value * 0.4)) * style.intensity * revealSceneOpacity.value)
  const rarityHaloOpacity = useDerivedValue(() => Math.max(0, Math.min(1, (rarityProgress.value - 0.08) / 0.6)) * style.intensity * revealSceneOpacity.value)
  const rarityOuterHaloOpacity = useDerivedValue(() => rarityHaloOpacity.value * 0.74)
  const rarityInnerRadius = useDerivedValue(() => 42 + rarityProgress.value * 78)
  const rarityOuterRadius = useDerivedValue(() => 57 + rarityProgress.value * 96)
  const rarityStrokeWidth = useDerivedValue(() => 1.1 + rarityProgress.value * 1.3)
  const flashStyle = useAnimatedStyle(() => ({ opacity: whiteoutOpacity.value }))
  const popupStyle = useAnimatedStyle(() => ({
    opacity: interpolate(popupProgress.value, [0, 0.18, 1], [0, 1, 1]),
    transform: [
      { perspective: 900 },
      { rotateY: `${interpolate(popupProgress.value, [0, 1], [14, 0])}deg` },
      { scale: popupProgress.value },
      { translateY: interpolate(popupProgress.value, [0, 1], [14, 0]) },
    ],
  }))

  const reportBadgeReady = useCallback(() => {
    if (!draw?.badge || badgeReadyId.current === draw.id) return
    badgeReadyId.current = draw.id
    onBadgeReady()
  }, [draw, onBadgeReady])

  useEffect(() => { badgeReadyId.current = null }, [draw?.id])

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | null = null
    if (phase === 'REQUESTING') {
      timeout = setTimeout(() => onEvent('REQUEST_STARTED'), reduced ? 50 : 110)
    } else if (phase === 'GALAXY_CHARGE') {
      chargeProgress.value = 0
      chargeProgress.value = withTiming(1, { duration: reduced ? 180 : 380 }, (finished) => {
        if (finished) scheduleOnRN(onMinimumChargeElapsed)
      })
    } else if (phase === 'LIGHT_ACCELERATION') {
      revealSceneOpacity.value = withTiming(1, { duration: reduced ? 80 : 140 })
      accelerationProgress.value = 0
      accelerationProgress.value = withTiming(1, { duration: reduced ? 90 : 240 }, (finished) => {
        if (finished) scheduleOnRN(onEvent, 'ACCELERATION_COMPLETE')
      })
    } else if (phase === 'FULLSCREEN_BURST') {
      burstProgress.value = 0
      burstProgress.value = withTiming(1, { duration: reduced ? 150 : 320 }, (finished) => {
        if (finished) scheduleOnRN(onEvent, 'BURST_COMPLETE')
      })
      whiteoutOpacity.value = 0
      whiteoutOpacity.value = withSequence(
        withTiming(reduced ? 0.48 : 0.96, { duration: reduced ? 25 : 125 }),
        withTiming(reduced ? 0.36 : 0.62, { duration: reduced ? 65 : 110 }),
      )
    } else if (phase === 'RARITY_REVEAL') {
      rarityProgress.value = 0
      rarityProgress.value = withTiming(1, { duration: reduced ? 160 : 420 }, (finished) => {
        if (finished) scheduleOnRN(onEvent, 'RARITY_COMPLETE')
      })
      whiteoutOpacity.value = withTiming(reduced ? 0.1 : 0.17, { duration: reduced ? 90 : 230 })
    } else if (phase === 'WHITEOUT') {
      whiteoutOpacity.value = withSequence(
        withTiming(reduced ? 0.44 : 0.96, { duration: reduced ? 20 : 20 }),
        withTiming(reduced ? 0.44 : 0.96, { duration: reduced ? 45 : 95 }),
        withTiming(0, { duration: reduced ? 50 : 75 }, (finished) => {
          if (finished) scheduleOnRN(onEvent, 'WHITEOUT_COMPLETE')
        }),
      )
    } else if (phase === 'BADGE_POPUP') {
      revealSceneOpacity.value = withTiming(0, { duration: reduced ? 90 : 210 })
      chargeProgress.value = withTiming(0, { duration: reduced ? 90 : 210 })
      popupProgress.value = 0
      popupProgress.value = withSequence(
        withTiming(reduced ? 1 : 1.04, { duration: reduced ? 90 : 125 }),
        withSpring(1, { damping: 18, stiffness: 170 }, (finished) => {
          if (finished) scheduleOnRN(onEvent, 'POPUP_COMPLETE')
        }),
      )
    } else if (phase === 'RESULT_IDLE') {
      popupProgress.value = 1
    } else if (phase === 'ERROR' || phase === 'IDLE') {
      chargeProgress.value = 0
      accelerationProgress.value = 0
      burstProgress.value = 0
      rarityProgress.value = 0
      whiteoutOpacity.value = 0
      popupProgress.value = 0
      revealSceneOpacity.value = 0
    }
    return () => {
      if (timeout) clearTimeout(timeout)
      cancelAnimation(chargeProgress)
      cancelAnimation(accelerationProgress)
      cancelAnimation(burstProgress)
      cancelAnimation(rarityProgress)
      cancelAnimation(whiteoutOpacity)
      cancelAnimation(popupProgress)
      cancelAnimation(revealSceneOpacity)
    }
  }, [accelerationProgress, burstProgress, chargeProgress, onEvent, onMinimumChargeElapsed, phase, popupProgress, rarityProgress, reduced, revealSceneOpacity, whiteoutOpacity])

  const status = phase === 'REQUESTING' ? '正在连接奖池…'
    : phase === 'GALAXY_CHARGE' ? '星光正在汇聚…'
      : phase === 'LIGHT_ACCELERATION' ? '光线正在逼近…'
        : phase === 'FULLSCREEN_BURST' ? '星光爆发…'
          : phase === 'RARITY_REVEAL' ? style.label + ' · 正在揭晓'
            : phase === 'WHITEOUT' ? '揭晓即将完成…'
              : phase === 'BADGE_POPUP' ? '本次获得'
                : ''

  return <Modal visible={visible} transparent animationType={reduced ? 'none' : 'fade'} statusBarTranslucent onRequestClose={isResult || isFailure ? onDismiss : onSkip}>
    <GestureHandlerRootView style={styles.modalRoot} unstable_forceActive>
      <View style={[styles.backdrop, { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Group transform={galaxyTransform}>
            <Points points={starPoints} mode="points" strokeWidth={1.65} color="#DCCB9C" opacity={0.58} />
            <Circle c={vec(centerX, centerY)} r={haloRadius} opacity={0.72}>
            <RadialGradient c={vec(centerX, centerY)} r={haloRadius} colors={[style.glow + '74', style.primary + '20', '#FFF8E900']} />
            </Circle>
            <Circle c={vec(centerX, centerY)} r={chargeRingRadius} style="stroke" strokeWidth={1.1} color={style.secondary} opacity={chargeRingOpacity} />
          </Group>
          <Circle c={vec(centerX, centerY)} r={haloRadius} opacity={burstOpacity}>
            <RadialGradient c={vec(centerX, centerY)} r={haloRadius} colors={[style.glow + 'EE', style.primary + 'A8', style.secondary + '54', '#FFFFFF00']} positions={[0, 0.26, 0.63, 1]} />
          </Circle>
          <Circle c={vec(centerX, centerY)} r={coreRadius} opacity={0.95}>
            <RadialGradient c={vec(centerX, centerY)} r={Math.max(1, Math.min(width, height) * 0.44)} colors={['#FFFFFFFF', style.glow + 'DD', style.primary + '52', '#FFFFFF00']} positions={[0, 0.08, 0.42, 1]} />
          </Circle>
          {rays.slice(0, activeRayCount).map((ray) => <Line key={'ray-' + ray.index} p1={ray.start} p2={ray.end} color={ray.index % 3 === 0 ? style.glow : style.secondary} strokeWidth={ray.width} strokeCap="round" opacity={rayOpacity} />)}
          <Group transform={particleTransform}>
            {particles.map((particle) => <Line key={'particle-' + particle.index} p1={particle.start} p2={particle.end} color={particle.index % 4 === 0 ? style.glow : style.secondary} strokeWidth={particle.index % 5 === 0 ? 1.3 : 0.75} strokeCap="round" opacity={particleOpacity} />)}
          </Group>
          <Circle c={vec(centerX, centerY)} r={rarityInnerRadius} style="stroke" strokeWidth={rarityStrokeWidth} color={style.primary} opacity={rarityHaloOpacity} />
          <Circle c={vec(centerX, centerY)} r={rarityOuterRadius} style="stroke" strokeWidth={0.8} color={style.secondary} opacity={rarityOuterHaloOpacity} />
        </Canvas>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.whiteout, flashStyle]} />
        {draw?.badge ? <View pointerEvents="none" style={styles.preload}><BadgeArtwork id={draw.badge.id} imageUrl={draw.badge.imageUrl} rarity={draw.badge.rarity || ''} size={1} mode="reveal" reduced active clock={clock} onReady={reportBadgeReady} onLoadError={reportBadgeReady} /></View> : null}
        <View style={styles.topBar}>
          <Text style={styles.brand}>天使的礼物</Text>
          {(isResult || isFailure) ? <Pressable accessibilityRole="button" accessibilityLabel="关闭揭晓" onPress={onDismiss} style={styles.closeButton}><Text style={styles.closeText}>关闭</Text></Pressable> : <Pressable accessibilityRole="button" accessibilityLabel="跳过抽卡动画" onPress={onSkip} style={styles.closeButton}><Text style={styles.closeText}>跳过</Text></Pressable>}
        </View>
        <View style={styles.stage}>
          {resultReady && draw ? <Animated.View style={[styles.popup, { width: popupWidth, borderColor: style.primary, shadowColor: style.glow }, popupStyle]}>
            <Text style={styles.popupEyebrow}>抽取结果</Text>
            <View style={[styles.artworkFrame, { width: badgeSize, height: badgeSize, borderColor: style.secondary }]}>
              {draw.badge
                ? <BadgeArtwork id={draw.badge.id} imageUrl={draw.badge.imageUrl} rarity={draw.badge.rarity || ''} size={badgeSize} mode="reveal" reduced={reduced} active clock={clock} onReady={reportBadgeReady} onLoadError={reportBadgeReady} />
                : <Text style={[styles.rewardGlyph, { color: style.primary }]}>✦</Text>}
            </View>
            <Text accessibilityRole="header" style={styles.heading}>{angelGiftRevealHeading(draw.isNewBadge, draw.isDuplicate)}</Text>
            <Text style={styles.name} numberOfLines={2}>{draw.badge?.name || draw.prizeName}</Text>
            {draw.badge?.rarity ? <Text style={[styles.meta, { color: style.primary }]}>{style.label}{draw.isDuplicate ? ' · 已收入余药架' : draw.isNewBadge ? ' · 新收藏' : ''}</Text> : null}
            {draw.rewardAmount ? <Text style={styles.meta}>服务器记账 +{draw.rewardAmount} 挂号费</Text> : null}
            {isResult ? <View style={styles.actions}>
              <Pressable accessibilityRole="button" onPress={onDismiss} style={[styles.actionButton, styles.primaryButton]}><Text style={styles.primaryText}>收下</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={onViewCollection} style={[styles.actionButton, styles.secondaryButton]}><Text style={styles.secondaryText}>查看收藏</Text></Pressable>
              {canDrawAgain ? <Pressable accessibilityRole="button" onPress={onDrawAgain} style={[styles.actionButton, styles.secondaryButton]}><Text style={styles.secondaryText}>再抽一次</Text></Pressable> : null}
            </View> : <Text accessibilityLiveRegion="polite" style={styles.status}>{status}</Text>}
          </Animated.View> : isFailure ? <View style={styles.errorPanel}>
            <Text accessibilityLiveRegion="polite" style={styles.error}>{error || '本次抽取未能完成，请稍后重试。'}</Text>
            <Pressable accessibilityRole="button" onPress={onDismiss} style={[styles.actionButton, styles.primaryButton]}><Text style={styles.primaryText}>知道了</Text></Pressable>
          </View> : <View style={styles.loadingCopy}>
            <View style={[styles.loadingMark, { borderColor: style.primary }]} />
            <Text accessibilityLiveRegion="polite" style={styles.status}>{status || '结果由服务器确认后揭晓'}</Text>
          </View>}
        </View>
      </View>
    </GestureHandlerRootView>
  </Modal>
}

const styles = StyleSheet.create({
  modalRoot: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: '#F6F2E9', alignItems: 'center', paddingHorizontal: 20 },
  topBar: { width: '100%', minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  brand: { color: '#796441', fontSize: 13, letterSpacing: 1.4, fontWeight: '700' },
  closeButton: { position: 'absolute', right: 0, minWidth: 56, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#7E6A46', fontSize: 14, fontWeight: '700' },
  stage: { width: '100%', flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 },
  popup: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 16, borderWidth: 1.2, borderRadius: 20, backgroundColor: '#FFFCF5', shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  popupEyebrow: { color: '#93836A', fontSize: 11, letterSpacing: 1.5, fontWeight: '700', marginBottom: 11 },
  artworkFrame: { alignItems: 'center', justifyContent: 'center', borderRadius: 16, borderWidth: 1, backgroundColor: '#F6F1E7', overflow: 'hidden', marginBottom: 9 },
  rewardGlyph: { fontSize: 70, fontWeight: '300' },
  heading: { color: '#302D28', fontSize: 17, lineHeight: 23, fontWeight: '700', textAlign: 'center', marginTop: 2 },
  name: { color: '#302D28', fontSize: 16, lineHeight: 22, fontWeight: '700', textAlign: 'center', marginTop: 5 },
  meta: { color: '#716957', fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 5 },
  status: { color: '#746A58', fontSize: 13, lineHeight: 20, textAlign: 'center' },
  actions: { width: '100%', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14 },
  actionButton: { width: '100%', minHeight: 44, paddingHorizontal: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  primaryButton: { backgroundColor: '#D7BF78' },
  primaryText: { color: '#23272C', fontSize: 14, fontWeight: '700' },
  secondaryButton: { borderWidth: 1, borderColor: '#D9CCB2', backgroundColor: '#FFFDF8' },
  secondaryText: { color: '#65573F', fontSize: 13, fontWeight: '600' },
  errorPanel: { width: '82%', alignItems: 'center', padding: 22, borderRadius: 16, borderWidth: 1, borderColor: '#D8CBB5', backgroundColor: '#FFFCF5', gap: 18 },
  error: { color: '#765A55', fontSize: 14, lineHeight: 21, textAlign: 'center' },
  loadingCopy: { alignItems: 'center', gap: 12, padding: 20 },
  loadingMark: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.8, borderTopColor: 'transparent' },
  preload: { position: 'absolute', width: 1, height: 1, opacity: 0, left: -4, top: -4 },
  whiteout: { backgroundColor: '#FFF9E8' },
})
