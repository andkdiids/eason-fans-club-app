/* eslint-disable react-hooks/immutability -- Reanimated SharedValue mutations run in UI-thread worklets and effects. */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { Canvas, ColorMatrix, Group as SkiaGroup, Image as SkiaImage, LinearGradient, Mask, Rect, useImage } from '@shopify/react-native-skia'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated'
import { DeviceMotion } from 'expo-sensors'
import { badgeFoilStyle, filterBadgeMotion, INITIAL_BADGE_MOTION } from '@/src/lib/angel-gift-material'
import type { AngelGiftVisibleBadge } from '@/src/types/angel-gift'
import { useAppTheme } from '@/src/theme'
import { CollectorCardSurface } from './CollectorCardSurface'

type ArtworkProps = {
  id: string; imageUrl: string | null; rarity: string; size: number; owned?: boolean
  mode: 'gallery' | 'viewer' | 'reveal'; reduced: boolean; active?: boolean
  clock?: SharedValue<number>; rotateX?: SharedValue<number>; rotateY?: SharedValue<number>
  revealProgress?: SharedValue<number>
}

function Specular({ image, size, id, rarity, mode, clock, rotateX, rotateY, revealProgress }: Omit<ArtworkProps, 'imageUrl' | 'reduced'> & { image: NonNullable<ReturnType<typeof useImage>> }) {
  const travel = useSharedValue(-1.5)
  const material = badgeFoilStyle(id, rarity, true)
  useEffect(() => {
    if (mode === 'reveal' && !revealProgress) travel.value = withTiming(1.5, { duration: 1100, easing: Easing.inOut(Easing.quad) })
    return () => cancelAnimation(travel)
  }, [mode, revealProgress, travel])
  const start = useDerivedValue(() => {
    let sweep = 0
    if (mode === 'gallery') {
      const period = material.delay + 6.25
      const phase = (((clock?.value ?? 0) - material.delay) % period + period) % period
      sweep = phase < 1.25 ? -1.35 + phase * 2.7 / 1.25 : -2
    } else if (mode === 'reveal') sweep = revealProgress ? -1.35 + Math.max(0, Math.min(1, (revealProgress.value - 0.48) / 0.48)) * 2.7 : travel.value
    const x = size * (0.5 + sweep) - (rotateY?.value ?? 0) * size * 0.035
    const y = size * 0.5 + (rotateX?.value ?? 0) * size * 0.03
    return { x: x - size * 0.7, y: y - size * 0.45 }
  })
  const end = useDerivedValue(() => ({ x: start.value.x + size * 1.4, y: start.value.y + size * 0.9 }))
  return <Mask mode="alpha" mask={<SkiaImage image={image} x={0} y={0} width={size} height={size} fit="contain" />}>
    <Rect x={0} y={0} width={size} height={size} opacity={material.specularOpacity}>
      <LinearGradient start={start} end={end} positions={[0, 0.28, 0.45, 0.5, 0.55, 0.72, 1]} colors={[material.specular + '00', material.specular + '08', material.specular + '60', material.specular, material.specular + '60', material.specular + '08', material.specular + '00']} />
    </Rect>
  </Mask>
}

export function BadgeArtwork({ imageUrl, owned = true, active = true, reduced, ...props }: ArtworkProps) {
  const image = useImage(imageUrl)
  const actualOpacity = useDerivedValue(() => props.revealProgress ? Math.max(0, Math.min(1, (props.revealProgress.value - 0.28) / 0.24)) : 1)
  const silhouetteOpacity = useDerivedValue(() => props.revealProgress ? 1 - Math.max(0, Math.min(1, (props.revealProgress.value - 0.18) / 0.32)) : 0)
  return <View style={{ width: props.size, height: props.size }}>
    {image ? <Canvas style={StyleSheet.absoluteFill}>
      {props.revealProgress ? <SkiaGroup opacity={silhouetteOpacity}>
        <SkiaImage image={image} x={0} y={0} width={props.size} height={props.size} fit="contain">
          <ColorMatrix matrix={[0, 0, 0, 0, 0.12, 0, 0, 0, 0, 0.15, 0, 0, 0, 0, 0.2, 0, 0, 0, 1, 0]} />
        </SkiaImage>
      </SkiaGroup> : null}
      <SkiaGroup opacity={actualOpacity}>
        <SkiaImage image={image} x={0} y={0} width={props.size} height={props.size} fit="contain">
          {!owned ? <ColorMatrix matrix={[0, 0, 0, 0, 0.36, 0, 0, 0, 0, 0.4, 0, 0, 0, 0, 0.42, 0, 0, 0, 0.38, 0]} /> : null}
        </SkiaImage>
        {owned && active && !reduced ? <Specular {...props} image={image} /> : null}
      </SkiaGroup>
    </Canvas> : <View style={styles.placeholder}><Text style={styles.placeholderGlyph}>✧</Text></View>}
  </View>
}

export const BadgeGalleryCard = memo(function BadgeGalleryCard({ badge, width, active, quality, clock, reduced, onPress }: { badge: AngelGiftVisibleBadge; width: number; active: boolean; quality: number; clock: SharedValue<number>; reduced: boolean; onPress: () => void }) {
  const theme = useAppTheme()
  const height = width * 1.24
  const artworkSize = width * 0.78
  const hiddenUnowned = badge.isHidden && !badge.isOwned
  const label = hiddenUnowned ? '未揭晓收藏款' : badge.name
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !badge.isOwned }} accessibilityLabel={`${badge.isOwned ? '已拥有' : '尚未收集'} ${label}，${badge.rarity}`} disabled={!badge.isOwned} onPress={onPress} style={{ width, height }}>
    <CollectorCardSurface id={badge.id} rarity={badge.rarity} owned={badge.isOwned} variant="compact" width={width} height={height} active={active && quality < 2} reduced={reduced} clock={clock}>
      <View style={styles.galleryContent}>
      <BadgeArtwork id={badge.id} imageUrl={hiddenUnowned ? null : badge.imageUrl} rarity={badge.rarity} size={artworkSize} owned={badge.isOwned} mode="gallery" clock={clock} active={active && quality < 2} reduced={reduced} />
      <Text style={[styles.cardName, { color: badge.isOwned ? theme.colors.text : theme.colors.textMuted }]} numberOfLines={1}>{label}</Text>
      <Text style={[styles.cardRarity, { color: theme.colors.textMuted }]}>{badge.rarity}</Text>
      </View>
    </CollectorCardSurface>
  </Pressable>
})

export type MotionDiagnostic = Readonly<{
  alpha: number; beta: number; gamma: number; orientation: number
  calibratedX: number; calibratedY: number; targetRotateX: number; targetRotateY: number
  currentRotateX: number; currentRotateY: number; calibrated: boolean
}>

const MotionBadge = memo(function MotionBadge({ badge, size, width, enabled, reduced, clock, onDiagnostic }: { badge: AngelGiftVisibleBadge; size: number; width: number; enabled: boolean; reduced: boolean; clock: SharedValue<number>; onDiagnostic: (value: MotionDiagnostic) => void }) {
  const rotateX = useSharedValue(0)
  const rotateY = useSharedValue(0)
  const sensorX = useSharedValue(0)
  const sensorY = useSharedValue(0)
  const manualX = useSharedValue(0)
  const manualY = useSharedValue(0)
  const touchActive = useSharedValue(false)
  const zoom = useSharedValue(1)
  const zoomStart = useSharedValue(1)
  const panX = useSharedValue(0)
  const panY = useSharedValue(0)
  const panStartX = useSharedValue(0)
  const panStartY = useSharedValue(0)
  const lastDiagnosticAt = useRef(0)
  useEffect(() => {
    let mounted = true
    let subscription: ReturnType<typeof DeviceMotion.addListener> | undefined
    let state = { ...INITIAL_BADGE_MOTION }
    let lastTimestamp = 0
    lastDiagnosticAt.current = 0
    rotateX.value = 0
    rotateY.value = 0
    sensorX.value = 0
    sensorY.value = 0
    if (enabled && !reduced) void (async () => {
      if (!(await DeviceMotion.isAvailableAsync()) || !mounted) return
      let permission = await DeviceMotion.getPermissionsAsync()
      if (permission.status !== 'granted' && permission.canAskAgain && mounted) permission = await DeviceMotion.requestPermissionsAsync()
      if (permission.status !== 'granted' || !mounted) return
      DeviceMotion.setUpdateInterval(32)
      subscription = DeviceMotion.addListener(({ rotation, orientation }) => {
        if (!mounted) return
        const now = Date.now()
        const degrees = 180 / Math.PI
        const alpha = rotation.alpha * degrees
        const beta = rotation.beta * degrees
        const gamma = rotation.gamma * degrees
        const next = filterBadgeMotion(state, beta, gamma, orientation, lastTimestamp ? now - lastTimestamp : 32)
        state = next.state
        lastTimestamp = now
        sensorX.value = next.x
        sensorY.value = next.y
        if (!touchActive.value) {
          rotateX.value = withSpring(next.x, { damping: 26, stiffness: 170, mass: 0.62 })
          rotateY.value = withSpring(next.y, { damping: 26, stiffness: 170, mass: 0.62 })
        }
        if (__DEV__ && now - lastDiagnosticAt.current >= 200) {
          lastDiagnosticAt.current = now
          onDiagnostic({ alpha, beta, gamma, orientation, calibratedX: next.state.filteredX, calibratedY: next.state.filteredY, targetRotateX: next.x, targetRotateY: next.y, currentRotateX: rotateX.value, currentRotateY: rotateY.value, calibrated: next.state.calibrated })
        }
      })
    })().catch(() => { /* Keep a static artwork when motion is unavailable or denied. */ })
    return () => { mounted = false; subscription?.remove(); cancelAnimation(rotateX); cancelAnimation(rotateY) }
  }, [enabled, onDiagnostic, reduced, rotateX, rotateY, sensorX, sensorY, touchActive])

  const pan = Gesture.Pan().onStart(() => {
    touchActive.value = true
    panStartX.value = panX.value
    panStartY.value = panY.value
  }).onUpdate((event) => {
    const maxX = Math.max(0, (width * (zoom.value - 1)) / 2)
    const maxY = Math.max(0, (size * 1.35 * (zoom.value - 1)) / 2)
    panX.value = Math.max(-maxX, Math.min(maxX, panStartX.value + event.translationX))
    panY.value = Math.max(-maxY, Math.min(maxY, panStartY.value + event.translationY))
    manualX.value = Math.max(-8, Math.min(8, -event.translationY * 0.025))
    manualY.value = Math.max(-8, Math.min(8, event.translationX * 0.025))
    rotateX.value = manualX.value
    rotateY.value = manualY.value
  }).onEnd(() => {
    touchActive.value = false
    manualX.value = 0
    manualY.value = 0
    rotateX.value = withSpring(sensorX.value, { damping: 20, stiffness: 130 })
    rotateY.value = withSpring(sensorY.value, { damping: 20, stiffness: 130 })
  })
  const pinch = Gesture.Pinch().onStart(() => { zoomStart.value = zoom.value }).onUpdate((event) => {
    zoom.value = Math.max(1, Math.min(2.4, zoomStart.value * event.scale))
  }).onEnd(() => {
    if (zoom.value <= 1.02) { zoom.value = withSpring(1); panX.value = withSpring(0); panY.value = withSpring(0) }
  })
  const doubleTap = Gesture.Tap().numberOfTaps(2).onEnd(() => {
    if (zoom.value > 1.05) { zoom.value = withSpring(1); panX.value = withSpring(0); panY.value = withSpring(0) }
    else zoom.value = withSpring(1.7)
  })
  const gestures = useMemo(() => Gesture.Simultaneous(pan, pinch, doubleTap), [doubleTap, pan, pinch])
  const cardTilt = useAnimatedStyle(() => ({ transform: [
    { perspective: 1100 }, { rotateX: `${rotateX.value}deg` }, { rotateY: `${rotateY.value}deg` },
    { translateX: panX.value }, { translateY: panY.value }, { scale: zoom.value },
  ] }))
  const badgeParallax = useAnimatedStyle(() => ({ transform: [{ translateX: rotateY.value * 1.15 }, { translateY: rotateX.value * 1.05 }] }))
  const shadowParallax = useAnimatedStyle(() => ({ opacity: 0.17, transform: [{ translateX: -rotateY.value * 1.8 }, { translateY: -rotateX.value * 1.8 }] }))
  return <GestureDetector gesture={gestures}>
    <Animated.View style={[styles.viewerCardFrame, { width }, cardTilt]}>
      <CollectorCardSurface id={badge.id} rarity={badge.rarity} owned variant="viewer" width={width} height={width * 1.5} active={!reduced} reduced={reduced} clock={clock} tiltX={rotateX} tiltY={rotateY}>
        <View style={styles.viewerStack}>
          <Animated.View style={[styles.viewerShadow, shadowParallax]} />
          <Animated.View style={[styles.viewerBadge, { width: size, height: size }, badgeParallax]}>
            <BadgeArtwork id={badge.id} imageUrl={badge.imageUrl} rarity={badge.rarity} size={size} mode="viewer" rotateX={rotateX} rotateY={rotateY} active={enabled} reduced={reduced} />
          </Animated.View>
          <Text style={styles.viewerTitle}>{badge.name}</Text>
          <Text style={styles.viewerMeta}>{badge.rarity} · 已拥有</Text>
          {badge.obtainedAt ? <Text style={styles.viewerMeta}>获得时间：{new Date(badge.obtainedAt).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' })}</Text> : null}
        </View>
      </CollectorCardSurface>
    </Animated.View>
  </GestureDetector>
})

export function OwnedBadgeViewer({ badge, reduced, enabled, clock, onClose }: { badge: AngelGiftVisibleBadge; reduced: boolean; enabled: boolean; clock: SharedValue<number>; onClose: () => void }) {
  const theme = useAppTheme()
  const { width: screenWidth, height: screenHeight } = useWindowDimensions()
  const cardWidth = Math.max(240, Math.min(screenWidth - 48, 400, (screenHeight - 56) / 1.5))
  const artworkSize = cardWidth * 0.64
  const [diagnostic, setDiagnostic] = useState<MotionDiagnostic | null>(null)
  const onDiagnostic = useCallback((value: MotionDiagnostic) => setDiagnostic(value), [])
  return <Modal visible transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onClose}>
    <View style={styles.backdrop}>
      <Pressable accessibilityLabel="关闭勋章详情" onPress={onClose} style={StyleSheet.absoluteFill} />
      <View style={{ width: cardWidth, height: cardWidth * 1.5 }}>
        <MotionBadge badge={badge} width={cardWidth} size={artworkSize} enabled={enabled} reduced={reduced} clock={clock} onDiagnostic={onDiagnostic} />
        <Pressable accessibilityRole="button" onPress={onClose} style={[styles.close, styles.viewerClose]}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>关闭</Text></Pressable>
      </View>
      {__DEV__ ? <Text style={[styles.diagnostic, { color: theme.colors.text }]}>{diagnostic ? `DeviceMotion α ${diagnostic.alpha.toFixed(1)}° β ${diagnostic.beta.toFixed(1)}° γ ${diagnostic.gamma.toFixed(1)}° · orientation ${diagnostic.orientation}\ncalibrated ${diagnostic.calibratedX.toFixed(1)}, ${diagnostic.calibratedY.toFixed(1)} · target ${diagnostic.targetRotateX.toFixed(1)}, ${diagnostic.targetRotateY.toFixed(1)} · current ${diagnostic.currentRotateX.toFixed(1)}, ${diagnostic.currentRotateY.toFixed(1)}` : '等待 DeviceMotion 数据…'}</Text> : null}
      </View>
  </Modal>
}

const styles = StyleSheet.create({
  placeholder: { flex: 1, justifyContent: 'center', alignItems: 'center' }, placeholderGlyph: { color: '#879190', fontSize: 30 },
  galleryContent: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  cardName: { fontSize: 13, fontWeight: '600', marginTop: 2, paddingHorizontal: 9, textAlign: 'center' },
  cardRarity: { fontSize: 10, letterSpacing: 0.7, marginTop: 2 },
  backdrop: { flex: 1, backgroundColor: 'rgba(213, 215, 210, 0.68)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  viewerCardFrame: { borderRadius: 22, shadowColor: '#655D50', shadowOpacity: 0.17, shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, elevation: 7 },
  viewerShadow: { position: 'absolute', width: '78%', height: '60%', top: '9%', borderRadius: 160, backgroundColor: '#5C5448' },
  viewerStack: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', paddingTop: 26, paddingBottom: 22, gap: 5 },
  viewerBadge: { marginBottom: 7, alignItems: 'center', justifyContent: 'center' },
  viewerTitle: { color: '#292923', fontSize: 18, fontWeight: '700', textAlign: 'center', marginTop: 3, paddingHorizontal: 12 },
  viewerMeta: { color: '#737169', fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 3 },
  close: { minHeight: 48, minWidth: 60, alignItems: 'center', justifyContent: 'center' },
  viewerClose: { position: 'absolute', top: 6, right: 8, zIndex: 3 },
  diagnostic: { position: 'absolute', bottom: 20, padding: 8, fontSize: 9, lineHeight: 13, backgroundColor: '#FFFFFFD9', borderRadius: 6 },
})
