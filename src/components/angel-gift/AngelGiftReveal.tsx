/* eslint-disable react-hooks/immutability -- Reanimated SharedValue mutations are required inside worklets, sensor listeners, and native gesture callbacks. */
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { Canvas, Circle, Group, Line, Points, RadialGradient, vec } from '@shopify/react-native-skia'
import { DeviceMotion } from 'expo-sensors'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { angelGiftRevealHeading, type AngelGiftRevealEvent, type AngelGiftRevealPhase } from '@/src/lib/angel-gift-reveal'
import { filterBadgeMotion, GALAXY_STAR_LAYERS, INITIAL_BADGE_MOTION } from '@/src/lib/angel-gift-material'
import type { AngelGiftDraw } from '@/src/types/angel-gift'
import { BadgeArtwork } from './BadgeMaterial'

type Props = Readonly<{
  phase: AngelGiftRevealPhase
  draw: AngelGiftDraw | null
  error: string | null
  clock: SharedValue<number>
  reduced: boolean
  canDrawAgain: boolean
  onEvent: (event: AngelGiftRevealEvent) => void
  onMinimumChargeElapsed: () => void
  onBadgeReady: () => void
  onDismiss: () => void
  onDrawAgain: () => void
  onViewCollection: () => void
}>

function actionButtonStyle(primary = false) {
  return [styles.actionButton, primary ? styles.primaryButton : styles.secondaryButton]
}

export function AngelGiftReveal({ phase, draw, error, clock, reduced, canDrawAgain, onEvent, onMinimumChargeElapsed, onBadgeReady, onDismiss, onDrawAgain, onViewCollection }: Props) {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const visible = phase !== 'IDLE'
  const isResult = phase === 'RESULT_ACTIONS'
  const isFailure = phase === 'ERROR'
  const chargeProgress = useSharedValue(0)
  const meteorProgress = useSharedValue(0)
  const flashOpacity = useSharedValue(0)
  const badgeProgress = useSharedValue(0)
  const floatY = useSharedValue(0)
  const tiltX = useSharedValue(0)
  const tiltY = useSharedValue(0)
  const sensorX = useSharedValue(0)
  const sensorY = useSharedValue(0)
  const touchActive = useSharedValue(false)
  const badgeReadyId = useRef<string | null>(null)
  const motionState = useRef({ ...INITIAL_BADGE_MOTION })
  const previousMotionAt = useRef(0)
  const panStart = useSharedValue({ x: 0, y: 0 })
  const centerX = width / 2
  const centerY = height * 0.46
  const badgeSize = Math.max(136, Math.min(width - 60, height * 0.34, 330))
  const starPoints = useMemo(() => GALAXY_STAR_LAYERS.flatMap((layer) => layer.map(({ x, y }) => ({
    x: centerX + (x - 160) * Math.min(width / 360, 1.2),
    y: centerY + (y - 102) * Math.min(width / 360, 1.2),
  }))), [centerX, centerY, width])
  const galaxyTransform = useDerivedValue(() => [
    { translateX: centerX }, { translateY: centerY }, { rotate: clock.value * 0.025 },
    { translateX: -centerX }, { translateY: -centerY },
  ])
  const coreRadius = useDerivedValue(() => 22 + chargeProgress.value * 23 + (Math.sin(clock.value * 1.6) + 1) * 2)
  const meteorHead = useDerivedValue(() => {
    const progress = meteorProgress.value
    return vec(width * 0.18 + (centerX - width * 0.18) * progress, height * 0.16 + (centerY - height * 0.16) * progress)
  })
  const meteorTail = useDerivedValue(() => vec(meteorHead.value.x - 42, meteorHead.value.y - 72))
  const meteorOpacity = useDerivedValue(() => Math.sin(meteorProgress.value * Math.PI) * 0.96)
  const flashStyle = useAnimatedStyle(() => ({ opacity: flashOpacity.value }))
  const badgeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(badgeProgress.value, [0, 0.12, 1], [0, 1, 1]),
    transform: [
      { perspective: 1000 },
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
      { translateY: floatY.value },
      { scale: badgeProgress.value },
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
    if (phase === 'DRAW_REQUEST') {
      timeout = setTimeout(() => onEvent('REQUEST_STARTED'), reduced ? 80 : 160)
    } else if (phase === 'GALAXY_CHARGE') {
      chargeProgress.value = 0
      chargeProgress.value = withTiming(1, { duration: reduced ? 160 : 780 }, (finished) => {
        if (finished) scheduleOnRN(onMinimumChargeElapsed)
      })
    } else if (phase === 'METEOR_APPROACH') {
      meteorProgress.value = 0
      meteorProgress.value = withTiming(1, { duration: reduced ? 90 : 620 }, (finished) => {
        if (finished) scheduleOnRN(onEvent, 'IMPACT')
      })
    } else if (phase === 'IMPACT_FLASH') {
      flashOpacity.value = 0
      flashOpacity.value = withSequence(
        withTiming(reduced ? 0.12 : 0.72, { duration: reduced ? 0 : 45 }),
        withTiming(0, { duration: reduced ? 80 : 110 }, (finished) => {
          if (finished) scheduleOnRN(onEvent, 'FLASH_COMPLETE')
        }),
      )
    } else if (phase === 'BADGE_REVEAL') {
      badgeProgress.value = 0.72
      badgeProgress.value = withSequence(
        withTiming(reduced ? 1 : 1.08, { duration: reduced ? 90 : 270 }),
        withSpring(1, { damping: 16, stiffness: 145 }, (finished) => {
          if (finished) scheduleOnRN(onEvent, 'BADGE_REVEALED')
        }),
      )
    } else if (phase === 'BADGE_FLOAT') {
      floatY.value = 0
      floatY.value = withSequence(
        withTiming(reduced ? -2 : -12, { duration: reduced ? 100 : 520 }),
        withTiming(reduced ? -2 : -8, { duration: reduced ? 100 : 260 }, (finished) => {
          if (finished) scheduleOnRN(onEvent, 'FLOAT_COMPLETE')
        }),
      )
    } else if (phase === 'RESULT_ACTIONS') {
      badgeProgress.value = 1
      floatY.value = reduced ? -2 : -8
    } else if (phase === 'ERROR' || phase === 'IDLE') {
      chargeProgress.value = 0
      meteorProgress.value = 0
      flashOpacity.value = 0
      badgeProgress.value = 0
      floatY.value = 0
      tiltX.value = withSpring(0)
      tiltY.value = withSpring(0)
    }
    return () => {
      if (timeout) clearTimeout(timeout)
      cancelAnimation(chargeProgress)
      cancelAnimation(meteorProgress)
      cancelAnimation(flashOpacity)
      cancelAnimation(badgeProgress)
      cancelAnimation(floatY)
    }
  }, [badgeProgress, chargeProgress, flashOpacity, floatY, meteorProgress, onEvent, onMinimumChargeElapsed, phase, reduced, tiltX, tiltY])

  useEffect(() => {
    if (!visible || !draw?.badge) return
    let mounted = true
    let subscription: ReturnType<typeof DeviceMotion.addListener> | undefined
    motionState.current = { ...INITIAL_BADGE_MOTION }
    previousMotionAt.current = 0
    const initializeMotion = async () => {
      if (!(await DeviceMotion.isAvailableAsync()) || !mounted) return
      let permission = await DeviceMotion.getPermissionsAsync()
      if (permission.status !== 'granted' && permission.canAskAgain && mounted) permission = await DeviceMotion.requestPermissionsAsync()
      if (permission.status !== 'granted' || !mounted) return
      DeviceMotion.setUpdateInterval(32)
      subscription = DeviceMotion.addListener(({ rotation, orientation }) => {
        if (!mounted) return
        const now = Date.now()
        const degrees = 180 / Math.PI
        const result = filterBadgeMotion(
          motionState.current,
          rotation.beta * degrees,
          rotation.gamma * degrees,
          orientation,
          previousMotionAt.current ? now - previousMotionAt.current : 32,
        )
        motionState.current = result.state
        previousMotionAt.current = now
        const motionScale = reduced ? 0.45 : 1
        sensorX.value = result.x * motionScale
        sensorY.value = result.y * motionScale
        if (!touchActive.value) {
          tiltX.value = withSpring(sensorX.value, { damping: 26, stiffness: 170, mass: 0.62 })
          tiltY.value = withSpring(sensorY.value, { damping: 26, stiffness: 170, mass: 0.62 })
        }
      })
    }
    void initializeMotion().catch(() => { /* Keep the award static when motion is unavailable or denied. */ })
    return () => {
      mounted = false
      subscription?.remove()
      cancelAnimation(tiltX)
      cancelAnimation(tiltY)
    }
  }, [draw?.badge, reduced, tiltX, tiltY, touchActive, visible, sensorX, sensorY])

  const gesture = useMemo(() => Gesture.Pan()
    .onStart(() => {
      touchActive.value = true
      panStart.value = { x: tiltX.value, y: tiltY.value }
    })
    .onUpdate((event) => {
      const factor = reduced ? 0.45 : 1
      tiltX.value = Math.max(-8 * factor, Math.min(8 * factor, panStart.value.x - event.translationY * 0.025))
      tiltY.value = Math.max(-8 * factor, Math.min(8 * factor, panStart.value.y + event.translationX * 0.025))
    })
    .onEnd(() => {
      touchActive.value = false
      tiltX.value = withSpring(sensorX.value, { damping: 22, stiffness: 140 })
      tiltY.value = withSpring(sensorY.value, { damping: 22, stiffness: 140 })
    }), [panStart, reduced, sensorX, sensorY, tiltX, tiltY, touchActive])

  const status = phase === 'DRAW_REQUEST' ? '正在连接奖池…'
    : phase === 'GALAXY_CHARGE' ? '星光正在汇聚…'
      : phase === 'METEOR_APPROACH' ? '流星正在接近…'
        : phase === 'IMPACT_FLASH' || phase === 'BADGE_REVEAL' || phase === 'BADGE_FLOAT' ? '礼物正在揭晓…'
          : ''

  return <Modal visible={visible} transparent animationType={reduced ? 'none' : 'fade'} statusBarTranslucent onRequestClose={isResult || isFailure ? onDismiss : undefined}>
    <View style={[styles.backdrop, { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }]}>
      <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Group transform={galaxyTransform}>
          <Points points={starPoints} mode="points" strokeWidth={1.7} color="#DCCB9C" opacity={0.54} />
          <Circle c={vec(centerX, centerY)} r={coreRadius} opacity={0.9}>
            <RadialGradient c={vec(centerX, centerY)} r={64} colors={['#D8BE76AA', '#8996B333', '#0B142200']} />
          </Circle>
          <Circle c={vec(centerX, centerY)} r={76} style="stroke" strokeWidth={0.75} color="#B8A772" opacity={0.24} />
          <Line p1={meteorTail} p2={meteorHead} color="#FFF2C1" strokeWidth={2.4} strokeCap="round" opacity={meteorOpacity} />
          <Circle c={meteorHead} r={3.4} color="#FFF4C8" opacity={meteorOpacity} />
        </Group>
      </Canvas>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, flashStyle]} />
      <View style={styles.topBar}>
        <Text style={styles.brand}>天使的礼物</Text>
        {(isResult || isFailure) ? <Pressable accessibilityRole="button" accessibilityLabel="关闭揭晓" onPress={onDismiss} style={styles.closeButton}><Text style={styles.closeText}>关闭</Text></Pressable> : null}
      </View>
      <View style={styles.stage}>
        {draw?.badge ? <GestureDetector gesture={gesture}>
          <Animated.View style={[styles.badgeFrame, { width: badgeSize, height: badgeSize }, badgeStyle]}>
            <BadgeArtwork id={draw.badge.id} imageUrl={draw.badge.imageUrl} rarity={draw.badge.rarity || ''} size={badgeSize} mode="reveal" reduced={reduced} active clock={clock} rotateX={tiltX} rotateY={tiltY} onReady={reportBadgeReady} onLoadError={reportBadgeReady} />
          </Animated.View>
        </GestureDetector> : null}
      </View>
      <View style={styles.copy}>
        {status ? <Text accessibilityLiveRegion="polite" style={styles.status}>{status}</Text> : null}
        {isResult && draw ? <>
          <Text accessibilityRole="header" style={styles.heading}>{angelGiftRevealHeading(draw.isNewBadge, draw.isDuplicate)}</Text>
          <Text style={styles.name} numberOfLines={2}>{draw.badge?.name || draw.prizeName}</Text>
          {draw.badge?.rarity ? <Text style={styles.meta}>{draw.badge.rarity}{draw.isDuplicate ? ' · 已收入余药架' : draw.isNewBadge ? ' · 新收藏' : ''}</Text> : null}
          {draw.rewardAmount ? <Text style={styles.meta}>服务器记账 +{draw.rewardAmount} 挂号费</Text> : null}
        </> : null}
        {isFailure ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error || '本次抽取未能完成，请稍后重试。'}</Text> : null}
      </View>
      {isResult ? <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={onDismiss} style={actionButtonStyle(true)}><Text style={styles.primaryText}>收下</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={onViewCollection} style={actionButtonStyle()}><Text style={styles.secondaryText}>查看收藏</Text></Pressable>
        {canDrawAgain ? <Pressable accessibilityRole="button" onPress={onDrawAgain} style={actionButtonStyle()}><Text style={styles.secondaryText}>再抽一次</Text></Pressable> : null}
      </View> : isFailure ? <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={onDismiss} style={actionButtonStyle(true)}><Text style={styles.primaryText}>知道了</Text></Pressable>
      </View> : <View style={styles.actions}><View style={styles.loadingMark} /><Text style={styles.loadingCopy}>结果由服务器确认后揭晓</Text></View>}
    </View>
  </Modal>
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#081321', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24 },
  topBar: { width: '100%', minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  brand: { color: '#E9E4D6', fontSize: 13, letterSpacing: 1.4, fontWeight: '700' },
  closeButton: { position: 'absolute', right: 0, minWidth: 56, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#E6D49B', fontSize: 14, fontWeight: '700' },
  stage: { width: '100%', flex: 1, minHeight: 230, alignItems: 'center', justifyContent: 'center' },
  badgeFrame: { alignItems: 'center', justifyContent: 'center' },
  copy: { width: '100%', minHeight: 108, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 8 },
  status: { color: '#B8C2D0', fontSize: 14, textAlign: 'center' },
  heading: { color: '#F0E8D1', fontSize: 19, lineHeight: 26, fontWeight: '700', textAlign: 'center' },
  name: { color: '#F0E8D1', fontSize: 17, lineHeight: 23, fontWeight: '700', textAlign: 'center' },
  meta: { color: '#AEB8C7', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  error: { color: '#E6C7C2', fontSize: 14, lineHeight: 21, textAlign: 'center' },
  actions: { width: '100%', minHeight: 70, alignItems: 'center', justifyContent: 'center', gap: 9, paddingBottom: 8 },
  actionButton: { minWidth: 170, minHeight: 46, paddingHorizontal: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  primaryButton: { backgroundColor: '#D7BF78' },
  primaryText: { color: '#23272C', fontSize: 15, fontWeight: '700' },
  secondaryButton: { borderWidth: 1, borderColor: '#69788A', backgroundColor: '#152235' },
  secondaryText: { color: '#DEE4ED', fontSize: 14, fontWeight: '600' },
  loadingMark: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: '#D7BF78', borderTopColor: 'transparent' },
  loadingCopy: { color: '#8594A5', fontSize: 11 },
  flash: { backgroundColor: '#FFF2D3' },
})
