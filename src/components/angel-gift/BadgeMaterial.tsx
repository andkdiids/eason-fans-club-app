/* eslint-disable react-hooks/immutability -- Reanimated SharedValue mutations run in UI-thread worklets and sensor listeners. */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState, Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { Canvas, Circle, ColorMatrix, Group as SkiaGroup, Image as SkiaImage, LinearGradient, Mask, RadialGradient, Rect, vec, type SkImage } from '@shopify/react-native-skia'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { DeviceMotion } from 'expo-sensors'
import { badgeFoilStyle, badgeMaterialTracking, badgeQuaternionMatrix, badgeTiltGlowIntensity, multiplyBadgeQuaternions, quaternionFromBadgeMotion, readBadgeMotionAngles, relativeBadgeMotionAngles, relativeBadgeQuaternion, resolveBadgeTouchRotation, resolveBadgeTwistRotation, shouldRunBadgeMotion } from '@/src/lib/angel-gift-material'
import type { AngelGiftVisibleBadge } from '@/src/types/angel-gift'
import { useAppTheme } from '@/src/theme'
import { CollectorCardSurface } from './CollectorCardSurface'
import { useBadgeImageUri, useBadgeSkiaImage } from './useBadgeImage'

type ArtworkProps = {
  id: string; imageUrl: string | null; rarity: string; size: number; owned?: boolean
  mode: 'gallery' | 'viewer' | 'reveal'; reduced: boolean; active?: boolean
  clock?: SharedValue<number>; rotateX?: SharedValue<number>; rotateY?: SharedValue<number>
  revealProgress?: SharedValue<number>
  accessibilityLabel?: string
  onReady?: () => void; onLoadError?: (error: Error) => void
}

function Specular({ image, size, id, rarity, mode, clock, rotateX, rotateY, revealProgress, reduced }: Omit<ArtworkProps, 'imageUrl'> & { image: SkImage }) {
  const travel = useSharedValue(-1.5)
  const material = badgeFoilStyle(id, rarity, true)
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
      <LinearGradient start={start} end={end} positions={[0, 0.28, 0.45, 0.5, 0.55, 0.72, 1]} colors={[material.specular + '00', material.specular + '08', material.specular + '60', material.specular, material.specular + '60', material.specular + '08', material.specular + '00']} />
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
        <RadialGradient c={vec(size / 2, size / 2)} r={size * 0.47} positions={[0, 0.52, 1]} colors={[badgeFoilStyle(id, rarity, true).specular + '58', badgeFoilStyle(id, rarity, true).specular + '20', '#FFF8E800']} />
      </Circle> : null}
      {props.revealProgress ? <SkiaGroup opacity={silhouetteOpacity}>
        <SkiaImage image={image} x={0} y={0} width={size} height={size} fit="contain">
          <ColorMatrix matrix={[0, 0, 0, 0, 0.12, 0, 0, 0, 0, 0.15, 0, 0, 0, 0, 0.2, 0, 0, 0, 1, 0]} />
        </SkiaImage>
      </SkiaGroup> : null}
      <SkiaGroup opacity={actualOpacity}>
        <SkiaImage image={image} x={0} y={0} width={size} height={size} fit="contain">
          {!owned ? <ColorMatrix matrix={[0, 0, 0, 0, 0.36, 0, 0, 0, 0, 0.4, 0, 0, 0, 0, 0.42, 0, 0, 0, 0.38, 0]} /> : null}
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

export function BadgeArtwork(props: ArtworkProps) {
  return props.mode === 'gallery' ? <GalleryBadgeArtwork {...props} /> : <SkiaBadgeArtwork {...props} />
}

export const BadgeGalleryCard = memo(function BadgeGalleryCard({ badge, width, active, quality, clock, reduced, onPress }: { badge: AngelGiftVisibleBadge; width: number; active: boolean; quality: number; clock: SharedValue<number>; reduced: boolean; onPress: (badge: AngelGiftVisibleBadge) => void }) {
  const theme = useAppTheme()
  const height = width * 1.24
  const artworkSize = width * 0.78
  const hiddenUnowned = badge.isHidden && !badge.isOwned
  const label = hiddenUnowned ? '未揭晓收藏款' : badge.name
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !badge.isOwned }} accessibilityLabel={`${badge.isOwned ? '已拥有' : '尚未收集'} ${label}，${badge.rarity}`} disabled={!badge.isOwned} onPress={() => onPress(badge)} style={{ width, height }}>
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
  gestureX: number; gestureY: number; sensorX: number; sensorY: number; sensorZ: number
  effectiveTiltX: number; effectiveTiltY: number; lightX: number; lightY: number
  calibrated: boolean
}>

const MotionBadge = memo(function MotionBadge({ badge, size, width, enabled, reduced, clock, onDiagnostic }: { badge: AngelGiftVisibleBadge; size: number; width: number; enabled: boolean; reduced: boolean; clock: SharedValue<number>; onDiagnostic: (value: MotionDiagnostic) => void }) {
  const rotateX = useSharedValue(0)
  const rotateY = useSharedValue(0)
  const sensorQuaternionW = useSharedValue(1)
  const sensorQuaternionX = useSharedValue(0)
  const sensorQuaternionY = useSharedValue(0)
  const sensorQuaternionZ = useSharedValue(0)
  const sensorX = useSharedValue(0)
  const sensorY = useSharedValue(0)
  const sensorZ = useSharedValue(0)
  const touchRotationX = useSharedValue(0)
  const touchRotationY = useSharedValue(0)
  const touchRotationZ = useSharedValue(0)
  const touchStartRotationX = useSharedValue(0)
  const touchStartRotationY = useSharedValue(0)
  const gestureUpdateCount = useSharedValue(0)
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
    let appStateSubscription: ReturnType<typeof AppState.addEventListener> | undefined
    let referenceQuaternion: ReturnType<typeof quaternionFromBadgeMotion> = null
    let referenceAngles: ReturnType<typeof readBadgeMotionAngles> = null
    let lastOrientation: number | null = null
    let startGeneration = 0
    lastDiagnosticAt.current = 0
    rotateX.value = 0
    rotateY.value = 0
    sensorX.value = 0
    sensorY.value = 0
    sensorZ.value = 0
    sensorQuaternionW.value = 1
    sensorQuaternionX.value = 0
    sensorQuaternionY.value = 0
    sensorQuaternionZ.value = 0
    const resetSensorPose = () => {
      referenceQuaternion = null
      referenceAngles = null
      lastOrientation = null
      sensorQuaternionW.value = 1
      sensorQuaternionX.value = 0
      sensorQuaternionY.value = 0
      sensorQuaternionZ.value = 0
      sensorX.value = 0
      sensorY.value = 0
      sensorZ.value = 0
      rotateX.value = 0
      rotateY.value = 0
    }
    const stopSensor = () => {
      startGeneration += 1
      subscription?.remove()
      subscription = undefined
      resetSensorPose()
    }
    const startSensor = async () => {
      if (!shouldRunBadgeMotion(enabled, AppState.currentState) || subscription) return
      const generation = ++startGeneration
      if (!(await DeviceMotion.isAvailableAsync()) || !mounted || generation !== startGeneration) return
      let permission = await DeviceMotion.getPermissionsAsync()
      if (permission.status !== 'granted' && permission.canAskAgain && mounted && generation === startGeneration) permission = await DeviceMotion.requestPermissionsAsync()
      if (permission.status !== 'granted' || !mounted || generation !== startGeneration || AppState.currentState !== 'active') return
      DeviceMotion.setUpdateInterval(16)
      subscription = DeviceMotion.addListener(({ rotation, orientation }) => {
        if (!mounted) return
        const angles = readBadgeMotionAngles({ rotation })
        const currentQuaternion = angles ? quaternionFromBadgeMotion(angles) : null
        if (!angles || !currentQuaternion) return
        if (!referenceQuaternion || !referenceAngles || lastOrientation !== orientation) {
          referenceQuaternion = currentQuaternion
          referenceAngles = angles
          lastOrientation = orientation
        }
        const relative = relativeBadgeQuaternion(referenceQuaternion, currentQuaternion)
        sensorQuaternionW.value = relative.w
        sensorQuaternionX.value = relative.x
        sensorQuaternionY.value = relative.y
        sensorQuaternionZ.value = relative.z
        const relativeAngles = relativeBadgeMotionAngles(referenceAngles, angles, orientation)
        sensorX.value = Math.max(-9, Math.min(9, -relativeAngles.pitch * 0.65))
        sensorY.value = Math.max(-9, Math.min(9, relativeAngles.roll * 0.65))
        sensorZ.value = relativeAngles.yaw
        rotateX.value = sensorX.value
        rotateY.value = sensorY.value
        const now = Date.now()
        if (__DEV__ && now - lastDiagnosticAt.current >= 120) {
          lastDiagnosticAt.current = now
          const tracking = badgeMaterialTracking(rotateX.value, rotateY.value)
          onDiagnostic({ gestureX: touchRotationX.value, gestureY: touchRotationY.value, sensorX: sensorX.value, sensorY: sensorY.value, sensorZ: sensorZ.value, effectiveTiltX: rotateX.value, effectiveTiltY: rotateY.value, lightX: tracking.specularX, lightY: tracking.specularY, calibrated: true })
        }
      })
    }
    appStateSubscription = AppState.addEventListener('change', (appState) => {
      if (appState === 'active') void startSensor().catch(() => { /* Motion is optional; touch rotation remains available. */ })
      else stopSensor()
    })
    if (shouldRunBadgeMotion(enabled, AppState.currentState)) void startSensor().catch(() => { /* Keep a static artwork when motion is unavailable or denied. */ })
    return () => {
      mounted = false
      appStateSubscription?.remove()
      stopSensor()
      cancelAnimation(rotateX)
      cancelAnimation(rotateY)
    }
  }, [enabled, onDiagnostic, rotateX, rotateY, sensorQuaternionW, sensorQuaternionX, sensorQuaternionY, sensorQuaternionZ, sensorX, sensorY, sensorZ, touchRotationX, touchRotationY])

  const pan = Gesture.Pan().minDistance(2).onStart(() => {
    touchStartRotationX.value = touchRotationX.value
    touchStartRotationY.value = touchRotationY.value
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
      const rotation = resolveBadgeTouchRotation(touchStartRotationX.value, touchStartRotationY.value, event.translationX, event.translationY)
      touchRotationX.value = rotation.x
      touchRotationY.value = rotation.y
    }
    if (__DEV__) {
      gestureUpdateCount.value += 1
      if (gestureUpdateCount.value % 4 === 0) {
        const lightX = Math.max(-0.2, Math.min(1.2, 0.5 + rotateY.value / 22))
        const lightY = Math.max(-0.2, Math.min(1.2, 0.5 - rotateX.value / 22))
        scheduleOnRN(onDiagnostic, { gestureX: touchRotationX.value, gestureY: touchRotationY.value, sensorX: sensorX.value, sensorY: sensorY.value, sensorZ: sensorZ.value, effectiveTiltX: rotateX.value, effectiveTiltY: rotateY.value, lightX, lightY, calibrated: sensorQuaternionW.value !== 1 || sensorQuaternionX.value !== 0 || sensorQuaternionY.value !== 0 || sensorQuaternionZ.value !== 0 })
      }
    }
  })
  const twist = Gesture.Rotation().onChange((event) => {
    touchRotationZ.value = resolveBadgeTwistRotation(touchRotationZ.value, event.rotationChange)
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
  const gestures = useMemo(() => Gesture.Simultaneous(pan, pinch, doubleTap, twist), [doubleTap, pan, pinch, twist])
  const cardFrame = useAnimatedStyle(() => ({ transform: [
    { perspective: 1100 }, { translateX: panX.value }, { translateY: panY.value }, { scale: zoom.value },
  ] }))
  const cardRotation = useAnimatedStyle(() => {
    const device = { w: sensorQuaternionW.value, x: sensorQuaternionX.value, y: sensorQuaternionY.value, z: sensorQuaternionZ.value }
    const touch = quaternionFromBadgeMotion({ alpha: touchRotationZ.value * Math.PI / 180, beta: touchRotationX.value * Math.PI / 180, gamma: touchRotationY.value * Math.PI / 180 })
    const user = touch ?? { w: 1, x: 0, y: 0, z: 0 }
    return { transform: [{ matrix: badgeQuaternionMatrix(multiplyBadgeQuaternions(device, user)) }] }
  })
  const badgeParallax = useAnimatedStyle(() => ({ transform: [{ translateX: rotateY.value * 1.6 }, { translateY: rotateX.value * 1.45 }] }))
  return <GestureDetector gesture={gestures}>
    <Animated.View style={[styles.viewerCardFrame, { width }, cardFrame]}>
      <Animated.View style={[styles.rotationLayer, cardRotation]}>
        <CollectorCardSurface id={badge.id} rarity={badge.rarity} owned variant="viewer" width={width} height={width * 1.5} active reduced={reduced} clock={clock} tiltX={rotateX} tiltY={rotateY}>
          <View style={styles.viewerStack} pointerEvents="none">
            <Animated.View style={[styles.viewerBadge, { width: size, height: size }, badgeParallax]}>
              <BadgeArtwork id={badge.id} imageUrl={badge.imageUrl} rarity={badge.rarity} size={size} mode="viewer" clock={clock} rotateX={rotateX} rotateY={rotateY} active reduced={reduced} />
            </Animated.View>
            <Text style={styles.viewerTitle}>{badge.name}</Text>
            <Text style={styles.viewerMeta}>{badge.rarity} · 已拥有</Text>
            {badge.obtainedAt ? <Text style={styles.viewerMeta}>获得时间：{new Date(badge.obtainedAt).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' })}</Text> : null}
            <Text style={styles.gestureHint}>拖动或倾斜手机旋转卡面</Text>
          </View>
        </CollectorCardSurface>
      </Animated.View>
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
    <GestureHandlerRootView style={styles.modalRoot} unstable_forceActive>
      <View style={styles.backdrop}>
        <Pressable accessibilityLabel="关闭勋章详情" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View style={{ width: cardWidth, height: cardWidth * 1.5 }}>
          <MotionBadge badge={badge} width={cardWidth} size={artworkSize} enabled={enabled} reduced={reduced} clock={clock} onDiagnostic={onDiagnostic} />
          <Pressable accessibilityRole="button" onPress={onClose} style={[styles.close, styles.viewerClose]}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>关闭</Text></Pressable>
        </View>
        {__DEV__ ? <Text pointerEvents="none" style={[styles.diagnostic, { color: theme.colors.text }]}>{diagnostic ? 'gestureX ' + diagnostic.gestureX.toFixed(1) + '°  gestureY ' + diagnostic.gestureY.toFixed(1) + '°\nsensorX ' + diagnostic.sensorX.toFixed(1) + '°  sensorY ' + diagnostic.sensorY.toFixed(1) + '°  sensorZ ' + diagnostic.sensorZ.toFixed(1) + '°\neffectiveTiltX ' + diagnostic.effectiveTiltX.toFixed(1) + '°  effectiveTiltY ' + diagnostic.effectiveTiltY.toFixed(1) + '°\nlightX ' + diagnostic.lightX.toFixed(2) + '  lightY ' + diagnostic.lightY.toFixed(2) + ' · sensor ' + (diagnostic.calibrated ? 'active' : 'static') : '等待手势或 DeviceMotion 数据…'}</Text> : null}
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
  backdrop: { flex: 1, backgroundColor: 'rgba(245, 242, 235, 0.94)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  viewerCardFrame: { borderRadius: 22, shadowColor: '#817866', shadowOpacity: 0.015, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 0.5 },
  rotationLayer: { flex: 1 },
  viewerStack: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', paddingTop: 26, paddingBottom: 22, gap: 5 },
  viewerBadge: { marginBottom: 7, alignItems: 'center', justifyContent: 'center' },
  viewerTitle: { color: '#292923', fontSize: 18, fontWeight: '700', textAlign: 'center', marginTop: 3, paddingHorizontal: 12 },
  viewerMeta: { color: '#737169', fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 3 },
  gestureHint: { color: '#737169', fontSize: 11, textAlign: 'center', marginTop: 6 },
  badgeSparkle: { position: 'absolute', color: '#FFF2C5', textShadowColor: '#DAB96F', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 10 },
  imageError: { color: '#74756F', fontSize: 10, textAlign: 'center', marginTop: 2 },
  imageRetry: { minWidth: 44, minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  imageRetryText: { color: '#527D9B', fontSize: 11, fontWeight: '700' },
  close: { minHeight: 48, minWidth: 60, alignItems: 'center', justifyContent: 'center' },
  viewerClose: { position: 'absolute', top: 6, right: 8, zIndex: 3 },
  diagnostic: { position: 'absolute', bottom: 20, alignSelf: 'center', padding: 8, fontSize: 9, lineHeight: 13, backgroundColor: '#FFFFFFD9', borderRadius: 6 },
})
