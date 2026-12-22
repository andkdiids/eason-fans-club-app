import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AppState, Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { Canvas, Circle, ColorMatrix, Group as SkiaGroup, Image as SkiaImage, LinearGradient, Mask, RadialGradient, Rect, vec, type SkImage } from '@shopify/react-native-skia'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, { cancelAnimation, Easing, SensorType, useAnimatedReaction, useAnimatedSensor, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { DeviceMotion } from 'expo-sensors'
import { useFocusEffect } from 'expo-router'
import { badgeFoilStyle, badgeMaterialTracking, badgeTiltGlowIntensity, combineBadgeTilt, getBadgeRarityLabel, resolveBadgeDragTilt, resolveBadgeTilt, shouldRunBadgeMotion, type BadgeMotionAngles } from '@/src/lib/angel-gift-material'
import { UNOWNED_BADGE_COLOR_MATRIX } from '@/src/lib/angel-gift-batch'
import type { AngelGiftVisibleBadge } from '@/src/types/angel-gift'
import { useAppTheme } from '@/src/theme'
import { CollectorCardSurface } from './CollectorCardSurface'
import { useBadgeImageUri, useBadgeSkiaImage } from './useBadgeImage'
import { useOriginalBadgeFrames } from './useOriginalBadgeFrames'
import { badgesApi } from '@/src/api/badges'
import { apiClient } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'

type ArtworkProps = {
  id: string; imageUrl: string | null; rarity: string; size: number; owned?: boolean
  mode: 'gallery' | 'viewer' | 'reveal'; reduced: boolean; active?: boolean
  clock?: SharedValue<number>; rotateX?: SharedValue<number>; rotateY?: SharedValue<number>
  motionUri?: string | null
  revealProgress?: SharedValue<number>
  accessibilityLabel?: string
  onReady?: () => void; onLoadError?: (error: Error) => void
}

const SPECULAR_POSITIONS = [0, 0.28, 0.45, 0.5, 0.55, 0.72, 1]
const SILHOUETTE_MATRIX = [0, 0, 0, 0, 0.12, 0, 0, 0, 0, 0.15, 0, 0, 0, 0, 0.2, 0, 0, 0, 1, 0]

function Specular({ image, size, id, rarity, mode, clock, rotateX, rotateY, revealProgress, reduced }: Omit<ArtworkProps, 'imageUrl'> & { image: SkImage | SharedValue<SkImage | null> }) {
  const travel = useSharedValue(-1.5)
  const material = useMemo(() => badgeFoilStyle(id, rarity, true), [id, rarity])
  const colors = useMemo(() => [material.specular + '00', material.specular + '08', material.specular + '60', material.specular, material.specular + '60', material.specular + '08', material.specular + '00'], [material.specular])
  useEffect(() => {
    if (mode === 'reveal' && !revealProgress) travel.value = withTiming(1.5, { duration: 1100, easing: Easing.inOut(Easing.quad) })
    return () => cancelAnimation(travel)
  }, [mode, revealProgress, travel])
  const start = useDerivedValue(() => {
    let sweep = 0
    const tiltX = rotateX?.value ?? 0
    const tiltY = rotateY?.value ?? 0
    if (mode === 'viewer') {
      // The interactive detail view must keep its glint on the badge itself.
      // Its old periodic sweep spent most of the cycle off-canvas, so only the
      // card background reacted visibly to device tilt.
      const tracking = badgeMaterialTracking(tiltX, tiltY)
      return { x: size * (tracking.specularX - 0.7), y: size * (tracking.specularY - 0.45) }
    }
    if (mode === 'gallery') {
      const period = material.delay + 6.25
      const phase = (((clock?.value ?? 0) - material.delay) % period + period) % period
      sweep = phase < 1.25 ? -1.35 + phase * 2.7 / 1.25 : -2
    } else if (mode === 'reveal') sweep = revealProgress ? -1.35 + Math.max(0, Math.min(1, (revealProgress.value - 0.48) / 0.48)) * 2.7 : travel.value
    const lightX = size * (0.5 + sweep + tiltY * 0.07)
    const lightY = size * (0.5 - tiltX * 0.035)
    return { x: lightX - size * 0.7, y: lightY - size * 0.45 }
  })
  const end = useDerivedValue(() => ({ x: start.value.x + size * 1.4, y: start.value.y + size * 0.9 }))
  const opacity = useDerivedValue(() => {
    const tilt = Math.min(0.7, (Math.abs(rotateX?.value ?? 0) + Math.abs(rotateY?.value ?? 0)) / 40)
    const viewerBoost = mode === 'viewer' ? 1.9 : 1
    return material.specularOpacity * viewerBoost * (reduced ? 0.72 : 1) * (1 + tilt)
  })
  return <Mask mode="alpha" mask={<SkiaImage image={image} x={0} y={0} width={size} height={size} fit="contain" />}>
    <Rect x={0} y={0} width={size} height={size} opacity={opacity}>
      <LinearGradient start={start} end={end} positions={SPECULAR_POSITIONS} colors={colors} />
    </Rect>
  </Mask>
}

function BadgeSparkle({ size, left, top, phase, clock, rotateX, rotateY }: { size: number; left: number; top: number; phase: number; clock?: SharedValue<number>; rotateX?: SharedValue<number>; rotateY?: SharedValue<number> }) {
  const sparkleStyle = useAnimatedStyle(() => {
    const intensity = badgeTiltGlowIntensity(rotateX?.value ?? 0, rotateY?.value ?? 0)
    // Keep a visible, gently breathing star at rest; tilt adds a stronger glint.
    const pulse = 0.5 + (Math.sin((clock?.value ?? 0) * 2.4 + phase) + 1) * 0.25
    const brightness = 0.32 + intensity * 0.62
    return { opacity: Math.min(1, brightness * pulse), transform: [{ scale: 0.8 + pulse * 0.22 + intensity * 0.14 }, { rotate: String((0.5 - pulse) * 20) + 'deg' }] }
  })
  return <Animated.Text pointerEvents="none" style={[styles.badgeSparkle, { left, top, fontSize: Math.max(16, size * 0.085) }, sparkleStyle]}>✦</Animated.Text>
}

function BadgeSparkles({ size, clock, rotateX, rotateY }: { size: number; clock?: SharedValue<number>; rotateX?: SharedValue<number>; rotateY?: SharedValue<number> }) {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <BadgeSparkle size={size} left={size * 0.12} top={size * 0.23} phase={0.2} clock={clock} rotateX={rotateX} rotateY={rotateY} />
    <BadgeSparkle size={size} left={size * 0.8} top={size * 0.16} phase={1.7} clock={clock} rotateX={rotateX} rotateY={rotateY} />
    <BadgeSparkle size={size} left={size * 0.16} top={size * 0.72} phase={3.1} clock={clock} rotateX={rotateX} rotateY={rotateY} />
    <BadgeSparkle size={size} left={size * 0.82} top={size * 0.68} phase={4.4} clock={clock} rotateX={rotateX} rotateY={rotateY} />
  </View>
}

function GalleryBadgeArtwork({ id, imageUrl, size, accessibilityLabel, onReady, onLoadError }: ArtworkProps) {
  const { uri, error, retry, diskHit, bytes, elapsedMs } = useBadgeImageUri(imageUrl)
  const [nativeError, setNativeError] = useState(false)
  const startedAt = useRef(0)
  useEffect(() => { setNativeError(false) }, [uri])
  useEffect(() => {
    if (uri || !imageUrl || error || nativeError) onReady?.()
    if (error || nativeError) onLoadError?.(new Error('Badge image could not be loaded.'))
  }, [error, imageUrl, nativeError, onLoadError, onReady, uri])
  const retryImage = (event: { stopPropagation?: () => void }) => {
    event.stopPropagation?.()
    setNativeError(false)
    retry()
  }
  return <View style={{ width: size, height: size }}>
    {uri && !nativeError ? <Image
      source={{ uri }}
      style={StyleSheet.absoluteFill}
      resizeMode="contain"
      resizeMethod="resize"
      fadeDuration={0}
      accessibilityLabel={accessibilityLabel || `${id} 勋章图案`}
      onLoadStart={() => { startedAt.current = performance.now() }}
      onLoad={() => { if (__DEV__) console.debug('[AngelGiftBadgeDisplay]', JSON.stringify({ cache: diskHit ? 'disk' : 'download', bytes, resolveMs: elapsedMs, displayMs: Math.round(performance.now() - startedAt.current) })) }}
      onError={() => setNativeError(true)}
    /> : <View style={styles.placeholder}>
      <Text style={styles.placeholderGlyph}>✧</Text>
      {imageUrl && (error || nativeError) ? <>
        <Text style={styles.imageError}>图片暂不可用</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="重新加载勋章图片" onPress={retryImage} style={styles.imageRetry}><Text style={styles.imageRetryText}>重试</Text></Pressable>
      </> : null}
    </View>}
  </View>
}

function SkiaBadgeArtwork({ id, imageUrl, rarity, size, owned = true, mode, reduced, active = true, onReady, onLoadError, ...props }: ArtworkProps) {
  const { image, error, retry } = useBadgeSkiaImage(imageUrl, mode === 'reveal' ? 'result' : 'visible')
  const auraColors = useMemo(() => {
    const specular = badgeFoilStyle(id, rarity, true).specular
    return [specular + '58', specular + '20', '#FFF8E800']
  }, [id, rarity])
  useEffect(() => {
    if (image || !imageUrl || error) onReady?.()
    if (error) onLoadError?.(new Error('Badge image could not be loaded.'))
  }, [error, image, imageUrl, onLoadError, onReady])
  const actualOpacity = useDerivedValue(() => props.revealProgress ? Math.max(0, Math.min(1, (props.revealProgress.value - 0.28) / 0.24)) : 1)
  const silhouetteOpacity = useDerivedValue(() => props.revealProgress ? 1 - Math.max(0, Math.min(1, (props.revealProgress.value - 0.18) / 0.32)) : 0)
  const auraOpacity = useDerivedValue(() => 0.1 + badgeTiltGlowIntensity(props.rotateX?.value ?? 0, props.rotateY?.value ?? 0) * 0.36)
  return <View style={{ width: size, height: size }}>
    {image ? <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      {mode === 'viewer' && owned ? <Circle cx={size / 2} cy={size / 2} r={size * 0.47} opacity={auraOpacity}>
        <RadialGradient c={vec(size / 2, size / 2)} r={size * 0.47} positions={[0, 0.52, 1]} colors={auraColors} />
      </Circle> : null}
      {props.revealProgress ? <SkiaGroup opacity={silhouetteOpacity}>
        <SkiaImage image={image} x={0} y={0} width={size} height={size} fit="contain">
          <ColorMatrix matrix={SILHOUETTE_MATRIX} />
        </SkiaImage>
      </SkiaGroup> : null}
      <SkiaGroup opacity={actualOpacity}>
        <SkiaImage image={image} x={0} y={0} width={size} height={size} fit="contain">
          {!owned ? <ColorMatrix matrix={UNOWNED_BADGE_COLOR_MATRIX} /> : null}
        </SkiaImage>
        {owned && active ? <Specular id={id} rarity={rarity} size={size} mode={mode} clock={props.clock} rotateX={props.rotateX} rotateY={props.rotateY} revealProgress={props.revealProgress} reduced={reduced} image={image} /> : null}
      </SkiaGroup>
    </Canvas> : <View style={styles.placeholder}>
      <Text style={styles.placeholderGlyph}>✧</Text>
      {error ? <Pressable accessibilityRole="button" accessibilityLabel="重新加载勋章图片" onPress={retry} style={styles.imageRetry}><Text style={styles.imageRetryText}>重试</Text></Pressable> : null}
    </View>}
    {image && mode === 'viewer' && owned ? <BadgeSparkles size={size} clock={props.clock} rotateX={props.rotateX} rotateY={props.rotateY} /> : null}
  </View>
}

function AnimatedBadgeArtwork(props: ArtworkProps & { motionUri: string }) {
  const frame = useOriginalBadgeFrames(props.motionUri)
  const { image } = useBadgeSkiaImage(props.imageUrl, 'visible')
  const artwork = useDerivedValue(() => frame.value ?? image)
  const auraColors = useMemo(() => { const specular = badgeFoilStyle(props.id, props.rarity, true).specular; return [specular + '58', specular + '20', '#FFF8E800'] }, [props.id, props.rarity])
  const auraOpacity = useDerivedValue(() => 0.1 + badgeTiltGlowIntensity(props.rotateX?.value ?? 0, props.rotateY?.value ?? 0) * 0.36)
  return <View style={{ width: props.size, height: props.size }}>
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Circle cx={props.size / 2} cy={props.size / 2} r={props.size * 0.47} opacity={auraOpacity}>
        <RadialGradient c={vec(props.size / 2, props.size / 2)} r={props.size * 0.47} positions={[0, 0.52, 1]} colors={auraColors} />
      </Circle>
      <SkiaImage image={artwork} x={0} y={0} width={props.size} height={props.size} fit="contain" />
      {props.owned && props.active ? <Specular {...props} image={artwork} /> : null}
    </Canvas>
    {props.owned ? <BadgeSparkles size={props.size} clock={props.clock} rotateX={props.rotateX} rotateY={props.rotateY} /> : null}
  </View>
}
export function BadgeArtwork(props: ArtworkProps) {
  if (props.mode === 'viewer' && props.owned && props.motionUri) return <AnimatedBadgeArtwork key={props.motionUri} {...props} motionUri={props.motionUri} />
  return props.mode === 'gallery' && props.owned !== false ? <GalleryBadgeArtwork {...props} /> : <SkiaBadgeArtwork {...props} active={props.owned === false ? false : props.active} />
}

export const BadgeGalleryCard = memo(function BadgeGalleryCard({ badge, width, active, quality, clock, reduced, allowUnownedPress = false, allowHiddenPress = false, statusLabel, description, onPress }: { badge: AngelGiftVisibleBadge; width: number; active: boolean; quality: number; clock: SharedValue<number>; reduced: boolean; allowUnownedPress?: boolean; allowHiddenPress?: boolean; statusLabel?: string; description?: string | null; onPress: (badge: AngelGiftVisibleBadge) => void }) {
  const theme = useAppTheme()
  const height = width * 1.24
  const artworkSize = width * 0.78
  const hiddenUnowned = badge.isHidden && !badge.isOwned
  const canPress = badge.isOwned || (allowUnownedPress && !hiddenUnowned) || (allowHiddenPress && hiddenUnowned)
  const label = hiddenUnowned ? '未揭晓收藏款' : badge.name
  const rarityLabel = getBadgeRarityLabel(badge.rarity)
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canPress }} accessibilityLabel={`${badge.isOwned ? '已拥有' : '尚未收集'} ${label}，${rarityLabel}`} disabled={!canPress} onPress={() => onPress(badge)} style={({ pressed }) => [{ width, height }, pressed && styles.galleryPressed]}>
    <CollectorCardSurface id={badge.id} rarity={badge.rarity} owned={badge.isOwned} variant="compact" width={width} height={height} active={badge.isOwned && active && quality < 2} reduced={reduced} clock={clock}>
      <View style={styles.galleryContent}>
        <BadgeArtwork id={badge.id} imageUrl={hiddenUnowned ? null : badge.imageUrl} rarity={badge.rarity} size={artworkSize} owned={badge.isOwned} mode="gallery" clock={clock} active={active && quality < 2} reduced={reduced} />
        <Text style={[styles.cardName, { color: badge.isOwned ? theme.colors.text : theme.colors.textMuted }]} numberOfLines={1}>{label}</Text>
        <Text style={[styles.cardRarity, { color: theme.colors.textMuted }]}>{rarityLabel}</Text>
        {statusLabel && !hiddenUnowned ? <Text style={[styles.cardStatus, { color: badge.isOwned ? theme.colors.success : theme.colors.textMuted }]} numberOfLines={1}>{statusLabel}</Text> : null}
        {description && !hiddenUnowned ? <Text style={[styles.cardDescription, { color: theme.colors.textMuted }]} numberOfLines={1}>{description}</Text> : null}
      </View>
    </CollectorCardSurface>
  </Pressable>
})

export type MotionDiagnostic = Readonly<{
  sensorX: number; sensorY: number
  effectiveTiltX: number; effectiveTiltY: number; lightX: number; lightY: number
  calibrated: boolean
}>

/** Mounted only while the viewer is active. Reanimated owns and unregisters the sensor. */
function BadgeMotionSensor({ sensorX, sensorY, sensorReady }: { sensorX: SharedValue<number>; sensorY: SharedValue<number>; sensorReady: SharedValue<boolean> }) {
  const sensor = useAnimatedSensor(SensorType.ROTATION, { interval: 'auto', adjustToInterfaceOrientation: false })
  const reference = useSharedValue<BadgeMotionAngles | null>(null)
  const referenceOrientation = useSharedValue<number | null>(null)
  useAnimatedReaction(
    () => sensor.sensor.value,
    (sample, previous) => {
      // The sensor can retain an old sample after resuming. Wait for a fresh native event.
      if (previous === null || !Number.isFinite(sample.pitch) || !Number.isFinite(sample.roll)) return
      const magnitude = sample.qw * sample.qw + sample.qx * sample.qx + sample.qy * sample.qy + sample.qz * sample.qz
      if (!Number.isFinite(magnitude) || magnitude < 0.25) return
      const orientation = sample.interfaceOrientation === 270 ? -90 : sample.interfaceOrientation
      const angles = { alpha: 0, beta: sample.pitch, gamma: sample.roll }
      if (!reference.value || referenceOrientation.value !== orientation) {
        reference.value = angles
        referenceOrientation.value = orientation
        sensorX.set(0)
        sensorY.set(0)
        sensorReady.set(true)
        return
      }
      const tilt = resolveBadgeTilt(reference.value, angles, orientation)
      sensorX.set(tilt.x)
      sensorY.set(tilt.y)
    },
  )
  return null
}

const MotionBadge = memo(function MotionBadge({ badge, size, width, enabled, reduced, clock, onDiagnostic, onClose, statusLabel, description, controls, motionUri }: { badge: AngelGiftVisibleBadge; size: number; width: number; enabled: boolean; reduced: boolean; clock: SharedValue<number>; onDiagnostic: (value: MotionDiagnostic) => void; onClose: () => void; statusLabel?: string; description?: string | null; controls?: ReactNode; motionUri?: string | null }) {
  const sensorX = useSharedValue(0)
  const sensorY = useSharedValue(0)
  const sensorReady = useSharedValue(false)
  const touchX = useSharedValue(0)
  const touchY = useSharedValue(0)
  const touchStartX = useSharedValue(0)
  const touchStartY = useSharedValue(0)
  const combinedTilt = useDerivedValue(() => combineBadgeTilt({ x: sensorX.value, y: sensorY.value }, { x: touchX.value, y: touchY.value }))
  const rotateX = useDerivedValue(() => combinedTilt.value.x)
  const rotateY = useDerivedValue(() => combinedTilt.value.y)
  const gestureUpdateCount = useSharedValue(0)
  const zoom = useSharedValue(1)
  const zoomStart = useSharedValue(1)
  const panX = useSharedValue(0)
  const panY = useSharedValue(0)
  const panStartX = useSharedValue(0)
  const panStartY = useSharedValue(0)
  const [sensorEnabled, setSensorEnabled] = useState(false)
  useEffect(() => {
    let mounted = true
    let startGeneration = 0
    const stopSensor = () => {
      startGeneration += 1
      if (mounted) setSensorEnabled(false)
      sensorReady.set(false)
      sensorX.set(0)
      sensorY.set(0)
    }
    const startSensor = async () => {
      if (!shouldRunBadgeMotion(enabled, AppState.currentState)) return
      const generation = ++startGeneration
      if (!(await DeviceMotion.isAvailableAsync()) || !mounted || generation !== startGeneration) return
      let permission = await DeviceMotion.getPermissionsAsync()
      if (permission.status !== 'granted' && permission.canAskAgain && mounted && generation === startGeneration) permission = await DeviceMotion.requestPermissionsAsync()
      if (permission.status !== 'granted' || !mounted || generation !== startGeneration || AppState.currentState !== 'active') return
      setSensorEnabled(true)
    }
    const appStateSubscription = AppState.addEventListener('change', (appState) => {
      if (appState === 'active') void startSensor().catch(() => { /* Motion is optional; the badge remains readable without tilt. */ })
      else stopSensor()
    })
    if (shouldRunBadgeMotion(enabled, AppState.currentState)) void startSensor().catch(() => { /* Keep a static artwork when motion is unavailable or denied. */ })
    return () => {
      mounted = false
      appStateSubscription.remove()
      stopSensor()
      cancelAnimation(touchX)
      cancelAnimation(touchY)
    }
  }, [enabled, sensorReady, sensorX, sensorY, touchX, touchY])

  const closeTap = useMemo(() => Gesture.Tap().maxDuration(400).onEnd(() => {
    scheduleOnRN(onClose)
  }), [onClose])
  const pan = Gesture.Pan().minDistance(2).requireExternalGestureToFail(closeTap).onStart(() => {
    cancelAnimation(touchX)
    cancelAnimation(touchY)
    touchStartX.value = touchX.value
    touchStartY.value = touchY.value
    panStartX.value = panX.value
    panStartY.value = panY.value
  }).onUpdate((event) => {
    const maxX = Math.max(0, (width * (zoom.value - 1)) / 2)
    const maxY = Math.max(0, (size * 1.35 * (zoom.value - 1)) / 2)
    if (zoom.value > 1.05) {
      panX.value = Math.max(-maxX, Math.min(maxX, panStartX.value + event.translationX))
      panY.value = Math.max(-maxY, Math.min(maxY, panStartY.value + event.translationY))
    } else {
      panX.value = 0
      panY.value = 0
      const tilt = resolveBadgeDragTilt({ x: touchStartX.value, y: touchStartY.value }, event.translationX, event.translationY, width)
      touchX.set(tilt.x)
      touchY.set(tilt.y)
    }
    if (__DEV__) {
      gestureUpdateCount.value += 1
      if (gestureUpdateCount.value % 4 === 0) {
        const lightX = Math.max(-0.2, Math.min(1.2, 0.5 + rotateY.value / 22))
        const lightY = Math.max(-0.2, Math.min(1.2, 0.5 - rotateX.value / 22))
        scheduleOnRN(onDiagnostic, { sensorX: sensorX.value, sensorY: sensorY.value, effectiveTiltX: rotateX.value, effectiveTiltY: rotateY.value, lightX, lightY, calibrated: sensorReady.value })
      }
    }
  }).onFinalize(() => {
    touchX.set(withTiming(0, { duration: 220 }))
    touchY.set(withTiming(0, { duration: 220 }))
  })
  const pinch = Gesture.Pinch().onStart(() => { zoomStart.value = zoom.value }).onUpdate((event) => {
    zoom.value = Math.max(1, Math.min(2.4, zoomStart.value * event.scale))
  }).onEnd(() => {
    if (zoom.value <= 1.02) { zoom.value = withSpring(1); panX.value = withSpring(0); panY.value = withSpring(0) }
  })
  const doubleTap = Gesture.Tap().numberOfTaps(2).requireExternalGestureToFail(closeTap).onEnd(() => {
    if (zoom.value > 1.05) { zoom.value = withSpring(1); panX.value = withSpring(0); panY.value = withSpring(0) }
    else zoom.value = withSpring(1.7)
  })
  const gestures = useMemo(() => Gesture.Simultaneous(pan, pinch, doubleTap), [doubleTap, pan, pinch])
  const cardTransform = useAnimatedStyle(() => ({ transform: [
    { perspective: 1100 }, { translateX: panX.value }, { translateY: panY.value },
    { rotateX: `${rotateX.value}deg` }, { rotateY: `${rotateY.value}deg` }, { scale: zoom.value },
  ] }))
  // Preserve the original RC4 artwork-local micro parallax. Metal highlights
  // continue to use the shared card pose; this layer only adds the historical
  // 1.6/1.45dp translation and never rotates the badge independently.
  const badgeArtworkMotion = useAnimatedStyle(() => ({ transform: [
    { translateX: rotateY.value * 1.6 },
    { translateY: rotateX.value * 1.45 },
  ] }))
  const rarityLabel = getBadgeRarityLabel(badge.rarity)
  return <GestureDetector gesture={gestures}>
    <Animated.View collapsable={false} style={[styles.cardTransformRoot, { width, height: width * 1.5 }, cardTransform]}>
      {sensorEnabled ? <BadgeMotionSensor sensorX={sensorX} sensorY={sensorY} sensorReady={sensorReady} /> : null}
      <CollectorCardSurface id={badge.id} rarity={badge.rarity} owned={badge.isOwned} variant="viewer" width={width} height={width * 1.5} active reduced={reduced} clock={clock} tiltX={rotateX} tiltY={rotateY}>
        <View style={[styles.viewerStack, controls ? { paddingBottom: 108 } : null]} pointerEvents="none">
          <View style={[styles.viewerArtwork, { width: size, height: size }]}>
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, badgeArtworkMotion]}>
              <BadgeArtwork id={badge.id} imageUrl={badge.isHidden && !badge.isOwned ? null : badge.imageUrl} rarity={badge.rarity} size={size} owned={badge.isOwned} mode="viewer" clock={clock} rotateX={rotateX} rotateY={rotateY} motionUri={motionUri} active reduced={reduced} />
            </Animated.View>
          </View>
          <View style={styles.viewerInformation}>
            <Text style={styles.viewerTitle}>{badge.isHidden && !badge.isOwned ? '未揭晓收藏款' : badge.name}</Text>
            {statusLabel ? <Text style={styles.viewerMeta}>{rarityLabel} · {statusLabel}</Text> : <Text style={styles.viewerMeta}>{rarityLabel} · 已拥有</Text>}
            {description && !(badge.isHidden && !badge.isOwned) ? <Text numberOfLines={2} style={styles.viewerMeta}>{description}</Text> : null}
            {badge.obtainedAt ? <Text style={styles.viewerMeta}>获得时间：{new Date(badge.obtainedAt).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' })}</Text> : null}
            <Text style={styles.gestureHint}>拖动或倾斜手机查看勋章光泽</Text>
          </View>
        </View>
        {controls ? <View style={styles.viewerControls}>{controls}</View> : null}
      </CollectorCardSurface>
      <GestureDetector gesture={closeTap}>
        <Pressable accessibilityRole="button" accessibilityLabel="关闭勋章详情" onAccessibilityTap={onClose} style={styles.cardCloseButton}>
          <Text style={styles.cardCloseGlyph}>×</Text>
        </Pressable>
      </GestureDetector>
    </Animated.View>
  </GestureDetector>
})

export function OwnedBadgeViewer({ badge, reduced, enabled, clock, onClose, statusLabel, description, controls, details, detailsVisible = false, onDetailsBack }: { badge: AngelGiftVisibleBadge; reduced: boolean; enabled: boolean; clock: SharedValue<number>; onClose: () => void; statusLabel?: string; description?: string | null; controls?: ReactNode; details?: ReactNode; detailsVisible?: boolean; onDetailsBack?: () => void }) {
  const theme = useAppTheme()
  const { width: screenWidth, height: screenHeight } = useWindowDimensions()
  const cardWidth = Math.max(240, Math.min(screenWidth - 48, 400, (screenHeight - 56) / 1.5))
  const artworkSize = cardWidth * (controls ? 0.46 : 0.64)
  const [diagnostic, setDiagnostic] = useState<MotionDiagnostic | null>(null)
  const { sessionGeneration } = useAuth()
  const [motion, setMotion] = useState<{ key: string; uri: string } | null>(null)
  const motionKey = JSON.stringify([sessionGeneration, badge.id, badge.isOwned, badge.isHidden])
  useFocusEffect(useCallback(() => {
    if (!badge.isOwned || badge.isHidden || detailsVisible) return
    let active = true
    const generation = apiClient.getSessionGeneration()
    void badgesApi.detail(badge.id).then(({ badge: detail }) => {
      if (!active || generation !== apiClient.getSessionGeneration()) return null
      return badgesApi.motion(detail)
    }).then(uri => {
      if (active && uri && generation === apiClient.getSessionGeneration()) setMotion({ key: motionKey, uri })
    }).catch(() => undefined)
    return () => { active = false; setMotion(null) }
  }, [badge.id, badge.isHidden, badge.isOwned, detailsVisible, motionKey]))
  const onDiagnostic = useCallback((value: MotionDiagnostic) => setDiagnostic(value), [])
  return <Modal visible transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={detailsVisible && onDetailsBack ? onDetailsBack : onClose}>
    <GestureHandlerRootView style={styles.modalRoot} unstable_forceActive>
      <View style={styles.backdrop}>
        <Pressable accessibilityLabel="关闭勋章详情" onPress={onClose} style={StyleSheet.absoluteFill} />
        {detailsVisible ? <View accessibilityViewIsModal style={[styles.detailsPanel, { width: cardWidth, maxHeight: screenHeight - 80, backgroundColor: theme.colors.surface }]}>{details}</View> : <View style={{ width: cardWidth, height: cardWidth * 1.5 }}>
          <MotionBadge badge={badge} motionUri={motion?.key === motionKey ? motion.uri : null} width={cardWidth} size={artworkSize} enabled={enabled} reduced={reduced} clock={clock} onDiagnostic={onDiagnostic} onClose={onClose} statusLabel={statusLabel} description={description} controls={controls} />
        </View>}
        {__DEV__ ? <Text pointerEvents="none" style={[styles.diagnostic, { color: theme.colors.text }]}>{diagnostic ? 'sensorX ' + diagnostic.sensorX.toFixed(1) + '°  sensorY ' + diagnostic.sensorY.toFixed(1) + '°\neffectiveTiltX ' + diagnostic.effectiveTiltX.toFixed(1) + '°  effectiveTiltY ' + diagnostic.effectiveTiltY.toFixed(1) + '°\nlightX ' + diagnostic.lightX.toFixed(2) + '  lightY ' + diagnostic.lightY.toFixed(2) + ' · sensor ' + (diagnostic.calibrated ? 'active' : 'static') : '等待 DeviceMotion 数据…'}</Text> : null}
      </View>
    </GestureHandlerRootView>
  </Modal>
}

const styles = StyleSheet.create({
  modalRoot: { flex: 1 },
  placeholder: { flex: 1, justifyContent: 'center', alignItems: 'center' }, placeholderGlyph: { color: '#879190', fontSize: 30 },
  galleryContent: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  cardName: { fontSize: 13, fontWeight: '600', marginTop: 2, paddingHorizontal: 9, textAlign: 'center' },
  cardRarity: { fontSize: 10, letterSpacing: 0.7, marginTop: 2 },
  cardStatus: { fontSize: 10, marginTop: 1 },
  cardDescription: { fontSize: 9, lineHeight: 12, marginTop: 1, paddingHorizontal: 8, textAlign: 'center' },
  galleryPressed: { opacity: 0.82, transform: [{ scale: 0.985 }] },
  backdrop: { flex: 1, backgroundColor: 'rgba(245, 242, 235, 0.94)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  cardTransformRoot: { position: 'relative', borderRadius: 22, shadowColor: '#817866', shadowOpacity: 0.015, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 0.5 },
  viewerStack: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', paddingTop: 32, paddingBottom: 24, paddingHorizontal: 18 },
  viewerControls: { position: 'absolute', bottom: 12, left: 14, right: 14, alignItems: 'center', gap: 4 },
  detailsPanel: { borderRadius: 16, padding: 18 },
  viewerArtwork: { position: 'relative', overflow: 'visible', marginBottom: 24, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  viewerInformation: { width: '100%', alignItems: 'center', gap: 4 },
  viewerTitle: { color: '#292923', fontSize: 18, fontWeight: '700', textAlign: 'center', paddingHorizontal: 12 },
  viewerMeta: { color: '#737169', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  gestureHint: { color: '#737169', fontSize: 11, lineHeight: 15, textAlign: 'center', marginTop: 4 },
  badgeSparkle: { position: 'absolute', color: '#FFF2C5', textShadowColor: '#DAB96F', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 10 },
  imageError: { color: '#74756F', fontSize: 10, textAlign: 'center', marginTop: 2 },
  imageRetry: { minWidth: 44, minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  imageRetryText: { color: '#527D9B', fontSize: 11, fontWeight: '700' },
  cardCloseButton: { position: 'absolute', top: 8, right: 8, width: 48, height: 48, zIndex: 4, alignItems: 'center', justifyContent: 'center' },
  cardCloseGlyph: { color: '#5A554C', fontSize: 25, lineHeight: 30, fontWeight: '500' },
  diagnostic: { position: 'absolute', bottom: 20, alignSelf: 'center', padding: 8, fontSize: 9, lineHeight: 13, backgroundColor: '#FFFFFFD9', borderRadius: 6 },
})
